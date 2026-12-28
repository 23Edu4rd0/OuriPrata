from decimal import Decimal, InvalidOperation
from urllib.parse import quote

from django.contrib.auth.decorators import login_required
from django.core.paginator import Paginator
from django.db.models import Avg, Count, Max, Q
from django.http import Http404, HttpResponse, JsonResponse
from django.shortcuts import get_object_or_404, render
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.http import require_GET, require_POST

from accounts.models import BrowsingHistory
from loja.limites import ip_do_cliente, permitido
from loja.models import Benefit, Coupon, Faq, HomeSection, Page, SiteConfig, Testimonial
from loja.templatetags.loja import brl, nome_publico
from loja.vendas import vendas_abertas

from .busca import buscar
from .models import Category, Collection, Material, Occasion, Product, Review

POR_PAGINA = 24
MINIMO_BUSCA = 2
TONS_DE_PELE = [
    ('#f6dcc8', 'Muito claro'),
    ('#e8bd9c', 'Claro'),
    ('#cf9a72', 'Médio'),
    ('#a86f47', 'Moreno'),
    ('#7a4a2d', 'Escuro'),
    ('#4f2f20', 'Muito escuro'),
]


def _precos_visiveis():
    site = SiteConfig.load()
    return site.show_prices or vendas_abertas(site)


def _decimal(valor):
    try:
        numero = Decimal((valor or '').strip().replace(',', '.'))
    except InvalidOperation:
        return None
    # "NaN" e "Infinity" são Decimals válidos e quebrariam a consulta.
    return numero if numero.is_finite() and 0 <= numero < 10**8 else None  # noqa: PLR2004


def _id(valor):
    """Identificador vindo da URL, ou vazio se não couber no banco."""
    return valor if valor.isdecimal() and len(valor) < 10 else ''  # noqa: PLR2004


def _listar(request, produtos, contexto, relevancia=None):
    """Filtros, ordenação e paginação de qualquer lista de peças.

    `relevancia` é a lista já ordenada pela busca; sem outra ordem escolhida,
    ela é preservada.
    """
    precos = _precos_visiveis()
    get = request.GET
    materiais = [m for m in get.getlist('material') if _id(m)]
    ocasiao = _id(get.get('ocasiao', ''))
    genero = get.get('genero', '')
    ordem = get.get('ordenar', '')
    minimo = _decimal(get.get('preco_min')) if precos else None
    maximo = _decimal(get.get('preco_max')) if precos else None
    promocao = get.get('promocao') == '1' and precos
    disponivel = get.get('disponivel') == '1'

    produtos = produtos.with_effective_price()
    if minimo is not None:
        produtos = produtos.filter(effective_price__gte=minimo)
    if maximo is not None:
        produtos = produtos.filter(effective_price__lte=maximo)
    if materiais:
        produtos = produtos.filter(material_id__in=materiais)
    if ocasiao:
        produtos = produtos.filter(occasion_id=ocasiao)
    if genero in dict(Product.GENDER_CHOICES):
        # Quem procura "feminino" também quer ver as unissex.
        produtos = produtos.filter(gender__in={genero, 'unissex'})
    if promocao:
        produtos = produtos.on_sale()
    if disponivel:
        produtos = produtos.exclude(variants__isnull=True, stock_quantity=0).exclude(
            pk__in=Product.objects.filter(variants__isnull=False).exclude(variants__stock__gt=0).values('pk')
        )

    ordens = {'recentes': ['-created_at']}
    if precos:
        ordens |= {'preco_asc': ['effective_price', 'name'], 'preco_desc': ['-effective_price', 'name']}
    if ordem in ordens:
        # Peças sem preço ficam no fim nos dois sentidos.
        produtos = produtos.order_by(*ordens[ordem])
        if ordem.startswith('preco'):
            produtos = list(produtos.filter(price__isnull=False).for_cards()) + list(
                produtos.filter(price__isnull=True).for_cards()
            )
        else:
            produtos = produtos.for_cards()
    elif relevancia is not None:
        permitidos = set(produtos.values_list('pk', flat=True))
        produtos = [p for p in relevancia if p.pk in permitidos]
    else:
        produtos = produtos.for_cards()

    pagina = Paginator(produtos, POR_PAGINA).get_page(get.get('pagina'))
    ativos = sum(
        map(bool, [materiais, ocasiao, genero, minimo is not None, maximo is not None, promocao, disponivel])
    )
    return render(
        request,
        'landing_page/produtos/listagem.html',
        {
            'products': pagina,
            'total_products': pagina.paginator.count,
            'all_categories': Category.objects.all(),
            'materials': Material.objects.filter(products__is_active=True).distinct(),
            'occasions': Occasion.objects.filter(products__is_active=True).distinct(),
            'gender_choices': Product.GENDER_CHOICES,
            'filtros': {
                'materiais': materiais,
                'ocasiao': ocasiao,
                'genero': genero,
                'ordenar': ordem,
                'preco_min': get.get('preco_min', '') if minimo is not None else '',
                'preco_max': get.get('preco_max', '') if maximo is not None else '',
                'promocao': promocao,
                'disponivel': disponivel,
                'ativos': ativos,
            },
            **contexto,
        },
    )


