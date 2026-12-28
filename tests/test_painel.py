import io
from unittest.mock import patch

from django.core import mail
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection
from django.test import override_settings
from django.urls import reverse
from PIL import Image

from catalogo.models import Category, Material, Product
from loja.mercadopago import MercadoPagoErro
from loja.models import AuditLog, HomeSection, IntegrationConfig, PaymentConfig, SiteConfig
from painel.urls import urlpatterns

from .base import SENHA, LojaTestCase

PIX = {
    'pix_active': 'on',
    'pix_key_type': 'email',
    'pix_key': 'nova@example.com',
    'pix_holder': 'Ouri',
    'pix_city': 'Divinopolis',
    'pix_discount_percent': '5',
}


class AcessoTests(LojaTestCase):
    def urls(self):
        for rota in urlpatterns:
            args = {'pk': 1, 'nome': 'cupons'}
            nomes = rota.pattern.converters
            yield reverse(f'painel:{rota.name}', kwargs={k: v for k, v in args.items() if k in nomes})

    def test_ninguem_de_fora_entra(self):
        for url in [*self.urls(), '/admin/']:
            with self.subTest(url):
                self.client.logout()
                self.assertIn('/conta/entrar/', self.client.get(url).headers['Location'])
                self.client.force_login(self.cliente)
                self.assertEqual(self.client.get(url).status_code, 404)

    def test_equipe_nao_chega_no_dinheiro_nem_no_admin(self):
        self.client.force_login(self.equipe)
        for nome in ('vendas', 'pagamentos', 'email', 'equipe', 'historico'):
            for metodo in (self.client.get, self.client.post):
                self.assertRedirects(metodo(reverse(f'painel:{nome}')), reverse('painel:inicio'))
        self.assertEqual(self.client.get('/admin/').status_code, 404)
        r = self.client.post(reverse('painel:recursos'), {'parte': 'ia', 'ai_api_key': 'x'})
        self.assertEqual(r.status_code, 404)
        self.assertEqual(
            self.client.post(reverse('painel:equipe_remover', args=[self.dona.pk])).status_code, 302
        )
        self.dona.refresh_from_db()
        self.assertTrue(self.dona.is_staff)

    def test_segunda_etapa(self):
        self.abrir_loja()
        self.client.force_login(self.dona)
        r = self.client.get(reverse('painel:pagamentos'))
        self.assertRedirects(r, '/painel/verificar/?next=/painel/pagamentos/')
        self.client.post(r.url, {'codigo': '000000'})
        self.assertEqual(self.client.get(reverse('painel:inicio')).status_code, 302)
        self.dispositivo.throttle_reset()
        r = self.client.post('/painel/verificar/?next=//mal.example', {'codigo': self.codigo()})
        self.assertRedirects(r, reverse('painel:inicio'))

    def test_ativar_duas_etapas_mostra_codigos_de_reserva(self):
        from django_otp.oath import totp  # noqa: PLC0415
        from django_otp.plugins.otp_totp.models import TOTPDevice  # noqa: PLC0415

        self.client.force_login(self.dona)
        self.client.get(reverse('painel:seguranca'))
        novo = TOTPDevice.objects.get(user=self.dona)
        r = self.client.post(
            reverse('painel:seguranca'), {'acao': 'ativar', 'codigo': f'{totp(novo.bin_key):06d}'}
        )
        reserva = r.context['codigos'][0]
        self.client.logout()
        self.client.force_login(self.dona)
        self.assertRedirects(
            self.client.post(reverse('painel:verificar'), {'codigo': reserva}), reverse('painel:inicio')
        )


