import uuid
from decimal import Decimal

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import (
    MaxValueValidator,
    MinValueValidator,
    RegexValidator,
)
from django.db import models
from django.db.models import Q
from django.urls import reverse
from django.utils import timezone

from . import tema
from .cripto import EncryptedField
from .documentos import ESTADOS, documento_valido, so_digitos


class Singleton(models.Model):
    """Configuração com um único registro (pk=1)."""

    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        pass

    @classmethod
    def load(cls):
        return cls.objects.get_or_create(pk=1)[0]


class SiteConfig(Singleton):
    """Tudo que muda a aparência e o comportamento público do site.

    Vai inteiro para os templates, então não pode ter segredo nenhum: chaves e
    senhas ficam em PaymentConfig e IntegrationConfig.
    """

    # Marca
    brand_name = models.CharField('Nome da loja', max_length=60, default='OuriPrata')
    brand_tagline = models.CharField('Complemento do nome', max_length=40, blank=True, default='Joalheria')
    logo = models.ImageField(
        'Logotipo',
        upload_to='marca/',
        blank=True,
        null=True,
        help_text='Opcional. Sem logotipo, o nome aparece escrito.',
    )
    meta_description = models.CharField(
        'Descrição para o Google',
        max_length=160,
        default='Joias em ouro e prata, com atendimento próximo e peças sob medida.',
    )
    footer_text = models.CharField(
        'Texto do rodapé',
        max_length=200,
        blank=True,
        default='Joias em ouro e prata, feitas com amor e cuidado para cada momento especial da sua vida.',
    )

    # Aparência
    palette = models.CharField(
        'Paleta', max_length=20, default='marfim', choices=[(k, v[0]) for k, v in tema.PALETAS.items()]
    )
    accent_color = models.CharField(
        'Cor de destaque própria',
        max_length=7,
        blank=True,
        validators=[RegexValidator(tema.HEX, 'Use o formato #RRGGBB.')],
        help_text='Opcional. Substitui a cor de destaque da paleta.',
    )
    heading_font = models.CharField(
        'Fonte dos títulos',
        max_length=20,
        default='cormorant',
        choices=[(k, v[0]) for k, v in tema.FONTES.items()],
    )

    # Faixa de aviso e banner
    announcement_active = models.BooleanField('Mostrar faixa de aviso', default=False)
    announcement_text = models.CharField('Texto da faixa', max_length=120, blank=True)
    announcement_url = models.CharField(
        'Link da faixa', max_length=200, blank=True, help_text='Opcional. Ex: /promocoes/'
    )
    hero_title = models.CharField('Título do banner', max_length=80, default='Joias para guardar momentos')
    hero_subtitle = models.CharField(
        'Texto do banner',
        max_length=180,
        blank=True,
        default='Ouro e prata em peças escolhidas uma a uma, com atendimento próximo do começo ao fim.',
    )
    hero_button = models.CharField('Botão do banner', max_length=30, blank=True, default='Ver a coleção')
    hero_button_url = models.CharField('Link do botão', max_length=200, blank=True, default='/colecao/')
    hero_image = models.ImageField(
        'Imagem do banner',
        upload_to='banner/',
        blank=True,
        null=True,
        help_text='De preferência horizontal, com 1920 px de largura.',
    )
    hero_image_mobile = models.ImageField(
        'Imagem para celular',
        upload_to='banner/',
        blank=True,
        null=True,
        help_text='Opcional, vertical. Sem ela, usa a mesma do computador.',
    )

    # Contato
    whatsapp = models.CharField(
        'WhatsApp',
        max_length=20,
        blank=True,
        default='5537998623061',
        help_text='Com DDD. Ex: (37) 99999-9999',
    )
    email = models.EmailField('E-mail de contato', blank=True)
    instagram = models.URLField('Instagram', blank=True)
    facebook = models.URLField('Facebook', blank=True)
    tiktok = models.URLField('TikTok', blank=True)
    address = models.CharField(
        'Endereço', max_length=200, blank=True, default='Av. 1° de Junho, 411 – Sala 501, Centro'
    )
    city = models.CharField('Cidade e estado', max_length=80, blank=True, default='Divinópolis – MG')
    maps_url = models.URLField(
        'Link do mapa', blank=True, default='https://maps.app.goo.gl/EhoHJBKm7o2f9R4U7'
    )
    opening_hours = models.CharField(
        'Horário de atendimento', max_length=120, blank=True, default='Segunda a sexta, das 9h às 17h'
    )

    # Dados legais (exibidos no rodapé quando a venda está ligada)
    legal_name = models.CharField('Razão social ou nome completo', max_length=120, blank=True)
    legal_document = models.CharField('CNPJ ou CPF', max_length=20, blank=True)

    # Vendas
    show_prices = models.BooleanField(
        'Mostrar preços',
        default=True,
        help_text='Desligado, o site mostra "Consulte" em todas as peças. '
        'Com a venda online ligada, os preços sempre aparecem.',
    )
    sales_active = models.BooleanField('Venda online ligada', default=False)
    order_expiration_hours = models.PositiveSmallIntegerField(
        'Prazo para pagar (horas)',
        default=24,
        validators=[MinValueValidator(1), MaxValueValidator(240)],
        help_text='Passado o prazo sem pagamento, o pedido é cancelado e as peças voltam ao estoque.',
    )

    # Recursos
    try_on_active = models.BooleanField('Provador virtual ligado', default=True)
    assistant_active = models.BooleanField('Assistente ligado', default=True)
    assistant_name = models.CharField('Nome do assistente', max_length=30, default='Aurora')
    assistant_greeting = models.CharField(
        'Mensagem de boas-vindas',
        max_length=200,
        default='Oi! Posso ajudar a encontrar uma peça, escolher um presente ou tirar dúvidas sobre a loja.',
    )

    class Meta:
        verbose_name = 'Configuração do site'

    def __str__(self):
        return self.brand_name

    def clean(self):
        if self.whatsapp:
            numero = so_digitos(self.whatsapp)
            if len(numero) in {10, 11}:
                numero = '55' + numero
            if len(numero) not in {12, 13}:
                raise ValidationError({'whatsapp': 'Informe DDD e número.'})
            self.whatsapp = numero
        if self.legal_document and not documento_valido(self.legal_document):
            raise ValidationError({'legal_document': 'CPF ou CNPJ inválido.'})
        for campo in ('announcement_url', 'hero_button_url'):
            valor = getattr(self, campo)
            # Sem isto daria para gravar javascript:... num link do site.
            if valor and not (
                valor.startswith('https://') or (valor.startswith('/') and not valor.startswith('//'))
            ):
                raise ValidationError({campo: 'Use um endereço do site (/colecao/) ou https://...'})

    @property
    def css_vars(self):
        return tema.variaveis_css(self.palette, self.accent_color, self.heading_font)

    @property
    def whatsapp_display(self):
        n = self.whatsapp.removeprefix('55')
        return f'({n[:2]}) {n[2:-4]}-{n[-4:]}' if len(n) >= 10 else n  # noqa: PLR2004

    @property
    def whatsapp_url(self):
        return f'https://wa.me/{self.whatsapp}' if self.whatsapp else ''