def home(request):
    publicados = Product.objects.published()
    secoes = list(HomeSection.objects.filter(is_active=True))
    chaves = {s.key for s in secoes}
    contexto = {'secoes': secoes}
    # Cada consulta só roda se a seção estiver ligada no painel.
    if 'vantagens' in chaves:
        contexto['vantagens'] = Benefit.objects.filter(place='home', is_active=True)
    if 'categorias' in chaves:
        contexto['categories'] = Category.objects.annotate(
            total=Count('products', filter=Q(products__is_active=True))
        )
    if 'lancamentos' in chaves:
        contexto['new_arrivals'] = publicados.for_cards().order_by('-created_at')[:12]
    if 'destaques' in chaves:
        contexto['featured_products'] = publicados.filter(featured=True).for_cards()[:12]
    if 'promocoes' in chaves and _precos_visiveis():
        contexto['promo_products'] = publicados.on_sale().for_cards().order_by('-created_at')[:12]
        if vendas_abertas():
            contexto['cupons'] = Coupon.objects.valid_now().filter(is_public=True)[:3]
    if 'colecoes' in chaves:
        contexto['featured_collections'] = Collection.objects.filter(featured=True).annotate(
            total=Count('products', filter=Q(products__is_active=True))
        )[:3]
    if 'estacao' in chaves:
        estacao = Collection.objects.filter(is_season=True).first()
        contexto['season_collection'] = estacao
        contexto['season_products'] = estacao.products.published().for_cards()[:12] if estacao else []
    if 'depoimentos' in chaves:
        contexto['depoimentos'] = Testimonial.objects.filter(is_active=True)[:6]
    if 'perguntas' in chaves:
        contexto['perguntas'] = Faq.objects.filter(is_active=True)[:6]
    if 'provador' in chaves:
        contexto['peca_provador'] = publicados.exclude(try_on_type='').exclude(image='').for_cards().first()
    return render(request, 'landing_page/home.html', contexto)


def page(request, slug):
    pagina = get_object_or_404(Page, slug=slug)
    modelo = 'about' if slug == 'sobre' else 'page'
    return render(request, f'landing_page/paginas/{modelo}.html', {'pagina': pagina})


def faq(request):
    return render(request, 'landing_page/paginas/faq.html', {'perguntas': Faq.objects.filter(is_active=True)})


def _peca_visivel(request, slug):
    """Peça publicada — ou rascunho, para quem cuida da loja ver antes."""
    base = Product.objects.for_cards().select_related('occasion')
    if not request.user.is_staff:
        base = base.published()
    return get_object_or_404(base, slug=slug)


def _registrar_visita(user, produto):
    """Uma linha por peça: rever a mesma página só atualiza a data."""
    recentes = BrowsingHistory.objects.filter(user=user, product=produto)
    if not recentes.update(viewed_at=timezone.now()):
        BrowsingHistory.objects.create(user=user, product=produto)


def _dados_estruturados(request, product, stats):
    """Ficha da peça para o Google (schema.org), com preço e nota."""
    url = request.build_absolute_uri(product.get_absolute_url())
    dados = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        'name': product.name,
        'url': url,
        'description': product.description or product.name,
        'brand': {'@type': 'Brand', 'name': SiteConfig.load().brand_name},
    }
    if product.image:
        dados['image'] = request.build_absolute_uri(product.image.url)
    if product.sku:
        dados['sku'] = product.sku
    if product.current_price and _precos_visiveis():
        estoque = 'OutOfStock' if product.is_out_of_stock else 'InStock'
        dados['offers'] = {
            '@type': 'Offer',
            'priceCurrency': 'BRL',
            'price': f'{product.current_price:.2f}',
            'availability': f'https://schema.org/{estoque}',
            'url': url,
        }
    if stats['total']:
        dados['aggregateRating'] = {
            '@type': 'AggregateRating',
            'ratingValue': round(stats['avg'], 1),
            'reviewCount': stats['total'],
        }
    return dados


