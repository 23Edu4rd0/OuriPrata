"""Criação e mudança de situação dos pedidos."""

import logging
from datetime import timedelta

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import F
from django.utils import timezone

from catalogo.models import Product, ProductVariant

from . import emails, mercadopago
from .models import Coupon, Order, OrderEvent, OrderItem, SiteConfig
from .precos import cotar

logger = logging.getLogger(__name__)


class PedidoErro(Exception):
    """Mensagem pronta para mostrar ao cliente."""


# Para onde cada situação pode ir. Evita, por exemplo, "entregue" -> "pendente".
TRANSICOES = {
    Order.PENDING: {Order.PAID, Order.CANCELED},
    Order.PAID: {Order.PREPARING, Order.SHIPPED, Order.CANCELED, Order.REFUNDED},
    Order.PREPARING: {Order.SHIPPED, Order.DELIVERED, Order.CANCELED, Order.REFUNDED},
    Order.SHIPPED: {Order.DELIVERED, Order.REFUNDED},
    Order.DELIVERED: {Order.REFUNDED},
    Order.CANCELED: set(),
    Order.REFUNDED: set(),
}


@transaction.atomic
def criar_pedido(*, itens, dados, cupom, entrega, pagamento, chave, user=None):
    existente = Order.objects.filter(idempotency_key=chave).first()
    if existente:
        return existente

    if cupom:
        # A trava no cupom faz dois pedidos simultâneos disputarem o último uso
        # em fila, em vez de os dois passarem pela contagem.
        list(Coupon.objects.select_for_update().filter(code=cupom.strip().upper()))
    slugs = [i[0] for i in itens]
    # Sempre na mesma ordem: dois pedidos com as mesmas peças não se travam.
    produtos = list(
        Product.objects.select_for_update(of=('self',)).published().filter(slug__in=slugs).order_by('pk')
    )
    list(ProductVariant.objects.select_for_update().filter(product__in=produtos).order_by('pk'))

    cotacao = cotar(
        itens,
        cupom=cupom,
        cep=dados.get('cep', ''),
        entrega=entrega,
        email=dados['customer_email'],
        pagamento=pagamento,
        produtos=produtos,
    )
    if cotacao.removed:
        raise PedidoErro('Uma das peças saiu do site. Volte ao carrinho para revisar.')
    if not cotacao.lines:
        raise PedidoErro('Seu carrinho está vazio.')
    if cotacao.problems:
        raise PedidoErro(' '.join(cotacao.problems))
    if cotacao.coupon_error:
        raise PedidoErro(cotacao.coupon_error)
    if not cotacao.shipping:
        raise PedidoErro('Escolha uma forma de entrega disponível para o seu CEP.')
    if cotacao.total <= 0:
        raise PedidoErro('Não foi possível fechar um pedido sem valor. Fale conosco.')

    horas = SiteConfig.load().order_expiration_hours
    pedido = Order.objects.create(
        idempotency_key=chave,
        user=user,
        payment_method=pagamento,
        shipping_name=cotacao.shipping['name'],
        shipping_days=cotacao.shipping['days'],
        is_pickup=cotacao.shipping['is_pickup'],
        shipping_price=cotacao.shipping['price'],
        subtotal=cotacao.subtotal,
        discount=cotacao.discount,
        pix_discount=cotacao.pix_discount,
        total=cotacao.total,
        coupon=cotacao.coupon,
        coupon_code=cotacao.coupon.code if cotacao.coupon else '',
        expires_at=timezone.now() + timedelta(hours=horas),
        **dados,
    )
    OrderItem.objects.bulk_create([
        OrderItem(
            order=pedido,
            product=li.product,
            name=li.product.name,
            variant=li.variant.size if li.variant else '',
            unit_price=li.unit_price,
            quantity=li.quantity,
        )
        for li in cotacao.lines
    ])
    _mover_estoque(pedido, -1)
    OrderEvent.objects.create(order=pedido, text='Pedido recebido', user=user)
    transaction.on_commit(lambda: emails.pedido_recebido(pedido))
    return pedido


def _mover_estoque(pedido, sinal):
    for item in pedido.items.all():
        if item.product_id is None:
            continue
        qtd = F('stock') + sinal * item.quantity
        if item.variant:
            ProductVariant.objects.filter(product_id=item.product_id, size=item.variant).update(stock=qtd)
        else:
            # Estoque ilimitado (NULL) continua NULL.
            Product.objects.filter(pk=item.product_id, stock_quantity__isnull=False).update(
                stock_quantity=F('stock_quantity') + sinal * item.quantity
            )