class PaymentConfig(Singleton):
    """Para onde vai o dinheiro. Só muda com confirmação de senha."""

    PIX_KEY_TYPES = [
        ('cpf', 'CPF'),
        ('cnpj', 'CNPJ'),
        ('email', 'E-mail'),
        ('telefone', 'Telefone'),
        ('aleatoria', 'Chave aleatória'),
    ]

    pix_active = models.BooleanField('Aceitar Pix direto', default=False)
    pix_key_type = models.CharField('Tipo da chave', max_length=10, choices=PIX_KEY_TYPES, blank=True)
    pix_key = models.CharField('Chave Pix', max_length=77, blank=True)
    pix_holder = models.CharField(
        'Titular da conta',
        max_length=60,
        blank=True,
        help_text='Como aparece no banco. O cliente vê esse nome ao pagar.',
    )
    pix_city = models.CharField('Cidade do titular', max_length=40, blank=True)
    pix_bank = models.CharField(
        'Banco', max_length=60, blank=True, help_text='Aparece para o cliente conferir antes de pagar.'
    )
    pix_discount_percent = models.DecimalField(
        'Desconto no Pix (%)',
        max_digits=4,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0), MaxValueValidator(50)],
    )

    mp_active = models.BooleanField('Aceitar cartão e boleto (Mercado Pago)', default=False)
    mp_access_token = EncryptedField('Access Token', blank=True)
    mp_webhook_secret = EncryptedField('Assinatura secreta do webhook', blank=True)

    class Meta:
        verbose_name = 'Configuração de pagamento'

    @property
    def pix_ready(self):
        return bool(self.pix_active and self.pix_key and self.pix_holder and self.pix_city)

    @property
    def mp_ready(self):
        return bool(self.mp_active and self.mp_access_token and self.mp_webhook_secret)

    @property
    def ready(self):
        return self.pix_ready or self.mp_ready