def _link_whatsapp(site, product, url):
    if not site.whatsapp_url:
        return ''
    abertura = (
        'Quero saber quando esta peça volta' if product.is_out_of_stock else 'Tenho interesse nesta peça'
    )
    return f'{site.whatsapp_url}?text={quote(f"Olá! {abertura}: {product.name}\n{url}")}'


def product_detail(request, slug):
    product = _peca_visivel(request, slug)
    publicados = Product.objects.published().exclude(pk=product.pk)
    related = (
        list(publicados.filter(category=product.category).for_cards()[:4]) if product.category_id else []
    )

    reviews = product.reviews.filter(is_visible=True).select_related('user')
    stats = reviews.aggregate(avg=Avg('rating'), total=Count('id'))

    recently_viewed, user_review = [], None
    if request.user.is_authenticated:
        _registrar_visita(request.user, product)
        ids = list(
            BrowsingHistory.objects
            .filter(user=request.user)
            .exclude(product=product)
            .values('product_id')
            .annotate(ultima=Max('viewed_at'))
            .order_by('-ultima')
            .values_list('product_id', flat=True)[:4]
        )
        por_id = {p.id: p for p in publicados.filter(id__in=ids).for_cards()}
        recently_viewed = [por_id[i] for i in ids if i in por_id]
        user_review = product.reviews.filter(user=request.user).first()

    site = SiteConfig.load()
    url = request.build_absolute_uri(product.get_absolute_url())
    whatsapp = _link_whatsapp(site, product, url)
    return render(
        request,
        'landing_page/produtos/product_detail.html',
        {
            'whatsapp_peca': whatsapp,
            # Sem venda online a conversa é o objetivo: o WhatsApp vira o botão principal.
            'vitrine': bool(whatsapp) and not vendas_abertas(site),
            'provar': product.try_on_available and site.try_on_active,
            'product': product,
            'variants': product.variant_list,
            'related_products': related,
            'recently_viewed': recently_viewed,
            'reviews': reviews[:50],
            'avg_rating': stats['avg'] or 0,
            'avg_rating_int': round(stats['avg'] or 0),
            'review_count': stats['total'],
            'user_review': user_review,
            'rating_range': range(1, 6),
            'dados_ld': _dados_estruturados(request, product, stats),
            'garantias': Benefit.objects.filter(place='peca', is_active=True)[:3],
            'url_absoluta': url,
            'imagem_absoluta': (request.build_absolute_uri(product.image.url) if product.image else ''),
        },
    )


@login_required
@require_POST
def submit_review(request, slug):
    product = get_object_or_404(Product.objects.published(), slug=slug)
    if not permitido('avaliar', request.user.pk, 20, 3600):
        return JsonResponse({'error': 'Muitas avaliações em pouco tempo.'}, status=429)
    try:
        rating = int(request.POST.get('rating', 0))
    except ValueError:
        rating = 0
    if not 1 <= rating <= 5:  # noqa: PLR2004
        return JsonResponse({'error': 'Escolha uma nota de 1 a 5.'}, status=400)

    comment = request.POST.get('comment', '').strip()[:1000]
    review, created = Review.objects.update_or_create(
        product=product, user=request.user, defaults={'rating': rating, 'comment': comment}
    )
    stats = product.reviews.filter(is_visible=True).aggregate(avg=Avg('rating'), total=Count('id'))
    return JsonResponse({
        'ok': True,
        'created': created,
        'rating': review.rating,
        'comment': review.comment,
        'username': nome_publico(request.user),
        'date': timezone.localtime(review.created_at).strftime('%d/%m/%Y'),
        'avg_rating': round(stats['avg'] or 0, 1),
        'review_count': stats['total'],
    })


def wishlist(request):
    return render(request, 'landing_page/produtos/wishlist.html')


@require_GET
def product_cards(request):
    """Cards atuais para uma lista de slugs (favoritos guardados no aparelho)."""
    slugs = request.GET.get('slugs', '').split(',')[:60]
    por_slug = {p.slug: p for p in Product.objects.published().filter(slug__in=slugs).for_cards()}
    return render(
        request,
        'landing_page/produtos/_cards.html',
        {'products': [por_slug[s] for s in slugs if s in por_slug]},
    )


def all_products(request):
    return _listar(
        request,
        Product.objects.published(),
        {
            'page_title': 'Coleção completa',
            'page_subtitle': 'Todas as peças disponíveis, em ouro e prata.',
        },
    )


