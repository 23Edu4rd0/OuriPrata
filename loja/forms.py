from django import forms
from django.core.exceptions import ValidationError

from .documentos import cpf_valido, so_digitos, uf_do_cep
from .models import ContactMessage, Order

CLASSE = 'op-field op-field--block'


class EstiloMixin:
    """Aplica o visual dos campos e liga os erros aos campos (leitor de tela)."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for campo in self.fields.values():
            tipo = campo.widget
            if not isinstance(
                tipo,
                (forms.CheckboxInput, forms.CheckboxSelectMultiple, forms.RadioSelect, forms.HiddenInput),
            ):
                tipo.attrs['class'] = f'{tipo.attrs.get("class", "")} {CLASSE}'.strip()


class HoneypotMixin(forms.Form):
    """Campo invisível: pessoas deixam vazio, robôs preenchem."""

    site_url = forms.CharField(
        required=False, widget=forms.TextInput(attrs={'tabindex': '-1', 'autocomplete': 'off'})
    )

    @property
    def parece_robo(self):
        return bool(self.data.get('site_url'))


class CheckoutForm(EstiloMixin, forms.ModelForm):
    aceite = forms.BooleanField(error_messages={'required': 'É preciso aceitar para continuar.'})

    class Meta:
        model = Order
        fields = [
            'customer_name',
            'customer_email',
            'customer_phone',
            'customer_cpf',
            'cep',
            'street',
            'number',
            'complement',
            'district',
            'city',
            'state',
            'customer_note',
        ]
        widgets = {
            'customer_name': forms.TextInput(attrs={'autocomplete': 'name'}),
            'customer_email': forms.EmailInput(attrs={'autocomplete': 'email'}),
            'customer_phone': forms.TextInput(
                attrs={'autocomplete': 'tel-national', 'inputmode': 'tel', 'type': 'tel'}
            ),
            'customer_cpf': forms.TextInput(attrs={'inputmode': 'numeric', 'autocomplete': 'off'}),
            'cep': forms.TextInput(attrs={'autocomplete': 'postal-code', 'inputmode': 'numeric'}),
            'street': forms.TextInput(attrs={'autocomplete': 'address-line1'}),
            'complement': forms.TextInput(attrs={'autocomplete': 'address-line2'}),
            'district': forms.TextInput(attrs={'autocomplete': 'address-level3'}),
            'city': forms.TextInput(attrs={'autocomplete': 'address-level2'}),
            'customer_note': forms.Textarea(attrs={'rows': 2}),
        }

    def __init__(self, *args, retirada=False, **kwargs):
        self.retirada = retirada
        super().__init__(*args, **kwargs)

    def clean_customer_name(self):
        nome = ' '.join(self.cleaned_data['customer_name'].split())
        if ' ' not in nome:
            raise ValidationError('Informe nome e sobrenome.')
        return nome

    def clean_customer_email(self):
        return self.cleaned_data['customer_email'].lower()

    def clean_customer_phone(self):
        n = so_digitos(self.cleaned_data['customer_phone'])
        if len(n) not in {10, 11}:
            raise ValidationError('Informe DDD e número.')
        return n

    def clean_customer_cpf(self):
        cpf = self.cleaned_data['customer_cpf']
        if cpf and not cpf_valido(cpf):
            raise ValidationError('CPF inválido.')
        return so_digitos(cpf)

    def clean(self):
        dados = super().clean()
        if self.retirada:
            return dados
        for campo in ('cep', 'street', 'number', 'district', 'city', 'state'):
            if not dados.get(campo) and campo not in self.errors:
                self.add_error(campo, 'Preencha este campo.')
        cep, uf = dados.get('cep'), dados.get('state')
        if cep:
            esperado = uf_do_cep(cep)
            if esperado is None:
                self.add_error('cep', 'CEP não encontrado.')
            elif uf and uf != esperado:
                # O frete é calculado pelo CEP; estado diferente seria entrega
                # cara com frete barato.
                self.add_error('state', f'Este CEP é de {esperado}.')
        return dados


class ContatoForm(EstiloMixin, HoneypotMixin, forms.ModelForm):
    class Meta:
        model = ContactMessage
        fields = ['name', 'phone', 'email', 'text']
        widgets = {
            'name': forms.TextInput(attrs={'autocomplete': 'name'}),
            'phone': forms.TextInput(attrs={'autocomplete': 'tel-national', 'type': 'tel'}),
            'email': forms.EmailInput(attrs={'autocomplete': 'email'}),
            'text': forms.Textarea(attrs={'rows': 5}),
        }

    def clean(self):
        dados = super().clean()
        if not dados.get('phone') and not dados.get('email') and not self.errors:
            raise ValidationError('Deixe um WhatsApp ou e-mail para podermos responder.')
        return dados


class ConsultaForm(ContatoForm):
    TIPOS = ['Anel', 'Aliança', 'Colar ou gargantilha', 'Brinco', 'Pulseira', 'Outro']
    ORCAMENTOS = ['Até R$ 200', 'R$ 200 a R$ 500', 'R$ 500 a R$ 1.500', 'Acima de R$ 1.500']

    tipo = forms.ChoiceField(label='Tipo de joia', required=False)
    metal = forms.ChoiceField(label='Metal', required=False)
    ocasiao = forms.ChoiceField(label='Ocasião', required=False)
    orcamento = forms.ChoiceField(label='Orçamento', required=False)

    def __init__(self, *args, **kwargs):
        from catalogo.models import Material, Occasion  # noqa: PLC0415

        super().__init__(*args, **kwargs)
        self.fields['text'].label = 'Conte o que você imagina'

        def opcoes(vazio, valores):
            return [('', vazio)] + [(v, v) for v in valores]

        self.fields['tipo'].choices = opcoes('Ainda não sei', self.TIPOS)
        self.fields['metal'].choices = opcoes(
            'Sem preferência', Material.objects.values_list('name', flat=True)
        )
        self.fields['ocasiao'].choices = opcoes(
            'Sem ocasião definida', Occasion.objects.values_list('name', flat=True)
        )
        self.fields['orcamento'].choices = opcoes('Prefiro conversar', self.ORCAMENTOS)

    def save(self, commit=True):
        self.instance.kind = 'consulta'
        extras = [
            f'{self.fields[c].label}: {self.cleaned_data[c]}'
            for c in ('tipo', 'metal', 'ocasiao', 'orcamento')
            if self.cleaned_data[c]
        ]
        if extras:
            self.instance.text = '\n'.join(extras) + '\n\n' + self.cleaned_data['text']
        return super().save(commit)