class IntegrationConfig(Singleton):
    """E-mail e inteligência artificial."""

    smtp_host = models.CharField(
        'Servidor (SMTP)', max_length=120, blank=True, help_text='Ex: smtp.gmail.com'
    )
    smtp_port = models.PositiveIntegerField(
        'Porta', default=587, choices=[(587, '587 (TLS)'), (465, '465 (SSL)')]
    )
    smtp_user = models.CharField('Usuário', max_length=120, blank=True)
    smtp_password = EncryptedField('Senha', blank=True)
    smtp_from = models.EmailField('E-mail do remetente', blank=True)

    AI_MODELS = [
        ('claude-opus-5-6', 'Claude Opus 5.6 — respostas mais cuidadosas'),
        ('claude-sonnet-5-6', 'Claude Sonnet 5.6 — equilíbrio de custo'),
        ('claude-haiku-5-5', 'Claude Haiku 5.5 — mais barato e rápido'),
    ]
    ai_api_key = EncryptedField('Chave da API da Anthropic', blank=True)
    ai_model = models.CharField('Modelo', max_length=40, choices=AI_MODELS, default='claude-opus-5-6')
    ai_instructions = models.TextField(
        'Orientações para o assistente',
        max_length=2000,
        blank=True,
        help_text='Ex: "Sempre ofereça a consulta personalizada para alianças."',
    )
    ai_daily_limit = models.PositiveIntegerField(
        'Limite de respostas com IA por dia',
        default=200,
        validators=[MaxValueValidator(10000)],
        help_text='Protege contra gasto inesperado. Passado o limite, o '
        'assistente continua respondendo no modo básico.',
    )

    class Meta:
        verbose_name = 'Integrações'

    @property
    def smtp_ready(self):
        return bool(self.smtp_host and self.smtp_from)


class HomeSection(models.Model):
    KEYS = [
        ('vantagens', 'Faixa de vantagens'),
        ('categorias', 'Categorias'),
        ('lancamentos', 'Lançamentos'),
        ('promocoes', 'Promoções e cupons'),
        ('estacao', 'Coleção da estação'),
        ('destaques', 'Peças em destaque'),
        ('provador', 'Convite ao provador virtual'),
        ('colecoes', 'Coleções'),
        ('depoimentos', 'Depoimentos'),
        ('consulta', 'Convite à consulta personalizada'),
        ('perguntas', 'Perguntas frequentes'),
    ]
    key = models.CharField(max_length=20, choices=KEYS, unique=True, editable=False)
    title = models.CharField('Título', max_length=80, blank=True)
    subtitle = models.CharField('Texto de apoio', max_length=240, blank=True)
    is_active = models.BooleanField('Mostrar', default=True)
    order = models.PositiveSmallIntegerField('Ordem', default=0)

    class Meta:
        ordering = ['order']
        verbose_name = 'Seção da página inicial'
        verbose_name_plural = 'Seções da página inicial'

    def __str__(self):
        return self.get_key_display()

    @property
    def template(self):
        return f'landing_page/secoes/{self.key}.html'


