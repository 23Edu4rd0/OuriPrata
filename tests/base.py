import uuid
from decimal import Decimal

from django.contrib.auth.models import User
from django.test import TestCase, override_settings
from django_otp.oath import totp
from django_otp.plugins.otp_totp.models import TOTPDevice

from catalogo.models import Category, Material, Product, ProductVariant
from loja.models import Order, PaymentConfig, ShippingOption, SiteConfig
from loja.pedidos import criar_pedido

SENHA = 'Senha-Forte-123'
DADOS = {
    'customer_name': 'Ana Lima',
    'customer_email': 'ana@example.com',
    'customer_phone': '37999998888',
    'customer_cpf': '529.982.247-25',
    'cep': '35500-000',
    'street': 'Rua A',
    'number': '10',
    'complement': '',
    'district': 'Centro',
    'city': 'Divinópolis',
    'state': 'MG',
    'customer_note': '',
}


@override_settings(PASSWORD_HASHERS=['django.contrib.auth.hashers.MD5PasswordHasher'])
class LojaTestCase(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.prata = Material.objects.create(name='Prata 925')
        cls.aneis = Category.objects.create(name='Anéis')
        cls.anel = Product.objects.create(
            name='Anel Lua', material=cls.prata, category=cls.aneis, price=Decimal('199.90')
        )
        cls.aro16 = ProductVariant.objects.create(product=cls.anel, size='16', stock=2)
        cls.colar = Product.objects.create(
            name='Colar Sol',
            material=cls.prata,
            price=Decimal('100'),
            promo_price=Decimal('80'),
            stock_quantity=1,
        )
        cls.frete = ShippingOption.objects.create(name='Sedex', price=Decimal('20'))
        cls.dona = User.objects.create_superuser('dona', 'dona@example.com', SENHA)
        cls.equipe = User.objects.create_user('equipe', 'equipe@example.com', SENHA, is_staff=True)
        cls.cliente = User.objects.create_user('ana@example.com', 'ana@example.com', SENHA)

    def abrir_loja(self):
        cfg = PaymentConfig.load()
        cfg.pix_active, cfg.pix_key_type, cfg.pix_key = True, 'email', 'loja@example.com'
        cfg.pix_holder, cfg.pix_city = 'Ouri Prata', 'Divinopolis'
        cfg.mp_active, cfg.mp_access_token, cfg.mp_webhook_secret = True, 'TOKEN-1234', 'segredo'
        cfg.save()
        site = SiteConfig.load()
        site.legal_name, site.legal_document = 'Ouri Prata LTDA', '11.222.333/0001-81'
        site.email, site.sales_active = 'loja@example.com', True
        site.save()
        self.dispositivo = TOTPDevice.objects.create(user=self.dona, confirmed=True)

    def codigo(self):
        return f'{totp(self.dispositivo.bin_key):06d}'

    def entrar_painel(self, user=None):
        """Entra como dona, passando pelas duas etapas quando existem."""
        user = user or self.dona
        self.client.force_login(user)
        if user == self.dona and getattr(self, 'dispositivo', None):
            sessao = self.client.session
            sessao['otp_device_id'] = self.dispositivo.persistent_id
            sessao.save()

    def pedido(self, *, itens=None, cupom='', pagamento=Order.PIX, chave=None, email=None):
        return criar_pedido(
            itens=itens or [('colar-sol', '', 1)],
            dados=DADOS | ({'customer_email': email} if email else {}),
            cupom=cupom,
            entrega=str(self.frete.pk),
            pagamento=pagamento,
            chave=chave or uuid.uuid4(),
        )
