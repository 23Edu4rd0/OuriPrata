"""Cifra os segredos guardados no banco (tokens de pagamento, senha de e-mail).

Quem conseguir uma cópia do banco — backup vazado, acesso de leitura — não leva
junto as credenciais: a chave fica só na variável de ambiente.
"""

import base64
import hashlib
import logging

from cryptography.fernet import Fernet, InvalidToken
from django.conf import settings
from django.db import models

logger = logging.getLogger(__name__)


def _fernet():
    # FIELD_ENCRYPTION_KEY separada permite trocar a SECRET_KEY sem perder os
    # segredos. Sem ela, a chave é derivada da SECRET_KEY.
    origem = settings.FIELD_ENCRYPTION_KEY or settings.SECRET_KEY
    digest = hashlib.sha256(b'ouriprata.campos:' + origem.encode()).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def cifrar(texto):
    return _fernet().encrypt(texto.encode()).decode() if texto else ''


def decifrar(cifrado):
    if not cifrado:
        return ''
    try:
        return _fernet().decrypt(cifrado.encode()).decode()
    except InvalidToken:
        # A chave mudou. Tratar como "não configurado" desliga o recurso e o
        # painel pede o dado de novo, em vez de derrubar o site.
        logger.error('Segredo não pôde ser decifrado: a chave mudou?')
        return ''


class EncryptedField(models.TextField):
    """TextField cifrado em repouso. Em Python o valor aparece aberto."""

    def from_db_value(self, value, expression, connection):
        return decifrar(value)

    def get_prep_value(self, value):
        return cifrar(super().get_prep_value(value) or '')

    def value_to_string(self, obj):
        # Usado por dumpdata e pelo backup: sem isto a chave sairia aberta.
        return ''
