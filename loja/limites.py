"""Limite de tentativas por janela de tempo.

Fica no banco porque o gunicorn roda mais de um processo: um contador em memória
deixaria cada processo contar sozinho.
"""

import hashlib
import random
import time
from datetime import timedelta

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import F
from django.utils import timezone

from .models import RateLimitCounter


def ip_do_cliente(request):
    """IP informado pelo proxy de confiança (CLIENT_IP_HEADER).

    X-Forwarded-For não serve: o visitante pode mandar o cabeçalho já
    preenchido e trocar de "IP" a cada tentativa.
    """
    ip = request.META.get(settings.CLIENT_IP_HEADER) or request.META.get('REMOTE_ADDR', '')
    return ip.strip()


def _chave(acao, quem):
    # Resumo em vez do valor: e-mail e IP não precisam ficar guardados aqui.
    return f'{acao}:{hashlib.sha256(str(quem).lower().encode()).hexdigest()[:40]}'


def _linha(acao, quem, segundos):
    return _chave(acao, quem), int(time.time() // segundos)


def estourou(acao, quem, limite, segundos):
    """Consulta sem contar."""
    chave, janela = _linha(acao, quem, segundos)
    return RateLimitCounter.objects.filter(key=chave, window=janela, count__gte=limite).exists()


def registrar(acao, quem, segundos):
    """Conta uma tentativa e devolve o total na janela."""
    chave, janela = _linha(acao, quem, segundos)
    linhas = RateLimitCounter.objects.filter(key=chave, window=janela)
    if not linhas.update(count=F('count') + 1):
        try:
            with transaction.atomic():
                RateLimitCounter.objects.create(
                    key=chave,
                    window=janela,
                    count=1,
                    expires_at=timezone.now() + timedelta(seconds=segundos * 2),
                )
        except IntegrityError:
            linhas.update(count=F('count') + 1)
    if random.random() < 0.01:  # noqa: PLR2004, S311 - faxina ocasional
        RateLimitCounter.objects.filter(expires_at__lt=timezone.now()).delete()
    return linhas.values_list('count', flat=True).first() or 1


def permitido(acao, quem, limite, segundos):
    """Conta e responde se ainda está dentro do limite."""
    return registrar(acao, quem, segundos) <= limite


def limpar(acao, quem, segundos):
    chave, janela = _linha(acao, quem, segundos)
    RateLimitCounter.objects.filter(key=chave, window=janela).delete()
