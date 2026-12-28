"""Decide se o site é portfólio ou loja."""

from django.contrib.auth import get_user_model
from django_otp.plugins.otp_totp.models import TOTPDevice

from .models import PaymentConfig, ShippingOption, SiteConfig


def requisitos(site=None):
    """O que falta para vender: [(texto, cumprido, nome da tela no painel)]."""
    site = site or SiteConfig.load()
    donos = get_user_model().objects.filter(is_superuser=True, is_active=True)
    return [
        ('Cadastrar a conta que recebe os pagamentos', PaymentConfig.load().ready, 'painel:pagamentos'),
        (
            'Informar razão social (ou nome) e CNPJ/CPF',
            bool(site.legal_name and site.legal_document),
            'painel:contato',
        ),
        (
            'Informar e-mail, WhatsApp e endereço de contato',
            bool(site.email and site.whatsapp and site.address and site.city),
            'painel:contato',
        ),
        (
            'Cadastrar pelo menos uma forma de entrega',
            ShippingOption.objects.filter(is_active=True).exists(),
            'painel:entregas',
        ),
        (
            'Ativar a verificação em duas etapas',
            TOTPDevice.objects.filter(user__in=donos, confirmed=True).exists(),
            'painel:seguranca',
        ),
    ]


def vendas_abertas(site=None):
    site = site or SiteConfig.load()
    # A chave desligada é o caso comum e dispensa as outras consultas.
    return site.sales_active and all(ok for _, ok, _ in requisitos(site))
