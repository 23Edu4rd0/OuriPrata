"""Contagem de visitas e de cliques no WhatsApp.

Só somas por dia: nada aqui identifica quem visitou. Quem conta é o navegador
(static/assets/js/medir.js), porque robôs e prévias de link abrem a página sem
rodar JavaScript e inflariam as visitas.
"""

from datetime import timedelta

from django.db import IntegrityError, transaction
from django.db.models import F, Q, Sum
from django.utils import timezone

from catalogo.models import Product

from .models import DailyCount

ORIGENS = dict(DailyCount.SOURCES)
TIPOS = dict(DailyCount.KINDS)
MAX_PECAS = 20


def _somar(**chave):
    linhas = DailyCount.objects.filter(**chave)
    if linhas.update(total=F('total') + 1):
        return
    try:
        with transaction.atomic():
            DailyCount.objects.create(**chave, total=1)
    except IntegrityError:  # outra requisição criou a linha no mesmo instante
        linhas.update(total=F('total') + 1)


def registrar(tipo, origem, slugs=()):
    """Visita sem peça é a visita ao site. O clique soma sempre no total do
    site, porque uma lista de interesse pode levar várias peças de uma vez."""
    hoje = timezone.localdate()
    ids = list(Product.objects.published().filter(slug__in=slugs).order_by('pk').values_list('pk', flat=True))
    if tipo == DailyCount.WHATSAPP or not slugs:
        _somar(day=hoje, kind=tipo, source=origem, product=None)
    for pk in ids:
        _somar(day=hoje, kind=tipo, source=origem, product_id=pk)


def _por_cem(cliques, visitas):
    return round(100 * cliques / visitas, 1) if visitas else None


def resumo(dias):
    inicio = timezone.localdate() - timedelta(days=dias - 1)
    linhas = DailyCount.objects.filter(day__gte=inicio)
    visitas = Sum('total', filter=Q(kind=DailyCount.VISIT), default=0)
    cliques = Sum('total', filter=Q(kind=DailyCount.WHATSAPP), default=0)

    site = linhas.filter(product=None)
    pecas = linhas.exclude(product=None)
    soma = pecas.aggregate(v=visitas, c=cliques)
    return {
        **site.aggregate(visitas=visitas, cliques=cliques),
        'visitas_pecas': soma['v'],
        'taxa': _por_cem(soma['c'], soma['v']),
        'origens': [
            {**o, 'nome': ORIGENS.get(o['source'], o['source'])}
            for o in site.values('source').annotate(v=visitas, c=cliques).order_by('-v', '-c')
        ],
        'pecas': [
            {**p, 'taxa': _por_cem(p['c'], p['v'])}
            for p in pecas
            .values('product_id', 'product__name')
            .annotate(v=visitas, c=cliques)
            .order_by('-c', '-v', 'product__name')[:50]
        ],
    }
