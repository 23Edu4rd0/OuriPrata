from django import forms
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import UploadedFile
from django.db import models as db
from django.forms import inlineformset_factory, modelformset_factory
from django_otp import user_has_device, verify_token
from django_otp.plugins.otp_static.models import StaticDevice
from django_otp.plugins.otp_totp.models import TOTPDevice

from catalogo.models import (
    Category,
    Collection,
    Material,
    Occasion,
    Product,
    ProductImage,
    ProductVariant,
)
from loja import mercadopago, pix
from loja.documentos import ESTADOS
from loja.forms import EstiloMixin
from loja.imagens import otimizar
from loja.limites import permitido
from loja.models import (
    Benefit,
    Coupon,
    Faq,
    HomeSection,
    IntegrationConfig,
    Order,
    Page,
    PaymentConfig,
    ShippingOption,
    SiteConfig,
    Testimonial,
)

User = get_user_model()
DATA_HORA = '%Y-%m-%dT%H:%M'


class ImagemWidget(forms.ClearableFileInput):
    template_name = 'painel/widgets/imagem.html'

    def __init__(self, attrs=None):
        super().__init__({'accept': 'image/jpeg,image/png,image/webp', **(attrs or {})})


class PainelForm(EstiloMixin, forms.ModelForm):
    """Base dos formulários: widgets do painel e fotos otimizadas ao salvar."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for campo in self.fields.values():
            if isinstance(campo, forms.ImageField):
                campo.widget = ImagemWidget()
            elif isinstance(campo, forms.DateTimeField):
                campo.widget = forms.DateTimeInput(
                    format=DATA_HORA, attrs={'type': 'datetime-local', 'class': 'op-field op-field--block'}
                )
                campo.input_formats = [DATA_HORA]

    def clean(self):
        dados = super().clean()
        for nome, campo in self.fields.items():
            arquivo = dados.get(nome)
            if isinstance(campo, forms.ImageField) and isinstance(arquivo, UploadedFile):
                try:
                    dados[nome] = otimizar(arquivo)
                except ValidationError as erro:
                    self.add_error(nome, erro)
        return dados


class ConfirmacaoMixin(forms.Form):
    """Pede a senha de novo (e o código, se houver) antes de gravar.

    Protege contra o caso mais provável de prejuízo: computador destravado ou
    sessão roubada usada para trocar o destino do dinheiro.
    """

    senha_atual = forms.CharField(
        label='Sua senha', widget=forms.PasswordInput(attrs={'autocomplete': 'current-password'})
    )
    codigo = forms.CharField(
        label='Código de verificação',
        required=False,
        max_length=20,
        widget=forms.TextInput(attrs={'autocomplete': 'one-time-code', 'inputmode': 'numeric'}),
    )

    def __init__(self, *args, user, **kwargs):
        self.user = user
        super().__init__(*args, **kwargs)
        self.tem_dispositivo = user_has_device(user)
        if not self.tem_dispositivo:
            del self.fields['codigo']

    def clean(self):
        dados = super().clean()
        # Só confere quando o resto está certo: o código vale uma vez, e seria
        # gasto à toa por causa de um campo mal preenchido.
        if self.errors:
            return dados
        if not permitido('confirmar-senha', self.user.pk, 8, 900):
            raise ValidationError('Muitas tentativas. Aguarde 15 minutos.')
        if not self.user.check_password(dados.get('senha_atual', '')):
            self.add_error('senha_atual', 'Senha incorreta.')
        elif self.tem_dispositivo and not conferir_codigo(self.user, dados.get('codigo')):
            self.add_error('codigo', 'Código incorreto ou já usado. Espere o próximo.')
        return dados


def conferir_codigo(user, codigo):
    """Testa o código no aplicativo e nos códigos de reserva."""
    codigo = (codigo or '').replace(' ', '').lower()
    if not codigo:
        return None
    for dispositivo in [
        *TOTPDevice.objects.filter(user=user, confirmed=True),
        *StaticDevice.objects.filter(user=user, confirmed=True),
    ]:
        if verify_token(user, dispositivo.persistent_id, codigo):
            return dispositivo
    return None


class SegredoMixin:
    """Campos cifrados nunca voltam para a tela: em branco, mantém o atual."""

    segredos = ()

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._atuais = {c: getattr(self.instance, c) for c in self.segredos}
        for nome in self.segredos:
            atual = self._atuais[nome]
            self.initial[nome] = ''
            self.fields[nome].widget = forms.PasswordInput(
                attrs={
                    'autocomplete': 'new-password',
                    'class': 'op-field op-field--block',
                    'placeholder': f'•••••••• (termina em {atual[-4:]})' if atual else '',
                }
            )
            if atual:
                self.fields[nome].help_text = 'Já cadastrado. Preencha só para trocar.'

    def clean(self):
        dados = super().clean()
        for nome in self.segredos:
            dados[nome] = (dados.get(nome) or '').strip() or self._atuais[nome]
        return dados


# --- Catálogo ---------------------------------------------------------------


class ProdutoForm(PainelForm):
    refazer_recorte = forms.BooleanField(
        label='Gerar de novo a imagem do provador a partir da foto principal', required=False
    )

    class Meta:
        model = Product
        fields = [
            'name',
            'description',
            'category',
            'material',
            'occasion',
            'gender',
            'price',
            'promo_price',
            'promo_starts_at',
            'promo_ends_at',
            'stock_quantity',
            'sku',
            'weight_grams',
            'dimensions',
            'image',
            'is_active',
            'featured',
            'search_terms',
            'try_on_type',
            'try_on_image',
        ]
        labels = {
            'name': 'Nome',
            'description': 'Descrição',
            'category': 'Categoria',
            'occasion': 'Ocasião',
            'gender': 'Gênero',
            'stock_quantity': 'Estoque',
            'image': 'Foto principal',
        }
        help_texts = {
            'stock_quantity': 'Em branco = sem controle. Se a peça tem tamanhos, use a tabela de tamanhos.',
            'promo_price': 'Menor que o preço normal. Em branco, sem promoção.',
        }
        widgets = {'description': forms.Textarea(attrs={'rows': 5})}


class FotoForm(PainelForm):
    class Meta:
        model = ProductImage
        fields = ['image', 'order']
        labels = {'image': 'Foto', 'order': 'Ordem'}


class TamanhoForm(PainelForm):
    class Meta:
        model = ProductVariant
        fields = ['size', 'stock']
        labels = {'size': 'Tamanho', 'stock': 'Estoque'}


FotosFormSet = inlineformset_factory(
    Product, ProductImage, form=FotoForm, extra=1, max_num=10, validate_max=True
)
TamanhosFormSet = inlineformset_factory(Product, ProductVariant, form=TamanhoForm, extra=1, max_num=40)


class CategoriaForm(PainelForm):
    class Meta:
        model = Category
        fields = ['name', 'image']
        labels = {'name': 'Nome', 'image': 'Imagem'}


class MaterialForm(PainelForm):
    class Meta:
        model = Material
        fields = ['name']
        labels = {'name': 'Nome'}


class OcasiaoForm(PainelForm):
    class Meta:
        model = Occasion
        fields = ['name']
        labels = {'name': 'Nome'}


class ColecaoForm(PainelForm):
    class Meta:
        model = Collection
        fields = ['name', 'description', 'image', 'featured', 'is_season', 'season_label', 'products']
        labels = {
            'name': 'Nome',
            'description': 'Descrição',
            'image': 'Imagem',
            'featured': 'Mostrar na página inicial',
            'products': 'Peças',
        }
        widgets = {'products': forms.CheckboxSelectMultiple, 'description': forms.Textarea(attrs={'rows': 3})}


# --- Vendas -----------------------------------------------------------------


class CupomForm(PainelForm):
    class Meta:
        model = Coupon
        fields = [
            'code',
            'description',
            'kind',
            'value',
            'min_subtotal',
            'starts_at',
            'ends_at',
            'max_uses',
            'max_uses_per_customer',
            'first_purchase_only',
            'applies_to_sale_items',
            'is_public',
            'is_active',
        ]


class EntregaForm(PainelForm):
    states = forms.MultipleChoiceField(
        label='Estados atendidos',
        choices=ESTADOS,
        required=False,
        widget=forms.CheckboxSelectMultiple,
        help_text='Nenhum marcado = todo o Brasil.',
    )

    class Meta:
        model = ShippingOption
        fields = ['name', 'price', 'days', 'free_above', 'is_pickup', 'states', 'is_active', 'order']


class PedidoForm(PainelForm):
    class Meta:
        model = Order
        fields = ['tracking_code', 'internal_note']
        widgets = {'internal_note': forms.Textarea(attrs={'rows': 3})}


# --- Conteúdo ---------------------------------------------------------------


class DepoimentoForm(PainelForm):
    class Meta:
        model = Testimonial
        fields = ['name', 'city', 'text', 'rating', 'is_active', 'order']
        widgets = {'text': forms.Textarea(attrs={'rows': 4})}


class VantagemForm(PainelForm):
    class Meta:
        model = Benefit
        fields = ['text', 'icon', 'place', 'is_active', 'order']


class PerguntaForm(PainelForm):
    class Meta:
        model = Faq
        fields = ['question', 'answer', 'is_active', 'order']


class PaginaForm(PainelForm):
    class Meta:
        model = Page
        fields = ['title', 'subtitle', 'body', 'image']
        widgets = {'body': forms.Textarea(attrs={'rows': 18})}


class SecaoForm(PainelForm):
    class Meta:
        model = HomeSection
        fields = ['title', 'subtitle', 'is_active', 'order']


SecoesFormSet = modelformset_factory(HomeSection, form=SecaoForm, extra=0)


# --- Configurações ----------------------------------------------------------


class AparenciaForm(PainelForm):
    usar_cor = forms.BooleanField(label='Usar uma cor de destaque própria', required=False)

    class Meta:
        model = SiteConfig
        fields = [
            'brand_name',
            'brand_tagline',
            'logo',
            'palette',
            'accent_color',
            'heading_font',
            'announcement_active',
            'announcement_text',
            'announcement_url',
            'hero_title',
            'hero_subtitle',
            'hero_button',
            'hero_button_url',
            'hero_image',
            'hero_image_mobile',
            'footer_text',
            'meta_description',
        ]
        widgets = {'palette': forms.RadioSelect, 'heading_font': forms.RadioSelect}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields['accent_color'].widget = forms.TextInput(attrs={'type': 'color'})
        self.initial['usar_cor'] = bool(self.instance.accent_color)

    def clean_accent_color(self):
        # O seletor de cor do navegador nunca manda vazio; quem decide é a caixa.
        return self.cleaned_data['accent_color'] if self.data.get('usar_cor') else ''


class ContatoLojaForm(PainelForm):
    class Meta:
        model = SiteConfig
        fields = [
            'whatsapp',
            'email',
            'instagram',
            'facebook',
            'tiktok',
            'address',
            'city',
            'maps_url',
            'opening_hours',
            'legal_name',
            'legal_document',
        ]


class VendasForm(PainelForm):
    class Meta:
        model = SiteConfig
        fields = ['sales_active', 'show_prices', 'order_expiration_hours']


class PagamentoForm(SegredoMixin, ConfirmacaoMixin, PainelForm):
    segredos = ('mp_access_token', 'mp_webhook_secret')

    class Meta:
        model = PaymentConfig
        fields = [
            'pix_active',
            'pix_key_type',
            'pix_key',
            'pix_holder',
            'pix_city',
            'pix_bank',
            'pix_discount_percent',
            'mp_active',
            'mp_access_token',
            'mp_webhook_secret',
        ]

    def clean(self):
        # Valida os dados antes: a confirmação (super) só gasta o código de
        # verificação se não houver erro.
        d = self.cleaned_data
        if d.get('pix_active'):
            for campo in ('pix_key_type', 'pix_key', 'pix_holder', 'pix_city'):
                if not d.get(campo):
                    self.add_error(campo, 'Preencha para aceitar Pix.')
        if d.get('pix_key'):
            try:
                d['pix_key'] = pix.validar_chave(d.get('pix_key_type'), d['pix_key'])
            except ValueError as erro:
                self.add_error('pix_key', str(erro))
        token = d.get('mp_access_token')
        if d.get('mp_active'):
            if not (token or self._atuais['mp_access_token']):
                self.add_error('mp_access_token', 'Preencha para aceitar cartão e boleto.')
            if not (d.get('mp_webhook_secret') or self._atuais['mp_webhook_secret']):
                self.add_error('mp_webhook_secret', 'Preencha para confirmar pagamentos com segurança.')
        dados = super().clean()
        if token and not self.errors:
            try:
                mercadopago.testar_token(token)
            except mercadopago.MercadoPagoErro:
                self.add_error(
                    'mp_access_token', 'O Mercado Pago recusou este token. Confira e tente de novo.'
                )
        return dados


class EmailForm(SegredoMixin, ConfirmacaoMixin, PainelForm):
    segredos = ('smtp_password',)

    class Meta:
        model = IntegrationConfig
        fields = ['smtp_host', 'smtp_port', 'smtp_user', 'smtp_password', 'smtp_from']


class ChaveIAForm(SegredoMixin, ConfirmacaoMixin, PainelForm):
    segredos = ('ai_api_key',)
    remover_chave = forms.BooleanField(label='Remover a chave cadastrada', required=False)

    class Meta:
        model = IntegrationConfig
        fields = ['ai_api_key', 'ai_model', 'ai_daily_limit', 'ai_instructions']
        widgets = {'ai_instructions': forms.Textarea(attrs={'rows': 4})}

    def clean(self):
        dados = super().clean()
        if dados.get('remover_chave'):
            dados['ai_api_key'] = ''
        return dados


class RecursosForm(PainelForm):
    class Meta:
        model = SiteConfig
        fields = ['assistant_active', 'assistant_name', 'assistant_greeting', 'try_on_active']


# --- Segurança e equipe -----------------------------------------------------


class CodigoForm(EstiloMixin, forms.Form):
    codigo = forms.CharField(
        label='Código de 6 dígitos',
        max_length=20,
        widget=forms.TextInput(
            attrs={'autocomplete': 'one-time-code', 'inputmode': 'numeric', 'autofocus': True}
        ),
    )


class ConfirmarForm(EstiloMixin, ConfirmacaoMixin):
    pass


class EquipeForm(EstiloMixin, ConfirmacaoMixin):
    email = forms.EmailField(
        label='E-mail da conta', help_text='Confirme antes com a pessoa que a conta é dela.'
    )
    papel = forms.ChoiceField(
        label='Acesso',
        choices=[
            ('equipe', 'Equipe — peças, pedidos e conteúdo'),
            ('dono', 'Dono — tudo, inclusive pagamentos e equipe'),
        ],
    )

    field_order = ['email', 'papel', 'senha_atual', 'codigo']

    def clean(self):
        contas = list(
            User.objects.filter(db.Q(email__iexact=self.cleaned_data.get('email', '')), is_active=True)[:2]
        )
        if len(contas) != 1:
            self.add_error('email', 'Não há conta com este e-mail. Peça para a pessoa se cadastrar no site.')
        else:
            self.conta = contas[0]
        return super().clean()
