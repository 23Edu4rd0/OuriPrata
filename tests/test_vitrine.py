import io
import json
import tempfile
import zipfile
from pathlib import Path
from unittest.mock import patch

from django.contrib.auth.models import User
from django.core import mail
from django.core.management import CommandError, call_command
from django.db import DatabaseError
from django.test import TransactionTestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from django_otp.plugins.otp_totp.models import TOTPDevice

from catalogo.models import Material, Product
from loja import backup, metricas
from loja.models import AuditLog, DailyCount, IntegrationConfig, PaymentConfig, SiteConfig

from .base import SENHA, LojaTestCase


class ContagemTests(LojaTestCase):
    def medir(self, **dados):
        return self.client.post(reverse('measure'), json.dumps(dados), content_type='application/json')

    def test_soma_por_peca_e_origem(self):
        for _ in range(2):
            self.medir(tipo='visita', origem='instagram', pecas=['anel-lua'])
        self.medir(tipo='visita', origem='instagram', pecas=[])
        self.medir(tipo='whatsapp', origem='instagram', pecas=['anel-lua'])
        r = metricas.resumo(30)
        self.assertEqual((r['visitas'], r['visitas_pecas'], r['cliques'], r['taxa']), (1, 2, 1, 50.0))
        self.assertEqual(DailyCount.objects.count(), 4)
        self.assertEqual(r['origens'][0]['nome'], 'Instagram')

    def test_lista_com_varias_pecas_e_um_clique_so(self):
        self.medir(tipo='whatsapp', origem='direto', pecas=['anel-lua', 'colar-sol'])
        r = metricas.resumo(30)
        self.assertEqual((r['cliques'], len(r['pecas'])), (1, 2))

    def test_equipe_nao_conta(self):
        self.client.force_login(self.equipe)
        self.assertEqual(self.medir(tipo='visita', origem='direto').status_code, 204)
        self.assertFalse(DailyCount.objects.exists())

    def test_recusa_lixo_e_ignora_peca_que_nao_esta_no_site(self):
        for dados in (
            {'tipo': 'x', 'origem': 'direto'},
            {'tipo': 'visita', 'origem': '<script>'},
            {'tipo': ['visita'], 'origem': 'direto'},
            {'tipo': 'visita', 'origem': 'direto', 'pecas': 'anel-lua'},
        ):
            self.assertEqual(self.medir(**dados).status_code, 400, dados)
        self.assertEqual(
            self.client.post(reverse('measure'), '[1]', content_type='application/json').status_code, 400
        )
        Product.objects.filter(pk=self.anel.pk).update(is_active=False)
        self.medir(tipo='visita', origem='direto', pecas=['anel-lua', None, {}])
        self.assertFalse(DailyCount.objects.exists())

    def test_limite_por_visitante(self):
        respostas = {self.medir(tipo='visita', origem='direto').status_code for _ in range(61)}
        self.assertEqual(respostas, {204, 429})

    def test_painel_mostra_os_numeros(self):
        self.medir(tipo='whatsapp', origem='google', pecas=['anel-lua'])
        self.client.force_login(self.equipe)
        pagina = self.client.get(reverse('painel:resultados') + '?dias=abc')
        self.assertContains(pagina, 'Anel Lua')
        self.assertContains(pagina, 'utm_source=instagram')


class WhatsappPrincipalTests(LojaTestCase):
    def pagina(self):
        return self.client.get(self.anel.get_absolute_url())

    def setUp(self):
        SiteConfig.load()
        SiteConfig.objects.update(whatsapp='5537999998888')

    def test_vitrine_destaca_o_whatsapp(self):
        self.assertContains(self.pagina(), 'Chamar no WhatsApp')
        self.assertContains(self.pagina(), 'Anel%20Lua%0Ahttp')

    def test_loja_aberta_destaca_a_compra(self):
        self.abrir_loja()
        self.assertContains(self.pagina(), 'Adicionar ao carrinho')
        self.assertNotContains(self.pagina(), 'Chamar no WhatsApp')

    def test_sem_whatsapp_a_lista_continua(self):
        SiteConfig.objects.update(whatsapp='')
        self.assertContains(self.pagina(), 'op-btn--primary min-h-[54px]" data-add-to-cart')


class SaudeTests(LojaTestCase):
    @override_settings(ALLOWED_HOSTS=['loja.example'], SECURE_SSL_REDIRECT=True)
    def test_responde_ao_dominio_do_railway_sem_https(self):
        r = self.client.get('/saude/', headers={'host': 'healthcheck.railway.app'})
        self.assertEqual((r.status_code, r.content), (200, b'ok'))
        self.assertEqual(self.client.get('/', headers={'host': 'healthcheck.railway.app'}).status_code, 400)

    def test_avisa_quando_o_banco_cai(self):
        with patch('loja.middleware.connection.cursor', side_effect=DatabaseError):
            self.assertEqual(self.client.get('/saude/').status_code, 503)