def _tentar_reservar_de_novo(pedido):
    """Pagamento que chegou depois do cancelamento: a peça pode já ter saído."""
    try:
        with transaction.atomic():
            for item in pedido.items.all():
                if item.product_id is None:
                    raise PedidoErro
                if item.variant:
                    ok = ProductVariant.objects.filter(
                        product_id=item.product_id, size=item.variant, stock__gte=item.quantity
                    ).update(stock=F('stock') - item.quantity)
                else:
                    produto = Product.objects.filter(pk=item.product_id)
                    ok = produto.filter(stock_quantity__isnull=True).exists() or (
                        produto.filter(stock_quantity__gte=item.quantity).update(
                            stock_quantity=F('stock_quantity') - item.quantity
                        )
                    )
                if not ok:
                    raise PedidoErro
        return True
    except PedidoErro:
        return False


@transaction.atomic
def mudar_situacao(pedido_id, nova, *, user=None, motivo='', avisar=True):
    """Única porta para mudar a situação; trava o pedido durante a mudança."""
    pedido = Order.objects.select_for_update().get(pk=pedido_id)
    if nova == pedido.status:
        return pedido
    if nova not in TRANSICOES[pedido.status]:
        raise PedidoErro(
            f'Um pedido "{pedido.get_status_display()}" não pode ir para "{dict(Order.STATUS)[nova]}".'
        )
    pedido.status = nova
    if nova == Order.PAID:
        pedido.paid_at = timezone.now()
    if nova == Order.CANCELED and pedido.stock_reserved:
        _mover_estoque(pedido, +1)
        pedido.stock_reserved = False
    pedido.save()
    texto = pedido.get_status_display() + (f' — {motivo}' if motivo else '')
    OrderEvent.objects.create(order=pedido, text=texto[:200], user=user)
    if avisar:
        transaction.on_commit(lambda: emails.situacao_mudou(pedido))
    return pedido


def cancelar_vencidos():
    """Cancela pedidos não pagos no prazo e devolve as peças ao estoque.

    Roda quando alguém abre o carrinho ou o painel, então dispensa agendador.
    Fica de fora quem avisou que pagou: esses, uma pessoa confere.
    """
    vencidos = Order.objects.filter(
        status=Order.PENDING, expires_at__lt=timezone.now(), payment_informed_at__isnull=True
    ).values_list('pk', flat=True)[:50]
    for pk in list(vencidos):
        try:
            mudar_situacao(pk, Order.CANCELED, motivo='prazo de pagamento encerrado')
        except PedidoErro:
            # Foi pago entre a consulta e a trava.
            continue


@transaction.atomic
def aplicar_pagamento_mp(pagamento):
    """Reflete no pedido um pagamento já consultado na API do Mercado Pago."""
    referencia = str(pagamento.get('external_reference') or '')
    try:
        pedido = Order.objects.select_for_update().get(public_id=referencia, payment_method=Order.MP)
    except (Order.DoesNotExist, ValidationError):  # referência que não é UUID
        logger.warning('Pagamento sem pedido correspondente')
        return None
    situacao = pagamento.get('status')
    pagamento_id = str(pagamento.get('id', ''))[:40]

    if situacao == 'approved':
        if pedido.paid_at:
            if pedido.mp_payment_id != pagamento_id:
                _pedir_atencao(
                    pedido, f'Segundo pagamento recebido ({pagamento_id}). Verifique se há valor a devolver.'
                )
            return pedido
        if not mercadopago.valor_confere(pagamento, pedido):
            _pedir_atencao(pedido, 'Valor pago diferente do total do pedido. Confira no Mercado Pago.')
            return pedido
        pedido.mp_payment_id = pagamento_id
        if pedido.status == Order.CANCELED:
            pedido.status, pedido.paid_at = Order.PAID, timezone.now()
            pedido.stock_reserved = _tentar_reservar_de_novo(pedido)
            if not pedido.stock_reserved:
                pedido.attention = 'Pago depois de cancelado e sem estoque. Fale com o cliente.'
            pedido.save()
            OrderEvent.objects.create(order=pedido, text='Pago após o cancelamento')
            transaction.on_commit(lambda: emails.situacao_mudou(pedido))
            return pedido
        pedido.save(update_fields=['mp_payment_id'])
        return mudar_situacao(pedido.pk, Order.PAID, motivo='confirmado pelo Mercado Pago')

    if situacao in {'refunded', 'charged_back'} and pedido.mp_payment_id == pagamento_id:
        if Order.REFUNDED in TRANSICOES[pedido.status]:
            return mudar_situacao(pedido.pk, Order.REFUNDED, motivo='informado pelo Mercado Pago')
    return pedido


def _pedir_atencao(pedido, texto):
    if pedido.attention != texto:
        pedido.attention = texto
        pedido.save(update_fields=['attention'])
        OrderEvent.objects.create(order=pedido, text=texto[:200])
