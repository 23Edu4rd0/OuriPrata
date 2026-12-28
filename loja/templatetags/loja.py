import json
import re
from decimal import Decimal, InvalidOperation

from django import template
from django.utils.html import escape
from django.utils.safestring import mark_safe

register = template.Library()


@register.filter
def brl(valor):
    """1299.9 -> R$ 1.299,90"""
    try:
        texto = f'{Decimal(str(valor)):,.2f}'
    except (InvalidOperation, TypeError):
        return ''
    return 'R$ ' + texto.replace(',', '_').replace('.', ',').replace('_', '.')


@register.filter
def numero(valor):
    """Número com ponto, para data-* e JSON (o JS não entende vírgula)."""
    return '' if valor is None else f'{Decimal(str(valor)):.2f}'


@register.filter
def nome_publico(user):
    """Nome para mostrar a outras pessoas, sem revelar e-mail ou sobrenome."""
    if user.first_name:
        inicial = f' {user.last_name[0]}.' if user.last_name else ''
        return f'{user.first_name}{inicial}'
    return user.get_username().split('@')[0]


def _inline(texto):
    return re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', texto)


@register.filter
def texto_rico(valor):
    """Subtítulos, listas e negrito. Escapa antes de formatar: HTML vira texto."""
    blocos = []
    for bloco in re.split(r'\n\s*\n', escape(valor or '').replace('\r\n', '\n')):
        lista, linhas = [], []

        def fechar():
            if linhas:
                blocos.append(f'<p>{"<br>".join(linhas)}</p>')  # noqa: B023
                linhas.clear()  # noqa: B023
            if lista:  # noqa: B023
                blocos.append('<ul>' + ''.join(f'<li>{i}</li>' for i in lista) + '</ul>')  # noqa: B023
                lista.clear()  # noqa: B023

        for linha in bloco.strip().split('\n'):
            if linha.startswith('## '):
                fechar()
                blocos.append(f'<h2>{_inline(linha[3:])}</h2>')
            elif linha.startswith('- '):
                if linhas:
                    fechar()
                lista.append(_inline(linha[2:]))
            elif linha.strip():
                if lista:
                    fechar()
                linhas.append(_inline(linha))
        fechar()
    return mark_safe(''.join(blocos))  # noqa: S308


@register.filter
def json_ld(dados):
    """JSON para <script type="application/ld+json">. Escapa <, > e & para um
    nome de peça com "</script>" não encerrar o bloco."""
    texto = json.dumps(dados, ensure_ascii=False)
    for c, e in (('<', '\\u003c'), ('>', '\\u003e'), ('&', '\\u0026')):
        texto = texto.replace(c, e)
    return mark_safe(texto)  # noqa: S308


@register.filter
def celula(valor):
    """Valor de tabela do painel: sim/não e dinheiro no formato brasileiro."""
    if isinstance(valor, bool):
        return 'Sim' if valor else 'Não'
    return brl(valor) if isinstance(valor, Decimal) else valor
