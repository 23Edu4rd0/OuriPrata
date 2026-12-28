from django import forms
from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.forms import (
    AuthenticationForm,
    PasswordResetForm,
    UserCreationForm,
)
from django.core.exceptions import ValidationError

from loja.forms import EstiloMixin
from loja.limites import estourou, ip_do_cliente, limpar, permitido, registrar

User = get_user_model()
JANELA = 15 * 60


class LoginForm(EstiloMixin, AuthenticationForm):
    """Aceita usuário ou e-mail e limita tentativas por conta e por IP."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields['username'].label = 'E-mail ou usuário'

    def clean(self):
        digitado = (self.cleaned_data.get('username') or '').strip()
        ip = ip_do_cliente(self.request)
        par = f'{digitado}|{ip}'
        # O par (conta + IP) barra quem insiste sem trancar a dona da conta,
        # que está em outro IP. O limite por conta, mais folgado, cobre ataques
        # vindos de muitos endereços.
        if (
            estourou('login-par', par, 6, JANELA)
            or estourou('login-ip', ip, 40, JANELA)
            or estourou('login-conta', digitado, 60, JANELA)
        ):
            raise ValidationError(
                'Muitas tentativas. Aguarde 15 minutos ou redefina sua senha.', code='limite'
            )
        if '@' in digitado:
            contas = list(User.objects.filter(email__iexact=digitado)[:2])
            if len(contas) == 1:
                self.cleaned_data['username'] = contas[0].get_username()
        try:
            dados = super().clean()
        except ValidationError:
            for acao, quem in (('login-par', par), ('login-ip', ip), ('login-conta', digitado)):
                registrar(acao, quem, JANELA)
            raise ValidationError('E-mail ou senha incorretos.', code='invalid_login') from None
        limpar('login-par', par, JANELA)
        return dados


class SignupForm(EstiloMixin, UserCreationForm):
    first_name = forms.CharField(
        label='Nome', max_length=60, widget=forms.TextInput(attrs={'autocomplete': 'given-name'})
    )
    last_name = forms.CharField(
        label='Sobrenome',
        max_length=80,
        required=False,
        widget=forms.TextInput(attrs={'autocomplete': 'family-name'}),
    )
    email = forms.EmailField(
        label='E-mail', max_length=150, widget=forms.EmailInput(attrs={'autocomplete': 'email'})
    )

    class Meta(UserCreationForm.Meta):
        fields = ('first_name', 'last_name', 'email')

    def clean_email(self):
        email = self.cleaned_data['email'].lower()
        if (
            User.objects.filter(email__iexact=email).exists()
            or User.objects.filter(username__iexact=email).exists()
        ):
            raise ValidationError('Já existe uma conta com este e-mail. Tente entrar.')
        return email

    def save(self, commit=True):
        self.instance.username = self.cleaned_data['email']
        return super().save(commit)


class DadosForm(EstiloMixin, forms.ModelForm):
    class Meta:
        model = User
        fields = ('first_name', 'last_name')
        labels = {'first_name': 'Nome', 'last_name': 'Sobrenome'}


class RedefinirSenhaForm(EstiloMixin, PasswordResetForm):
    def save(self, *args, **kwargs):
        # O link usa o endereço configurado, nunca o cabeçalho Host da
        # requisição (veja SITE_URL em config/settings/base.py).
        request = kwargs.get('request')
        if not permitido('senha', self.cleaned_data['email'], 4, 3600) or not permitido(
            'senha-ip', ip_do_cliente(request), 15, 3600
        ):
            return
        if settings.SITE_URL:
            esquema, dominio = settings.SITE_URL.split('://', 1)
            kwargs['domain_override'] = dominio
            kwargs['use_https'] = esquema == 'https'
        super().save(*args, **kwargs)


class ExcluirContaForm(EstiloMixin, forms.Form):
    senha = forms.CharField(
        label='Sua senha', widget=forms.PasswordInput(attrs={'autocomplete': 'current-password'})
    )
