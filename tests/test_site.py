import json
from types import SimpleNamespace
from unittest.mock import patch

from django.contrib.auth.models import User
from django.core import mail
from django.test import SimpleTestCase, override_settings
from django.urls import reverse

from accounts.models import BrowsingHistory, Wishlist
from catalogo.busca import buscar
from catalogo.models import Product, Review
from loja.models import Coupon, IntegrationConfig, SiteConfig
from loja.templatetags.loja import json_ld, texto_rico

from .base import SENHA, LojaTestCase


class TextoTests(SimpleTestCase):
    def test_nada_de_html_do_usuario(self):
        self.assertNotIn('<script', texto_rico('## <script>alert(1)</script>\n- **<img onerror=x>**'))
        self.assertNotIn('</script>', json_ld({'name': '</script><script>alert(1)</script>'}))


class VitrineTests(LojaTestCase):
    def nomes(self, consulta):
        return [p.name for p in buscar(consulta)[0]]

    def test_busca_entende_acento_erro_plural_e_preco(self):
        for consulta in ('anel', 'aneis', 'ANÉL', 'anel de prta', 'anel até 200'):
            with self.subTest(consulta):
                self.assertEqual(self.nomes(consulta)[0], 'Anel Lua')
        self.assertEqual(self.nomes('anel até 100'), [])
        self.assertIn('Colar Sol', self.nomes('até 90'))

    def test_filtro_de_preco_usa_a_promocao(self):
        r = self.client.get('/colecao/', {'preco_max': '90'})
        self.assertContains(r, 'Colar Sol')
        self.assertNotContains(r, 'Anel Lua')

    def test_filtros_malucos_nao_derrubam(self):
        for q in (
            {'preco_min': 'x', 'material': 'abc', 'pagina': '-1', 'ordenar': 'z'},
            {'preco_max': 'NaN'},
            {'preco_max': '1e999'},
            {'material': '9' * 40},
        ):
            self.assertEqual(self.client.get('/colecao/', q).status_code, 200, q)
        self.assertEqual(self.client.get('/buscar/', {'q': "' OR 1=1 --\x00"}).status_code, 200)

    def test_rascunho_nao_aparece(self):
        Product.objects.filter(pk=self.colar.pk).update(is_active=False)
        self.assertEqual(self.client.get(self.colar.get_absolute_url()).status_code, 404)
        self.assertEqual(self.nomes('colar'), [])

    def test_precos_escondidos_em_todo_lugar(self):
        site = SiteConfig.load()
        site.show_prices = False
        site.save()
        paginas = ('/', '/colecao/', self.anel.get_absolute_url(), '/buscar/sugestoes/?q=anel')
        for url in paginas:
            with self.subTest(url):
                r = self.client.get(url)
                self.assertNotIn('199', r.content.decode())

    def test_avaliacao_nao_mostra_email(self):
        Review.objects.create(product=self.anel, user=self.cliente, rating=5, comment='Ótimo')
        self.assertNotContains(self.client.get(self.anel.get_absolute_url()), 'ana@example.com')

    def test_historico_guarda_uma_linha_por_peca(self):
        self.client.force_login(self.cliente)
        for _ in range(3):
            self.client.get(self.anel.get_absolute_url())
        self.assertEqual(BrowsingHistory.objects.count(), 1)

    def test_politica_de_seguranca(self):
        r = self.client.get('/')
        csp = r.headers['Content-Security-Policy']
        self.assertIn("script-src 'self' 'nonce-", csp)
        self.assertNotIn("script-src 'self' 'unsafe-inline'", csp)