class PagamentosTests(LojaTestCase):
    def salvar(self, **dados):
        return self.client.post(reverse('painel:pagamentos'), PIX | dados)

    def test_exige_senha_e_codigo(self):
        self.abrir_loja()
        self.entrar_painel()
        self.salvar(senha_atual='errada', codigo=self.codigo())
        self.salvar(senha_atual=SENHA, codigo='000000')
        self.salvar(senha_atual=SENHA)
        self.assertEqual(PaymentConfig.load().pix_key, 'loja@example.com')
        self.dispositivo.throttle_reset()
        r = self.salvar(senha_atual=SENHA, codigo=self.codigo())
        self.assertEqual(r.status_code, 302, r.context and r.context['form'].errors)
        self.assertEqual(PaymentConfig.load().pix_key, 'nova@example.com')
        # Segredo em branco mantém o anterior.
        self.assertEqual(PaymentConfig.load().mp_access_token, 'TOKEN-1234')
        self.assertTrue(AuditLog.objects.filter(is_sensitive=True).exists())
        self.assertTrue(any('dona@example.com' in m.to for m in mail.outbox))

    def test_segredos_cifrados_e_fora_da_tela(self):
        self.abrir_loja()
        self.entrar_painel()
        self.assertNotContains(self.client.get(reverse('painel:pagamentos')), 'TOKEN-1234')
        with connection.cursor() as c:
            c.execute('SELECT mp_access_token, mp_webhook_secret FROM loja_paymentconfig')
            guardado = str(c.fetchone())
        self.assertNotIn('TOKEN', guardado)
        self.assertNotIn('segredo', guardado)

    def test_token_recusado_e_campos_do_pix(self):
        self.client.force_login(self.dona)
        with patch('loja.mercadopago.testar_token', side_effect=MercadoPagoErro):
            r = self.salvar(senha_atual=SENHA, mp_active='on', mp_access_token='T', mp_webhook_secret='S')
        self.assertIn('mp_access_token', r.context['form'].errors)
        r = self.salvar(senha_atual=SENHA, pix_key='invalida', pix_holder='')
        self.assertLessEqual({'pix_key', 'pix_holder'}, set(r.context['form'].errors))

    def test_nao_liga_vendas_sem_requisitos(self):
        self.client.force_login(self.dona)
        self.client.post(reverse('painel:vendas'), {'sales_active': 'on', 'order_expiration_hours': 24})
        self.assertFalse(SiteConfig.load().sales_active)

    def test_chave_da_ia(self):
        self.client.force_login(self.dona)
        base = {'parte': 'ia', 'ai_model': 'claude-haiku-5-5', 'ai_daily_limit': 5, 'senha_atual': SENHA}
        self.client.post(reverse('painel:recursos'), base | {'ai_api_key': 'sk-teste'})
        self.assertEqual(IntegrationConfig.load().ai_api_key, 'sk-teste')
        self.client.post(reverse('painel:recursos'), base | {'remover_chave': 'on'})
        self.assertEqual(IntegrationConfig.load().ai_api_key, '')


