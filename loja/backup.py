"""Cópia de segurança: cadastros, pedidos, contas e fotos num zip.

Ficam de fora, de propósito, as chaves de serviços (EncryptedField sai em
branco) e as da verificação em duas etapas: quem achar o arquivo não consegue
entrar no painel nem usar a conta do Mercado Pago. Depois de restaurar, elas
são cadastradas de novo.
"""

import json
import tempfile
import zipfile
from io import StringIO
from pathlib import Path

from django.conf import settings
from django.core.management import call_command
from django.core.serializers.base import DeserializationError
from django.db import DatabaseError, connection, transaction
from django.utils import timezone

from .models import AuditLog

TABELAS = ['auth.group', 'auth.user', 'accounts', 'catalogo', 'loja']
ACAO = 'Baixou o backup'
VALIDADE_DIAS = 7


class BackupErro(Exception):
    pass


def gerar():
    """Devolve o zip aberto. O arquivo temporário some ao ser fechado."""
    dados = StringIO()
    aninhado = connection.in_atomic_block
    with transaction.atomic():
        if connection.vendor == 'postgresql' and not aninhado:
            # Uma foto única do banco: um pedido feito no meio da cópia não sai
            # pela metade.
            with connection.cursor() as c:
                c.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ')
        call_command(
            'dumpdata',
            *TABELAS,
            exclude=['loja.ratelimitcounter'],
            use_natural_foreign_keys=True,
            stdout=dados,
        )
    arquivo = tempfile.TemporaryFile()  # noqa: SIM115 - quem fecha é a resposta
    raiz = Path(settings.MEDIA_ROOT)
    with zipfile.ZipFile(arquivo, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('sobre.json', json.dumps({'formato': 1, 'criado_em': timezone.now().isoformat()}))
        z.writestr('dados.json', dados.getvalue())
        for foto in sorted(raiz.rglob('*')) if raiz.is_dir() else []:
            if foto.is_file():
                # Imagem já é comprimida; comprimir de novo só gasta tempo.
                z.write(foto, f'fotos/{foto.relative_to(raiz).as_posix()}', zipfile.ZIP_STORED)
    arquivo.seek(0)
    return arquivo


def restaurar(caminho):
    """Troca TODO o conteúdo atual pelo do arquivo."""
    try:
        with zipfile.ZipFile(caminho) as z:
            if z.testzip() or 'dados.json' not in z.namelist():
                raise BackupErro('O arquivo está danificado ou não é um backup deste site.')
            _restaurar_banco(z.read('dados.json'))
            return _restaurar_fotos(z)
    except (zipfile.BadZipFile, FileNotFoundError) as erro:
        raise BackupErro('Não consegui abrir o arquivo de backup.') from erro


def _restaurar_banco(dados):
    with tempfile.TemporaryDirectory() as pasta:
        fixture = Path(pasta) / 'dados.json'
        fixture.write_bytes(dados)
        # Tudo ou nada: se a carga falhar, o conteúdo anterior continua lá.
        try:
            with transaction.atomic():
                call_command('flush', interactive=False, verbosity=0)
                call_command('loaddata', str(fixture), verbosity=0)
        except (DeserializationError, DatabaseError) as erro:
            raise BackupErro('O conteúdo não pôde ser lido. Nada foi mudado.') from erro


def _restaurar_fotos(z):
    raiz = Path(settings.MEDIA_ROOT).resolve()
    total = 0
    for item in z.infolist():
        if item.is_dir() or not item.filename.startswith('fotos/'):
            continue
        destino = (raiz / item.filename.removeprefix('fotos/')).resolve()
        if not destino.is_relative_to(raiz):
            raise BackupErro('O arquivo tenta gravar fora da pasta de fotos.')
        destino.parent.mkdir(parents=True, exist_ok=True)
        destino.write_bytes(z.read(item))
        total += 1
    return total


def ultimo():
    return (
        AuditLog.objects
        .filter(action=ACAO)
        .order_by('-created_at')
        .values_list('created_at', flat=True)
        .first()
    )


def atrasado():
    quando = ultimo()
    return quando is None or (timezone.now() - quando).days >= VALIDADE_DIAS
