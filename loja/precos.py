"""Cálculo de carrinho: preço, estoque, cupom e frete.

Única fonte de verdade do valor de um pedido. O navegador informa só quais peças
e quantas; qualquer preço que venha de lá é ignorado.
"""

from dataclasses import dataclass, field
from decimal import ROUND_HALF_UP, Decimal

from catalogo.models import Product

from .documentos import uf_do_cep
from .models import ZERO, Coupon, Order, PaymentConfig, ShippingOption

MAX_LINHAS = 40
MAX_QTD = 20
CENTAVO = Decimal('0.01')


def arredondar(valor):
    return valor.quantize(CENTAVO, rounding=ROUND_HALF_UP)


@dataclass
class Linha:
    product: Product
    variant: object
    quantity: int
    unit_price: Decimal | None
    problem: str = ''

    @property
    def total(self):
        return self.unit_price * self.quantity if self.unit_price is not None else ZERO


@dataclass
class Cotacao:
    lines: list = field(default_factory=list)
    removed: list = field(default_factory=list)
    subtotal: Decimal = ZERO
    discount: Decimal = ZERO
    coupon: Coupon | None = None
    coupon_error: str = ''
    shipping_options: list = field(default_factory=list)
    shipping: dict | None = None
    pix_discount: Decimal = ZERO
    total: Decimal = ZERO

    @property
    def problems(self):
        return [f'{linha.product.name}: {linha.problem}' for linha in self.lines if linha.problem]

    @property
    def can_checkout(self):
        return bool(self.lines) and not self.problems and not self.removed


def limpo(valor, limite):
    """Texto vindo do navegador. O Postgres recusa o caractere nulo."""
    return str(valor or '').replace('\x00', '')[:limite]


def normalizar_itens(bruto):
    """Limpa a lista vinda do navegador. Nada aqui é confiável."""
    itens = {}
    if not isinstance(bruto, list):
        return []
    for item in bruto[:MAX_LINHAS]:
        if not isinstance(item, dict):
            continue
        slug = limpo(item.get('slug'), 60)
        variante = limpo(item.get('variant'), 30)
        try:
            qtd = int(item.get('quantity') or 0)
        except (TypeError, ValueError, OverflowError):
            continue
        if slug and qtd > 0:
            # Linhas repetidas somam, senão cada uma passaria sozinha pelo
            # teste de estoque.
            chave = (slug, variante)
            itens[chave] = min(itens.get(chave, 0) + qtd, MAX_QTD)
    return [(slug, variante, qtd) for (slug, variante), qtd in itens.items()]


def _montar_linhas(cotacao, itens, produtos):
    por_slug = {p.slug: p for p in produtos}
    for slug, tamanho, qtd in itens:
        produto = por_slug.get(slug)
        if produto is None:
            cotacao.removed.append(slug)
            continue
        linha = Linha(produto, None, qtd, produto.current_price)
        variantes = {v.size: v for v in produto.variant_list}
        if variantes:
            linha.variant = variantes.get(tamanho)
        disponivel = linha.variant.stock if linha.variant else produto.stock_quantity
        if variantes and linha.variant is None:
            linha.problem = 'escolha um tamanho disponível.'
        elif produto.current_price is None:
            linha.problem = 'valor sob consulta. Fale conosco para comprar esta peça.'
        elif disponivel is not None and disponivel <= 0:
            linha.problem = 'esgotada no momento.'
        elif disponivel is not None and qtd > disponivel:
            linha.problem = f'só temos {disponivel} em estoque.'
        cotacao.lines.append(linha)


def validar_cupom(codigo, cotacao, email=''):
    """Devolve o cupom ou levanta ValueError com o motivo, já em português."""
    cupom = Coupon.objects.valid_now().filter(code=codigo.strip().upper()).first()
    if cupom is None:
        raise ValueError('Cupom inválido ou vencido.')
    usados = cupom.orders.exclude(status=Order.CANCELED)
    if cupom.max_uses is not None and usados.count() >= cupom.max_uses:
        raise ValueError('Este cupom já atingiu o limite de usos.')
    if cotacao.subtotal < cupom.min_subtotal:
        from .templatetags.loja import brl  # noqa: PLC0415

        raise ValueError(f'Este cupom vale para compras a partir de {brl(cupom.min_subtotal)}.')
    if email:
        limite = cupom.max_uses_per_customer
        if limite is not None and usados.filter(customer_email__iexact=email).count() >= limite:
            raise ValueError('Você já usou este cupom.')
        if (
            cupom.first_purchase_only
            and Order.objects.filter(customer_email__iexact=email).exclude(status=Order.CANCELED).exists()
        ):
            raise ValueError('Este cupom vale só para a primeira compra.')
    if cupom.kind != Coupon.SHIPPING and not _base_do_cupom(cupom, cotacao):
        raise ValueError('Este cupom não vale para peças em promoção.')
    return cupom


def _base_do_cupom(cupom, cotacao):
    return sum(
        (
            linha.total
            for linha in cotacao.lines
            if cupom.applies_to_sale_items or not linha.product.is_on_sale
        ),
        ZERO,
    )


def _aplicar_cupom(cotacao, codigo, email):
    try:
        cupom = validar_cupom(codigo, cotacao, email)
    except ValueError as erro:
        cotacao.coupon_error = str(erro)
        return
    cotacao.coupon = cupom
    base = _base_do_cupom(cupom, cotacao)
    if cupom.kind == Coupon.PERCENT:
        cotacao.discount = arredondar(base * cupom.value / 100)
    elif cupom.kind == Coupon.FIXED:
        cotacao.discount = min(cupom.value, base)


def _opcoes_de_entrega(cotacao, cep):
    uf = uf_do_cep(cep)
    for opcao in ShippingOption.objects.filter(is_active=True):
        if not opcao.is_pickup and (uf is None or (opcao.states and uf not in opcao.states)):
            continue
        preco = opcao.price
        base = cotacao.subtotal - cotacao.discount
        if opcao.free_above is not None and base >= opcao.free_above:
            preco = ZERO
        if cotacao.coupon and cotacao.coupon.kind == Coupon.SHIPPING:
            preco = ZERO
        cotacao.shipping_options.append({
            'id': opcao.pk,
            'name': opcao.name,
            'days': opcao.days,
            'price': preco,
            'is_pickup': opcao.is_pickup,
        })


def cotar(itens, *, cupom='', cep='', entrega=None, email='', pagamento='', produtos=None):
    cotacao = Cotacao()
    if produtos is None:
        slugs = [i[0] for i in itens]
        produtos = Product.objects.published().filter(slug__in=slugs).for_cards()
    _montar_linhas(cotacao, itens, produtos)
    cotacao.subtotal = sum((linha.total for linha in cotacao.lines), ZERO)
    if cupom and cotacao.lines:
        _aplicar_cupom(cotacao, cupom, email)
    if cotacao.lines:
        _opcoes_de_entrega(cotacao, cep)
    cotacao.shipping = next((o for o in cotacao.shipping_options if str(o['id']) == str(entrega)), None)

    parcial = cotacao.subtotal - cotacao.discount
    if pagamento == Order.PIX:
        percentual = PaymentConfig.load().pix_discount_percent
        cotacao.pix_discount = arredondar(parcial * percentual / 100)
    frete = cotacao.shipping['price'] if cotacao.shipping else ZERO
    cotacao.total = max(parcial - cotacao.pix_discount, ZERO) + frete
    return cotacao