class BaixarBackupTests(LojaTestCase):
    def test_so_dono_com_senha(self):
        url = reverse('painel:backup')
        self.client.force_login(self.equipe)
        self.assertRedirects(self.client.get(url), reverse('painel:inicio'))
        self.client.force_login(self.dona)
        self.assertContains(self.client.get(reverse('painel:inicio')), 'Baixe um backup')
        self.assertContains(self.client.post(url, {'senha_atual': 'errada'}), 'Senha incorreta')
        with tempfile.TemporaryDirectory() as pasta, self.settings(MEDIA_ROOT=pasta):
            r = self.client.post(url, {'senha_atual': SENHA})
            conteudo = b''.join(r.streaming_content)
        self.assertIn('attachment', r['Content-Disposition'])
        self.assertIn('no-store', r['Cache-Control'])
        self.assertIn('dados.json', zipfile.ZipFile(io.BytesIO(conteudo)).namelist())
        self.assertTrue(AuditLog.objects.filter(action=backup.ACAO, is_sensitive=True).exists())
        self.assertEqual(len(mail.outbox), 1)
        self.assertNotContains(self.client.get(reverse('painel:inicio')), 'Baixe um backup')


class RestaurarTests(TransactionTestCase):
    # Esvazia o banco; devolve o conteúdo inicial para as classes seguintes.
    serialized_rollback = True

    def setUp(self):
        self.pasta = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(self.settings(MEDIA_ROOT=self.pasta / 'media'))
        (self.pasta / 'media/catalog').mkdir(parents=True)
        (self.pasta / 'media/catalog/anel.webp').write_bytes(b'foto')
        prata = Material.objects.create(name='Prata')
        Product.objects.create(name='Anel Lua', material=prata, price=10, image='catalog/anel.webp')
        dona = User.objects.create_superuser('dona', 'dona@example.com', SENHA)
        self.segredo_otp = TOTPDevice.objects.create(user=dona, name='x').key
        cfg = PaymentConfig.load()
        cfg.mp_access_token, cfg.pix_key = 'TOKEN-SECRETO', 'loja@example.com'
        cfg.save()
        ia = IntegrationConfig.load()
        ia.ai_api_key = 'CHAVE-SECRETA'
        ia.save()
        DailyCount.objects.create(day=timezone.localdate(), kind='visita', source='direto', total=7)
        self.zip = self.pasta / 'b.zip'
        with backup.gerar() as f:
            self.zip.write_bytes(f.read())

    def test_ida_e_volta(self):
        Product.objects.all().delete()
        User.objects.create_user('intruso')
        (self.pasta / 'media/catalog/anel.webp').unlink()
        saida = io.StringIO()
        call_command('restaurar_backup', str(self.zip), stdout=saida)
        self.assertIn('1 peças', saida.getvalue())
        self.assertEqual((self.pasta / 'media/catalog/anel.webp').read_bytes(), b'foto')
        self.assertEqual(list(User.objects.values_list('username', flat=True)), ['dona'])
        self.assertTrue(User.objects.get().check_password(SENHA))
        self.assertEqual(PaymentConfig.load().pix_key, 'loja@example.com')
        self.assertEqual(PaymentConfig.load().mp_access_token, '')
        self.assertEqual(DailyCount.objects.get().total, 7)
        # A numeração continua de onde parou, sem repetir id.
        Product.objects.create(name='Outro', material=Material.objects.get(), price=1)

    def test_segredos_ficam_de_fora(self):
        dados = zipfile.ZipFile(self.zip).read('dados.json').decode()
        for segredo in ('TOKEN-SECRETO', 'CHAVE-SECRETA', self.segredo_otp):
            self.assertNotIn(segredo, dados)

    def test_nao_apaga_sem_confirmar_nem_com_arquivo_ruim(self):
        with self.assertRaisesMessage(CommandError, '--substituir'):
            call_command('restaurar_backup', str(self.zip))
        ruim = self.pasta / 'ruim.zip'
        with zipfile.ZipFile(ruim, 'w') as z:
            z.writestr('dados.json', '[{"model": "loja.naoexiste", "fields": {}}]')
        for arquivo in (ruim, self.pasta / 'nada.zip'):
            with self.assertRaises(CommandError):
                call_command('restaurar_backup', str(arquivo), substituir=True)
        self.assertEqual(Product.objects.count(), 1)

    def test_foto_nao_escapa_da_pasta(self):
        with zipfile.ZipFile(self.zip, 'a') as z:
            z.writestr('fotos/../../fora.txt', 'x')
        with self.assertRaises(CommandError):
            call_command('restaurar_backup', str(self.zip), substituir=True)
        self.assertFalse((self.pasta / 'fora.txt').exists())