class Benefit(models.Model):
    ICONS = [
        ('award', 'Medalha'),
        ('shield-check', 'Escudo'),
        ('truck', 'Caminhão'),
        ('arrow-repeat', 'Troca'),
        ('gem', 'Joia'),
        ('water', 'Água'),
        ('stars', 'Brilho'),
        ('palette', 'Paleta'),
        ('gift', 'Presente'),
        ('heart', 'Coração'),
        ('credit-card', 'Cartão'),
        ('whatsapp', 'WhatsApp'),
    ]
    PLACES = [('home', 'Página inicial'), ('peca', 'Página da peça')]
    text = models.CharField('Texto', max_length=60)
    icon = models.CharField('Ícone', max_length=20, choices=ICONS, default='gem')
    place = models.CharField('Onde aparece', max_length=10, choices=PLACES, default='home')
    is_active = models.BooleanField('Mostrar', default=True)
    order = models.PositiveSmallIntegerField('Ordem', default=0)

    class Meta:
        ordering = ['place', 'order', 'id']
        verbose_name = 'Vantagem'
        verbose_name_plural = 'Vantagens'

    def __str__(self):
        return self.text


class Testimonial(models.Model):
    name = models.CharField('Nome', max_length=60)
    city = models.CharField('Cidade', max_length=60, blank=True)
    text = models.TextField('Depoimento', max_length=500)
    rating = models.PositiveSmallIntegerField(
        'Nota', default=5, choices=[(i, str(i)) for i in range(5, 0, -1)]
    )
    is_active = models.BooleanField('Mostrar', default=True)
    order = models.PositiveSmallIntegerField('Ordem', default=0)

    class Meta:
        ordering = ['order', 'id']
        verbose_name = 'Depoimento'
        verbose_name_plural = 'Depoimentos'

    def __str__(self):
        return self.name


class Faq(models.Model):
    question = models.CharField('Pergunta', max_length=160)
    answer = models.TextField('Resposta', max_length=1500)
    is_active = models.BooleanField('Mostrar', default=True)
    order = models.PositiveSmallIntegerField('Ordem', default=0)

    class Meta:
        ordering = ['order', 'id']
        verbose_name = 'Pergunta frequente'
        verbose_name_plural = 'Perguntas frequentes'

    def __str__(self):
        return self.question


