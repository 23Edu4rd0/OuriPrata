"""Busca do catálogo.

Entende o jeito como as pessoas digitam: sem acento, no plural, com sinônimo,
com erro de digitação e com o preço no meio da frase ("brinco prata até 150").
"""

import re
import unicodedata
from dataclasses import dataclass, field
from decimal import Decimal
from difflib import get_close_matches
from functools import lru_cache

from .models import Product

# Cada grupo: escrever qualquer um dos termos encontra todos.
SINONIMOS = [
    {'colar', 'gargantilha', 'corrente', 'cordao', 'choker'},
    {'alianca', 'casamento', 'noivado', 'bodas'},
    {'anel', 'solitario'},
    {'brinco', 'argola', 'piercing'},
    {'pulseira', 'bracelete', 'tornozeleira'},
    {'ouro', 'dourado', 'dourada', 'gold'},
    {'prata', 'prateado', 'prateada', 'silver'},
    {'pingente', 'berloque', 'medalha'},
    {'masculino', 'homem', 'marido', 'namorado', 'pai'},
    {'feminino', 'mulher', 'esposa', 'namorada', 'mae'},
]
VAZIAS = set(
    'a o as os um uma uns umas de da do das dos em no na nos nas para pra pro por '
    'com sem e ou que me minha meu quero queria preciso procuro busco buscar '
    'tem voces voce algum alguma joia peca pecas presente reais real r ate '
    'barato barata custando valor preco'.split()
)
MIN_TERMO_APROXIMADO = 4

_NUM = r'(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?(?:\s*reais)?'


@lru_cache(maxsize=8192)
def normalizar(texto):
    sem_acento = unicodedata.normalize('NFKD', texto or '').encode('ascii', 'ignore').decode()
    return re.sub(r'[^a-z0-9]+', ' ', sem_acento.lower()).strip()


@lru_cache(maxsize=8192)
def singular(p):
    if len(p) <= 3:  # noqa: PLR2004
        return p
    for fim, troca in (
        ('oes', 'ao'),
        ('aes', 'ao'),
        ('eis', 'el'),
        ('ais', 'al'),
        ('ns', 'm'),
        ('res', 'r'),
        ('zes', 'z'),
    ):
        if p.endswith(fim):
            return p[: -len(fim)] + troca
    return p[:-1] if p.endswith('s') and not p.endswith('ss') else p


def _termos(texto):
    return [singular(t) for t in normalizar(texto).split()]


def _expandir(termo):
    return next((g for g in SINONIMOS if termo in g), {termo})


@dataclass
class Consulta:
    termos: list = field(default_factory=list)
    preco_min: Decimal | None = None
    preco_max: Decimal | None = None
    corrigido: str = ''


def _valor(m, i=1):
    return Decimal(f'{m.group(i).replace(".", "")}.{m.group(i + 1) or 0}')


def interpretar(texto):
    """Separa o que é palavra do que é faixa de preço."""
    c = Consulta()
    texto = (texto or '')[:120].lower()
    padroes = [
        (rf'entre\s+{_NUM}\s+(?:e|a)\s+{_NUM}', 'faixa'),
        (rf'de\s+{_NUM}\s+a\s+{_NUM}', 'faixa'),
        (rf'(?:até|ate|menos de|abaixo de|no máximo|no maximo)\s+{_NUM}', 'max'),
        (rf'(?:a partir de|acima de|mais de|desde)\s+{_NUM}', 'min'),
    ]
    for padrao, tipo in padroes:
        m = re.search(padrao, texto)
        if not m:
            continue
        if tipo == 'faixa':
            c.preco_min, c.preco_max = sorted((_valor(m), _valor(m, 3)))
        elif tipo == 'max':
            c.preco_max = _valor(m)
        else:
            c.preco_min = _valor(m)
        texto = texto[: m.start()] + ' ' + texto[m.end() :]
    c.termos = [t for t in _termos(texto) if t not in VAZIAS]
    return c


def _documento(p):
    """Campos da peça com o peso de cada um no resultado."""
    return [
        (10, set(_termos(p.name))),
        (7, set(_termos(p.category.name)) if p.category else set()),
        (6, set(_termos(p.search_terms)) | set(_termos(p.sku))),
        (5, set(_termos(p.material.name))),
        (4, set(_termos(p.occasion.name)) if p.occasion else set()),
        (3, {p.gender} if p.gender else set()),
        (1, set(_termos(p.description or ''))),
    ]


def _pontos(termo, doc):
    opcoes = _expandir(termo)
    melhor = 0
    for peso, palavras in doc:
        if termo in palavras:
            melhor = max(melhor, peso)
        elif opcoes & palavras:
            melhor = max(melhor, peso * 0.7)
        elif len(termo) >= 3 and any(w.startswith(termo) for w in palavras):  # noqa: PLR2004
            melhor = max(melhor, peso * 0.6)
    return melhor


def _ranquear(termos, docs):
    resultado = []
    for produto, doc in docs:
        notas = [_pontos(t, doc) for t in termos]
        # Todos os termos precisam aparecer: "anel prata" não deve trazer
        # tudo que é de prata.
        if all(notas):
            resultado.append((sum(notas) + (0.5 if produto.featured else 0), produto))
    resultado.sort(key=lambda r: (-r[0], r[1].name))
    return [p for _, p in resultado]


def buscar(texto, base=None):
    """Devolve (peças em ordem de relevância, Consulta interpretada)."""
    consulta = interpretar(texto)
    produtos = base if base is not None else Product.objects.published()
    produtos = produtos.with_effective_price().for_cards().select_related('category', 'material', 'occasion')
    if consulta.preco_min is not None:
        produtos = produtos.filter(effective_price__gte=consulta.preco_min)
    if consulta.preco_max is not None:
        produtos = produtos.filter(effective_price__lte=consulta.preco_max)
    if not consulta.termos:
        tem_preco = consulta.preco_min is not None or consulta.preco_max is not None
        return (list(produtos) if tem_preco else []), consulta

    docs = [(p, _documento(p)) for p in produtos]
    achados = _ranquear(consulta.termos, docs)
    if achados:
        return achados, consulta

    # Nada encontrado: tenta corrigir a digitação pelas palavras do catálogo.
    vocabulario = {w for _, doc in docs for peso, ws in doc if peso > 1 for w in ws}
    vocabulario |= {w for g in SINONIMOS for w in g}
    corrigidos = []
    for t in consulta.termos:
        perto = [] if len(t) < MIN_TERMO_APROXIMADO else get_close_matches(t, vocabulario, 1, 0.72)
        corrigidos.append(perto[0] if perto else t)
    if corrigidos != consulta.termos:
        achados = _ranquear(corrigidos, docs)
        if achados:
            consulta.corrigido = ' '.join(corrigidos)
    return achados, consulta
