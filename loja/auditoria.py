import logging

from django.contrib.auth import get_user_model

from .limites import ip_do_cliente
from .models import AuditLog

logger = logging.getLogger(__name__)


def auditar(request, acao, detalhe='', sensivel=False):
    user = request.user if request.user.is_authenticated else None
    AuditLog.objects.create(
        user=user,
        username=user.get_username() if user else '',
        action=acao[:200],
        detail=detalhe[:500],
        ip=_ip_ou_nada(request),
        is_sensitive=sensivel,
    )
    if sensivel:
        from .emails import avisar_alteracao_sensivel  # noqa: PLC0415

        avisar_alteracao_sensivel(acao, user)


def _ip_ou_nada(request):
    import ipaddress  # noqa: PLC0415

    try:
        return str(ipaddress.ip_address(ip_do_cliente(request)))
    except ValueError:
        return None


def emails_dos_donos():
    return list(
        get_user_model()
        .objects.filter(is_superuser=True, is_active=True)
        .exclude(email='')
        .values_list('email', flat=True)
    )