class ContaTests(LojaTestCase):
    def entrar(self, senha=SENHA, usuario='ana@example.com'):
        return self.client.post(reverse('login'), {'username': usuario, 'password': senha})

    def test_login_por_email_e_limite(self):
        self.assertRedirects(self.entrar(usuario='ANA@example.com'), reverse('profile'))
        self.client.logout()
        for _ in range(6):
            self.entrar('errada')
        self.assertContains(self.entrar(), 'Muitas tentativas')

    def test_nova_senha_usa_o_endereco_configurado(self):
        with override_settings(SITE_URL='https://loja.example', ALLOWED_HOSTS=['*']):
            self.client.post(
                reverse('password_reset'), {'email': 'ana@example.com'}, headers={'host': 'mal.example'}
            )
        self.assertIn('https://loja.example/', mail.outbox[0].body)
        self.assertNotIn('mal.example', mail.outbox[0].body)

    def test_favoritos_do_aparelho_somam_aos_da_conta(self):
        Wishlist.objects.create(user=self.cliente, product=self.anel)
        self.client.force_login(self.cliente)
        r = self.client.post(
            reverse('sync_wishlist'), {'slugs': json.dumps(['colar-sol', 'anel-lua', 'x', 3])}
        )
        self.assertEqual(set(r.json()['slugs']), {'colar-sol', 'anel-lua'})

    def test_excluir_conta(self):
        self.client.force_login(self.cliente)
        self.client.post(reverse('delete_account'), {'senha': SENHA})
        self.assertFalse(User.objects.filter(pk=self.cliente.pk).exists())

    def test_cadastro_nao_cria_equipe(self):
        self.client.post(
            reverse('signup'),
            {
                'first_name': 'Bia',
                'email': 'bia@example.com',
                'password1': SENHA,
                'password2': SENHA,
                'is_staff': 'on',
                'is_superuser': 'on',
            },
        )
        bia = User.objects.get(username='bia@example.com')
        self.assertFalse(bia.is_staff or bia.is_superuser)


def resposta(parada, *blocos):
    return SimpleNamespace(stop_reason=parada, content=list(blocos))


def texto(t):
    return SimpleNamespace(type='text', text=t)


class AssistenteTests(LojaTestCase):
    def perguntar(self, mensagem):
        return self.client.post(
            reverse('assistant'), json.dumps({'message': mensagem}), content_type='application/json'
        )

    def test_modo_basico(self):
        self.assertEqual(self.perguntar('quero um anel de prata').json()['products'][0]['name'], 'Anel Lua')
        self.assertEqual(self.perguntar('tem promoção?').json()['products'][0]['name'], 'Colar Sol')

    def test_so_divulga_cupom_publico_com_loja_aberta(self):
        Coupon.objects.create(code='PUBLICO', value=10, is_public=True)
        Coupon.objects.create(code='SECRETO', value=50, is_public=False)
        self.assertNotIn('PUBLICO', self.perguntar('tem cupom?').json()['text'])
        self.abrir_loja()
        r = self.perguntar('tem cupom?').json()['text']
        self.assertIn('PUBLICO', r)
        self.assertNotIn('SECRETO', r)

    @patch('assistente.servico.anthropic.Anthropic')
    def test_com_ia(self, cliente):
        IntegrationConfig.objects.update_or_create(pk=1, defaults={'ai_api_key': 'sk', 'ai_daily_limit': 1})
        criar = cliente.return_value.beta.messages.create
        criar.side_effect = [
            resposta(
                'tool_use',
                SimpleNamespace(type='tool_use', id='t1', name='buscar_pecas', input={'consulta': 'anel'}),
            ),
            resposta('end_turn', texto('Veja este [[anel-lua]] e [[inventado]].')),
        ]
        r = self.perguntar('me indica um anel').json()
        self.assertEqual(r['text'], 'Veja este e.')
        self.assertEqual([p['name'] for p in r['products']], ['Anel Lua'])
        # O limite diário acabou: responde sem gastar.
        self.perguntar('outro anel')
        self.assertEqual(criar.call_count, 2)

    @patch('assistente.servico.anthropic.Anthropic')
    def test_ia_que_recusa_ou_cai_volta_ao_basico(self, cliente):
        IntegrationConfig.objects.update_or_create(pk=1, defaults={'ai_api_key': 'sk'})
        cliente.return_value.beta.messages.create.return_value = resposta('refusal')
        self.assertTrue(self.perguntar('anel').json()['products'])

    def test_limite_e_entrada_invalida(self):
        self.assertEqual(
            self.client.post(reverse('assistant'), b'[' * 4000, content_type='application/json').status_code,
            400,
        )
        codigos = [self.perguntar('anel').status_code for _ in range(13)]
        self.assertEqual(codigos[-1], 429)