def products_by_category(request, category_slug):
    category = get_object_or_404(Category, slug=category_slug)
    return _listar(
        request,
        Product.objects.published().filter(category=category),
        {'current_category': category, 'page_title': category.name},
    )


def promotions(request):
    if not _precos_visiveis():
        raise Http404
    return _listar(
        request,
        Product.objects.published().on_sale(),
        {
            'page_title': 'Promoções',
            'cupons': (Coupon.objects.valid_now().filter(is_public=True) if vendas_abertas() else []),
            'is_promotions': True,
            'texto_vazio': 'Nenhuma peça em promoção no momento.',
        },
    )


def search_products(request):
    query = request.GET.get('q', '').strip()[:120]
    base = Product.objects.published()
    categoria = request.GET.get('categoria', '').strip()
    if categoria:
        base = base.filter(category__slug=categoria)
    if not query:
        return _listar(request, base, {'is_search': True, 'page_title': 'Buscar', 'search_query': ''})
    achados, consulta = buscar(query, base)
    if not _precos_visiveis() and (consulta.preco_min or consulta.preco_max):
        # Filtrar por preço revelaria valores que a loja escolheu não mostrar.
        achados, consulta = buscar(' '.join(consulta.termos), base)
    return _listar(
        request,
        base.filter(pk__in=[p.pk for p in achados]),
        {
            'is_search': True,
            'page_title': f'Resultados para “{query}”',
            'search_query': query,
            'consulta': consulta,
            'categoria_busca': categoria,
            'sugestoes': [] if achados else base.filter(featured=True).for_cards()[:4],
        },
        relevancia=achados,
    )


@require_GET
def search_suggestions(request):
    query = request.GET.get('q', '').strip()[:120]
    if len(query) < MINIMO_BUSCA:
        return JsonResponse({'suggestions': [], 'categories': [], 'query': query})
    if not permitido('sugestoes', ip_do_cliente(request), 240, 60):
        return JsonResponse({'suggestions': [], 'categories': [], 'query': query}, status=429)
    precos = _precos_visiveis()
    achados, consulta = buscar(query)
    if not precos and (consulta.preco_min or consulta.preco_max):
        achados, consulta = buscar(' '.join(consulta.termos))
    termos = set(consulta.corrigido.split() or consulta.termos)
    categorias = [
        {'name': c.name, 'url': c.get_absolute_url()}
        for c in Category.objects.all()
        if any(c.slug.startswith(t) or t.startswith(c.slug.rstrip('s')) for t in termos)
    ]
    return JsonResponse({
        'query': query,
        'corrected': consulta.corrigido,
        'categories': categorias[:3],
        'total': len(achados),
        'suggestions': [
            {
                'name': p.name,
                'url': p.get_absolute_url(),
                'image': p.image.url if p.image else None,
                'price': (brl(p.current_price) or 'Consulte') if precos else '',
            }
            for p in achados[:6]
        ],
    })


def collection_list(request):
    return render(
        request,
        'landing_page/colecoes/collection_list.html',
        {
            'collections': Collection.objects.annotate(
                total=Count('products', filter=Q(products__is_active=True))
            )
        },
    )


def collection_detail(request, slug):
    collection = get_object_or_404(Collection, slug=slug)
    return _listar(
        request,
        collection.products.published(),
        {
            'collection': collection,
            'page_title': collection.name,
            'page_subtitle': collection.description,
            'texto_vazio': 'Nenhuma peça nesta coleção por enquanto.',
        },
    )


def try_on(request):
    """Provador virtual. A foto do cliente não passa por aqui."""
    if not SiteConfig.load().try_on_active:
        raise Http404
    pecas = [
        p for p in Product.objects.published().exclude(try_on_type='').for_cards()[:60] if p.try_on_available
    ]
    return render(
        request,
        'landing_page/provador/provador.html',
        {'tons': TONS_DE_PELE, 'pecas': pecas, 'selecionada': request.GET.get('peca', '')},
    )


@require_GET
def robots(request):
    linhas = [
        'User-agent: *',
        'Disallow: /painel/',
        'Disallow: /admin/',
        'Disallow: /conta/',
        'Disallow: /pedido/',
        'Disallow: /finalizar/',
        'Disallow: /carrinho/',
        f'Sitemap: {request.build_absolute_uri(reverse("sitemap"))}',
    ]
    return HttpResponse('\n'.join(linhas), content_type='text/plain')