@override_settings(
    STORAGES={
        'default': {'BACKEND': 'django.core.files.storage.InMemoryStorage'},
        'staticfiles': {'BACKEND': 'django.contrib.staticfiles.storage.StaticFilesStorage'},
    }
)
class CadastroTests(LojaTestCase):
    def setUp(self):
        self.client.force_login(self.equipe)

    @staticmethod
    def foto():
        arq = io.BytesIO()
        im = Image.new('RGB', (600, 600), 'white')
        im.paste((180, 140, 40), (200, 200, 400, 400))
        im.save(arq, 'PNG')
        return SimpleUploadedFile('foto.png', arq.getvalue(), 'image/png')

    def peca(self, **extra):
        formsets = {
            f'{p}-{c}': v
            for p in ('fotos', 'tamanhos')
            for c, v in (
                ('TOTAL_FORMS', 0),
                ('INITIAL_FORMS', 0),
                ('MIN_NUM_FORMS', 0),
                ('MAX_NUM_FORMS', 50),
            )
        }
        return (
            {
                'name': 'Brinco Mar',
                'material': self.prata.pk,
                'price': '59.90',
                'gender': 'unissex',
                'is_active': 'on',
                'try_on_type': '',
            }
            | formsets
            | extra
        )

    def test_cadastra_com_foto_tamanho_e_recorte(self):
        r = self.client.post(
            reverse('painel:peca_nova'),
            self.peca(**{
                'image': self.foto(),
                'try_on_type': 'brinco',
                'tamanhos-TOTAL_FORMS': 1,
                'tamanhos-0-size': 'M',
                'tamanhos-0-stock': 3,
            }),
        )
        self.assertEqual(
            r.status_code, 302, r.context and (r.context['form'].errors, r.context['tamanhos'].errors)
        )
        p = Product.objects.get(name='Brinco Mar')
        self.assertTrue(p.image.name.endswith('.webp'))
        self.assertEqual(p.variants.get().stock, 3)
        self.assertEqual(Image.open(p.try_on_image).convert('RGBA').getpixel((0, 0))[3] < 255, True)

    def test_arquivo_disfarcado_de_foto_e_recusado(self):
        for nome in ('x.png', 'x.svg'):
            arq = SimpleUploadedFile(nome, b'<svg onload="alert(1)"></svg>', 'image/png')
            r = self.client.post(reverse('painel:peca_nova'), self.peca(image=arq))
            self.assertIn('image', r.context['form'].errors)

    def test_promocao_maior_que_o_preco(self):
        r = self.client.post(reverse('painel:peca_nova'), self.peca(promo_price='70'))
        self.assertIn('promo_price', r.context['form'].errors)

    def test_material_em_uso_nao_some_com_as_pecas(self):
        self.client.post(reverse('painel:excluir', args=['materiais', self.prata.pk]))
        self.assertTrue(Material.objects.exists())
        self.client.post(reverse('painel:excluir', args=['categorias', self.aneis.pk]))
        self.assertFalse(Category.objects.exists())
        self.assertTrue(Product.objects.filter(pk=self.anel.pk).exists())

    def test_aparencia_recusa_css_e_link_perigosos(self):
        url = reverse('painel:aparencia')
        base = {'brand_name': 'Loja', 'palette': 'ouro', 'heading_font': 'cormorant', 'hero_title': 'Oi'}
        r = self.client.post(url, base | {'usar_cor': 'on', 'accent_color': '#fff;}</style><script>'})
        self.assertIn('accent_color', r.context['form'].errors)
        for link in ('javascript:alert(1)', '//mal.example'):
            r = self.client.post(url, base | {'hero_button_url': link})
            self.assertIn('hero_button_url', r.context['form'].errors, link)

    def test_ordem_da_pagina_inicial(self):
        secoes = list(HomeSection.objects.all())
        dados = {'form-TOTAL_FORMS': len(secoes), 'form-INITIAL_FORMS': len(secoes)}
        for i, s in enumerate(secoes):
            dados |= {
                f'form-{i}-id': s.pk,
                f'form-{i}-title': s.title,
                f'form-{i}-subtitle': s.subtitle,
                f'form-{i}-order': 100 - i,
                f'form-{i}-is_active': 'on',
            }
        self.assertEqual(self.client.post(reverse('painel:pagina_inicial'), dados).status_code, 302)
        self.assertEqual(list(HomeSection.objects.all())[-1], secoes[0])

    def test_todas_as_telas_abrem(self):
        self.client.force_login(self.dona)
        from painel.views import CADASTROS  # noqa: PLC0415

        for nome in (
            'inicio',
            'pedidos',
            'pecas',
            'peca_nova',
            'avaliacoes',
            'mensagens',
            'aparencia',
            'contato',
            'pagina_inicial',
            'paginas',
            'vendas',
            'pagamentos',
            'email',
            'recursos',
            'seguranca',
            'equipe',
            'historico',
        ):
            with self.subTest(nome):
                self.assertEqual(self.client.get(reverse(f'painel:{nome}')).status_code, 200)
        for nome in CADASTROS:
            with self.subTest(nome):
                self.assertEqual(self.client.get(reverse('painel:lista', args=[nome])).status_code, 200)
                r = self.client.get(reverse('painel:novo', args=[nome]))
                self.assertContains(r, 'op-label')
