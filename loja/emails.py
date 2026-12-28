"""E-mails do site. Falha de envio nunca derruba uma compra: vira log."""

import logging

from django.conf import settings
from django.core.mail import EmailMessage, get_connection
from django.core.mail.backends.smtp import EmailBackend as SMTPBackend

from .models import IntegrationConfig, SiteConfig

logger = logging.getLogger(__name__)


class PainelEmailBackend(SMTPBackend):
    """SMTP com as credenciais cadastradas no painel (lidas a cada envio)."""

    def __init__(self, *args, **kwargs):
        cfg = IntegrationConfig.load()
        self.configurado = cfg.smtp_ready
        super().__init__(
            host=cfg.smtp_host,
            port=cfg.smtp_port,
            username=cfg.smtp_user,
            password=cfg.smtp_password,
            use_tls=cfg.smtp_port != 465,  # noqa: PLR2004
            use_ssl=cfg.smtp_port == 465,
            timeout=10,  # noqa: PLR2004
            fail_silently=kwargs.get('fail_silently', False),
        )

    def send_messages(self, email_messages):
        if not self.configurado:
            logger.info('E-mail não enviado: servidor não configurado no painel')
            return 0
        remetente = f'{SiteConfig.load().brand_name} <{IntegrationConfig.load().smtp_from}>'
        for m in email_messages:
            if m.from_email == settings.DEFAULT_FROM_EMAIL:
                m.from_email = remetente
        return super().send_messages(email_messages)


def enviar(assunto, corpo, para, responder_para=None):
    para = [p for p in para if p]
    if not para:
        return False
    try:
        # Quebra de linha no assunto seria injeção de cabeçalho; o Django barra
        # com erro, aqui só garantimos que nem chegue lá.
        assunto = ' '.join(assunto.split())
        return bool(
            EmailMessage(
                assunto,
                corpo,
                settings.DEFAULT_FROM_EMAIL,
                para,
                reply_to=[responder_para] if responder_para else None,
                connection=get_connection(),
            ).send()
        )
    except Exception:
        logger.exception('Falha ao enviar e-mail')
        return False


def _link(pedido):
    return f'{settings.SITE_URL}{pedido.get_absolute_url()}' if settings.SITE_URL else ''


def _resumo(pedido):
    from .templatetags.loja import brl  # noqa: PLC0415

    linhas = [
        f'{i.quantity}x {i.name}{f" (tam. {i.variant})" if i.variant else ""} — {brl(i.total)}'
        for i in pedido.items.all()
    ]
    linhas += [
        '',
        f'Entrega: {pedido.shipping_name} ({brl(pedido.shipping_price)})',
        f'Total: {brl(pedido.total)}',
    ]
    return '\n'.join(linhas)


def pedido_recebido(pedido):
    from .auditoria import emails_dos_donos  # noqa: PLC0415

    site = SiteConfig.load()
    link = _link(pedido)
    enviar(
        f'Recebemos seu pedido {pedido.code}',
        f'Olá, {pedido.customer_name.split()[0]}!\n\nRecebemos seu pedido {pedido.code}.\n\n'
        f'{_resumo(pedido)}\n\n'
        + (f'Para pagar ou acompanhar: {link}\n\n' if link else '')
        + f'Obrigado,\n{site.brand_name}',
        [pedido.customer_email],
        site.email,
    )
    enviar(
        f'Novo pedido {pedido.code}',
        f'{pedido.customer_name} fez um pedido.\n\n{_resumo(pedido)}\n\nAbra o painel para acompanhar.',
        [site.email] if site.email else emails_dos_donos(),
    )


def situacao_mudou(pedido):
    site = SiteConfig.load()
    extra = f'Código de rastreio: {pedido.tracking_code}\n\n' if pedido.tracking_code else ''
    link = _link(pedido)
    enviar(
        f'Pedido {pedido.code}: {pedido.get_status_display().lower()}',
        f'Olá, {pedido.customer_name.split()[0]}!\n\nSeu pedido {pedido.code} agora está: '
        f'{pedido.get_status_display()}.\n\n{extra}'
        + (f'Detalhes: {link}\n\n' if link else '')
        + site.brand_name,
        [pedido.customer_email],
        site.email,
    )


def avisar_alteracao_sensivel(acao, user):
    from .auditoria import emails_dos_donos  # noqa: PLC0415

    site = SiteConfig.load()
    enviar(
        f'Alteração de segurança em {site.brand_name}',
        f'{acao}\nFeita por: {user.get_username() if user else "desconhecido"}\n\n'
        'Se não foi você, entre no painel agora, troque sua senha e confira a '
        'conta de recebimento.',
        emails_dos_donos(),
    )