class Page(models.Model):
    slug = models.SlugField(unique=True, editable=False)
    title = models.CharField('Título', max_length=100)
    subtitle = models.CharField('Texto de apoio', max_length=200, blank=True)
    body = models.TextField(
        'Conteúdo',
        help_text='Uma linha em branco separa parágrafos. Comece a '
        'linha com "## " para subtítulo, "- " para lista e use **negrito**.',
    )
    image = models.ImageField('Imagem', upload_to='paginas/', blank=True, null=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['title']
        verbose_name = 'Página'
        verbose_name_plural = 'Páginas'

    def __str__(self):
        return self.title


class ShippingOption(models.Model):
    name = models.CharField('Nome', max_length=60, help_text='Ex: Sedex, Motoboy, Retirada na loja')
    price = models.DecimalField(
        'Preço', max_digits=8, decimal_places=2, default=0, validators=[MinValueValidator(0)]
    )
    days = models.CharField('Prazo', max_length=60, help_text='Ex: 3 a 7 dias úteis')
    states = models.JSONField(
        'Estados atendidos', default=list, blank=True, help_text='Nenhum marcado = todo o Brasil.'
    )
    free_above = models.DecimalField(
        'Grátis a partir de',
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
        help_text='Em branco, nunca fica grátis.',
    )
    is_pickup = models.BooleanField('É retirada na loja', default=False)
    is_active = models.BooleanField('Ativa', default=True)
    order = models.PositiveSmallIntegerField('Ordem', default=0)

    class Meta:
        ordering = ['order', 'price']
        verbose_name = 'Forma de entrega'
        verbose_name_plural = 'Formas de entrega'

    def __str__(self):
        return self.name


class CouponQuerySet(models.QuerySet):
    def valid_now(self):
        agora = timezone.now()
        return self.filter(
            Q(starts_at__isnull=True) | Q(starts_at__lte=agora),
            Q(ends_at__isnull=True) | Q(ends_at__gt=agora),
            is_active=True,
        )


class Coupon(models.Model):
    PERCENT, FIXED, SHIPPING = 'percentual', 'valor', 'frete'
    KINDS = [(PERCENT, 'Porcentagem'), (FIXED, 'Valor em reais'), (SHIPPING, 'Frete grátis')]

    code = models.CharField(
        'Código',
        max_length=30,
        unique=True,
        validators=[RegexValidator(r'^[A-Za-z0-9_-]{3,30}$', 'Use de 3 a 30 letras, números, - ou _.')],
    )
    description = models.CharField(
        'Descrição', max_length=120, blank=True, help_text='Ex: 10% na primeira compra'
    )
    kind = models.CharField('Tipo de desconto', max_length=12, choices=KINDS, default=PERCENT)
    value = models.DecimalField(
        'Valor',
        max_digits=8,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
        help_text='Porcentagem ou reais. Ignorado em frete grátis.',
    )
    min_subtotal = models.DecimalField(
        'Compra mínima', max_digits=10, decimal_places=2, default=0, validators=[MinValueValidator(0)]
    )
    starts_at = models.DateTimeField('Começa em', null=True, blank=True)
    ends_at = models.DateTimeField('Termina em', null=True, blank=True)
    max_uses = models.PositiveIntegerField('Limite total de usos', null=True, blank=True)
    max_uses_per_customer = models.PositiveIntegerField(
        'Limite por cliente', null=True, blank=True, default=1
    )
    first_purchase_only = models.BooleanField('Só na primeira compra', default=False)
    applies_to_sale_items = models.BooleanField('Vale para peças em promoção', default=True)
    is_public = models.BooleanField(
        'Divulgar no site',
        default=False,
        help_text='Aparece na página de promoções, no carrinho e no assistente.',
    )
    is_active = models.BooleanField('Ativo', default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    objects = CouponQuerySet.as_manager()

    class Meta:
        ordering = ['-created_at']
        verbose_name = 'Cupom'
        verbose_name_plural = 'Cupons'

    def __str__(self):
        return self.code

    def save(self, *args, **kwargs):
        self.code = self.code.strip().upper()
        super().save(*args, **kwargs)

    def clean(self):
        self.code = (self.code or '').strip().upper()
        if self.kind == self.PERCENT and not 0 < self.value <= 100:  # noqa: PLR2004
            raise ValidationError({'value': 'Informe uma porcentagem entre 1 e 100.'})
        if self.kind == self.FIXED and self.value <= 0:
            raise ValidationError({'value': 'Informe o valor do desconto.'})
        if self.starts_at and self.ends_at and self.ends_at <= self.starts_at:
            raise ValidationError({'ends_at': 'O fim precisa ser depois do início.'})

    @property
    def label(self):
        from .templatetags.loja import brl  # noqa: PLC0415

        if self.kind == self.SHIPPING:
            return 'Frete grátis'
        if self.kind == self.FIXED:
            return f'{brl(self.value)} de desconto'
        return f'{self.value.normalize():f}% de desconto'

    @property
    def situation(self):
        agora = timezone.now()
        if not self.is_active:
            return 'Desativado'
        if self.starts_at and self.starts_at > agora:
            return 'Agendado'
        if self.ends_at and self.ends_at <= agora:
            return 'Encerrado'
        if self.max_uses is not None and self.uses >= self.max_uses:
            return 'Esgotado'
        return 'Valendo'

    @property
    def uses(self):
        return self.orders.exclude(status=Order.CANCELED).count()


class Order(models.Model):
    PENDING, PAID, PREPARING = 'pendente', 'pago', 'preparando'
    SHIPPED, DELIVERED = 'enviado', 'entregue'
    CANCELED, REFUNDED = 'cancelado', 'reembolsado'
    STATUS = [
        (PENDING, 'Aguardando pagamento'),
        (PAID, 'Pago'),
        (PREPARING, 'Em preparação'),
        (SHIPPED, 'Enviado'),
        (DELIVERED, 'Entregue'),
        (CANCELED, 'Cancelado'),
        (REFUNDED, 'Reembolsado'),
    ]
    PIX, MP = 'pix', 'mercadopago'
    METHODS = [(PIX, 'Pix'), (MP, 'Cartão ou boleto (Mercado Pago)')]

    # Endereço público do pedido. O número sequencial seria adivinhável e
    # exporia nome e endereço dos outros clientes.
    public_id = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    # Enviada pelo formulário: clicar duas vezes em "finalizar" não gera dois pedidos.
    idempotency_key = models.UUIDField(unique=True, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name='orders'
    )
    status = models.CharField(max_length=12, choices=STATUS, default=PENDING, db_index=True)
    payment_method = models.CharField(max_length=12, choices=METHODS)

    customer_name = models.CharField('Nome completo', max_length=120)
    customer_email = models.EmailField('E-mail', db_index=True)
    customer_phone = models.CharField('Celular (WhatsApp)', max_length=20)
    customer_cpf = models.CharField('CPF (opcional, para nota fiscal)', max_length=14, blank=True)

    cep = models.CharField('CEP', max_length=9, blank=True)
    street = models.CharField('Rua', max_length=120, blank=True)
    number = models.CharField('Número', max_length=15, blank=True)
    complement = models.CharField('Complemento', max_length=60, blank=True)
    district = models.CharField('Bairro', max_length=80, blank=True)
    city = models.CharField('Cidade', max_length=80, blank=True)
    state = models.CharField('Estado', max_length=2, blank=True, choices=ESTADOS)

    shipping_name = models.CharField(max_length=60)
    shipping_days = models.CharField(max_length=60, blank=True)
    is_pickup = models.BooleanField(default=False)
    customer_note = models.TextField('Observações', max_length=500, blank=True)

    subtotal = models.DecimalField(max_digits=10, decimal_places=2)
    coupon = models.ForeignKey(
        Coupon, null=True, blank=True, on_delete=models.SET_NULL, related_name='orders'
    )
    coupon_code = models.CharField(max_length=30, blank=True)
    discount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    pix_discount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    shipping_price = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    total = models.DecimalField(max_digits=10, decimal_places=2)

    payment_informed_at = models.DateTimeField(null=True, blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)
    expires_at = models.DateTimeField()
    stock_reserved = models.BooleanField(default=True)
    mp_init_point = models.URLField(max_length=500, blank=True)
    mp_payment_id = models.CharField(max_length=40, blank=True)

    tracking_code = models.CharField('Código de rastreio', max_length=60, blank=True)
    internal_note = models.TextField('Anotações internas', max_length=1000, blank=True)
    attention = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = 'Pedido'
        verbose_name_plural = 'Pedidos'
        constraints = [
            models.CheckConstraint(condition=Q(total__gte=0), name='pedido_total_nao_negativo'),
        ]

    def __str__(self):
        return self.code

    @property
    def code(self):
        return f'OP-{self.pk:05d}'

    def get_absolute_url(self):
        return reverse('order_detail', args=[self.public_id])

    @property
    def is_payable(self):
        return self.status == self.PENDING

    @property
    def whatsapp_customer(self):
        n = so_digitos(self.customer_phone)
        return f'https://wa.me/{n if len(n) > 11 else "55" + n}'  # noqa: PLR2004


class OrderItem(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='items')
    product = models.ForeignKey(
        'catalogo.Product', null=True, on_delete=models.SET_NULL, related_name='order_items'
    )
    # Cópia: o pedido precisa continuar igual se a peça mudar de nome ou preço.
    name = models.CharField(max_length=100)
    variant = models.CharField(max_length=30, blank=True)
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)
    quantity = models.PositiveSmallIntegerField(validators=[MinValueValidator(1)])

    @property
    def total(self):
        return self.unit_price * self.quantity

    def __str__(self):
        return f'{self.quantity}x {self.name}'


class OrderEvent(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='events')
    text = models.CharField(max_length=200)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at', '-id']


class ContactMessage(models.Model):
    KINDS = [('contato', 'Contato'), ('consulta', 'Consulta personalizada')]
    kind = models.CharField(max_length=10, choices=KINDS, default='contato')
    name = models.CharField('Seu nome', max_length=80)
    email = models.EmailField('E-mail', blank=True)
    phone = models.CharField('WhatsApp', max_length=20, blank=True)
    text = models.TextField('Mensagem', max_length=3000)
    is_done = models.BooleanField('Resolvida', default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['is_done', '-created_at']
        verbose_name = 'Mensagem'
        verbose_name_plural = 'Mensagens'

    def __str__(self):
        return f'{self.name} ({self.get_kind_display()})'


class AuditLog(models.Model):
    """Quem mudou o quê. Só se escreve: o painel não oferece editar nem apagar."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL)
    username = models.CharField(max_length=150, blank=True)
    action = models.CharField(max_length=200)
    detail = models.CharField(max_length=500, blank=True)
    ip = models.GenericIPAddressField(null=True, blank=True)
    is_sensitive = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-created_at', '-id']


class DailyCount(models.Model):
    """Soma do dia por peça e origem (veja loja/metricas.py). Sem dado pessoal."""

    VISIT, WHATSAPP = 'visita', 'whatsapp'
    KINDS = [(VISIT, 'Visita'), (WHATSAPP, 'Clique no WhatsApp')]
    SOURCES = [
        ('instagram', 'Instagram'),
        ('whatsapp', 'WhatsApp'),
        ('facebook', 'Facebook'),
        ('google', 'Google'),
        ('outro', 'Outro site'),
        ('direto', 'Endereço direto'),
    ]

    day = models.DateField()
    kind = models.CharField(max_length=10, choices=KINDS)
    source = models.CharField(max_length=12, choices=SOURCES)
    product = models.ForeignKey('catalogo.Product', on_delete=models.CASCADE, null=True, related_name='+')
    total = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['day', 'kind', 'source', 'product'],
                condition=models.Q(product__isnull=False),
                name='contagem_unica_por_peca',
            ),
            models.UniqueConstraint(
                fields=['day', 'kind', 'source'],
                condition=models.Q(product__isnull=True),
                name='contagem_unica_do_site',
            ),
        ]

    def __str__(self):
        return f'{self.day} {self.kind} {self.source}: {self.total}'


class RateLimitCounter(models.Model):
    """Contador por janela de tempo (veja loja/limites.py)."""

    key = models.CharField(max_length=100)
    window = models.BigIntegerField()
    expires_at = models.DateTimeField(db_index=True)
    count = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['key', 'window'], name='limite_unico_por_janela'),
        ]


ZERO = Decimal('0.00')
