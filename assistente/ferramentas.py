"""O que o assistente pode consultar.

Só dados que já são públicos no site. Pedidos e clientes ficam de fora de
propósito: por mais que alguém tente convencer o modelo, não há como chegar neles.
"""

from catalogo.busca import buscar
from catalogo.models import Category, Material, Product
from loja.models import Coupon, Faq, PaymentConfig, ShippingOption, SiteConfig
from loja.templatetags.loja import brl
from loja.vendas import vendas_abertas

DEFINICOES = [
    {
        'name': 'buscar_pecas',
        'description': (
            'Busca peças publicadas no catálogo da loja. Use sempre que a pessoa procurar, '
            'comparar ou pedir sugestão de joia, inclusive presentes. Aceita texto livre com '
            'tipo, material, ocasião e faixa de preço, por exemplo "brinco prata até 200". '
            'Sem resultado, tente termos mais amplos.'
        ),
        'input_schema': {
            'type': 'object',
            'properties': {'consulta': {'type': 'string', 'description': 'Texto da busca'}},
            'required': ['consulta'],
            'additionalProperties': False,
        },
        'strict': True,
    },
    {
        'name': 'ver_promocoes_e_cupons',
        'description': 'Lista as peças em promoção e os cupons que estão valendo agora.',
        'input_schema': {'type': 'object', 'properties': {}, 'required': [], 'additionalProperties': False},
        'strict': True,
    },
    {
        'name': 'ver_informacoes_da_loja',
        'description': (
            'Contato, horário, endereço, formas de pagamento e entrega, categorias, '
            'materiais e perguntas frequentes.'
        ),
        'input_schema': {'type': 'object', 'properties': {}, 'required': [], 'additionalProperties': False},
        'strict': True,
    },
]


def _precos_visiveis():
    site = SiteConfig.load()
    return site.show_prices or vendas_abertas(site)


def _peca(p, precos):
    dados = {
        'codigo': p.slug,
        'nome': p.name,
        'material': p.material.name,
        'categoria': p.category.name if p.category else '',
        'descricao': (p.description or '')[:240],
        'esgotada': p.is_out_of_stock,
    }
    if precos:
        dados['preco'] = brl(p.current_price) or 'sob consulta'
        if p.is_on_sale:
            dados['preco_antes'] = brl(p.price)
    return dados


def buscar_pecas(consulta, limite=6):
    achados, interpretada = buscar(consulta)
    precos = _precos_visiveis()
    if not precos and (interpretada.preco_min or interpretada.preco_max):
        achados, _ = buscar(' '.join(interpretada.termos))
    return achados[:limite]


def promocoes():
    if not _precos_visiveis():
        return [], []
    cupons = list(Coupon.objects.valid_now().filter(is_public=True)[:5]) if vendas_abertas() else []
    return list(Product.objects.published().on_sale().for_cards()[:6]), cupons


def informacoes():
    site = SiteConfig.load()
    abertas = vendas_abertas(site)
    pagamento = PaymentConfig.load()
    return {
        'loja': site.brand_name,
        'whatsapp': site.whatsapp_display,
        'endereco': f'{site.address} {site.city}'.strip(),
        'horario': site.opening_hours,
        'venda_online': abertas,
        'como_comprar': (
            'Pelo carrinho do site.' if abertas else 'Pelo WhatsApp: a pessoa monta a lista no site e envia.'
        ),
        'pagamento': [
            n
            for ok, n in (
                (abertas and pagamento.pix_ready, 'Pix'),
                (abertas and pagamento.mp_ready, 'Cartão ou boleto'),
            )
            if ok
        ],
        'entrega': [
            {
                'nome': o.name,
                'prazo': o.days,
                'preco': brl(o.price),
                'gratis_a_partir_de': brl(o.free_above) if o.free_above else None,
                'estados': o.states or 'todo o Brasil',
            }
            for o in ShippingOption.objects.filter(is_active=True)
        ]
        if abertas
        else [],
        'categorias': list(Category.objects.values_list('name', flat=True)),
        'materiais': list(Material.objects.values_list('name', flat=True)),
        'perguntas_frequentes': [
            {'pergunta': f.question, 'resposta': f.answer} for f in Faq.objects.filter(is_active=True)[:30]
        ],
    }


def executar(nome, entrada):
    """Roda uma ferramenta e devolve (dados para o modelo, peças citadas)."""
    precos = _precos_visiveis()
    if nome == 'buscar_pecas':
        pecas = buscar_pecas(str(entrada.get('consulta', ''))[:120])
        return {'pecas': [_peca(p, precos) for p in pecas]}, pecas
    if nome == 'ver_promocoes_e_cupons':
        pecas, cupons = promocoes()
        return {
            'pecas': [_peca(p, precos) for p in pecas],
            'cupons': [
                {
                    'codigo': c.code,
                    'desconto': c.label,
                    'descricao': c.description,
                    'compra_minima': brl(c.min_subtotal) if c.min_subtotal else None,
                }
                for c in cupons
            ],
        }, pecas
    if nome == 'ver_informacoes_da_loja':
        return informacoes(), []
    raise KeyError(nome)
