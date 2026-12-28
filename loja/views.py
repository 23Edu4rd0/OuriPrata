import json
import logging
import uuid
from urllib.parse import quote

from django.conf import settings
from django.contrib import messages
from django.http import HttpResponse, JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

from . import mercadopago, metricas, pix
from .auditoria import emails_dos_donos
from .documentos import ESTADOS
from .emails import enviar
from .forms import CheckoutForm, ConsultaForm, ContatoForm
from .limites import ip_do_cliente, permitido
from .models import Coupon, Order, OrderEvent, PaymentConfig, ShippingOption, SiteConfig
from .pedidos import PedidoErro, aplicar_pagamento_mp, cancelar_vencidos, criar_pedido
from .precos import cotar, limpo, normalizar_itens
from .vendas import vendas_abertas

logger = logging.getLogger(__name__)
MAX_CORPO = 20_000
ETAPAS = [
    ('Você conta a ideia', 'Metal, ocasião, referências e quanto pretende investir.'),
    ('Enviamos a proposta', 'Desenho, prazo e valor, sem compromisso.'),
    ('Produzimos a peça', 'Você acompanha cada etapa até receber.'),
]


def url_absoluta(request, caminho):
    return f'{settings.SITE_URL}{caminho}' if settings.SITE_URL else request.build_absolute_uri(caminho)


# --- Carrinho ---------------------------------------------------------------


def cart_page(request):
    cancelar_vencidos()
    abertas = vendas_abertas()
    return render(
        request,
        'landing_page/carrinho/cart.html',
        {'cupons': Coupon.objects.valid_now().filter(is_public=True) if abertas else []},
    )


@require_POST
def quote_cart(request):
    """Preços de verdade para o carrinho guardado no navegador."""
    if len(request.body) > MAX_CORPO:
        return JsonResponse({'error': 'Carrinho grande demais.'}, status=413)
    try:
        dados = json.loads(request.body)
    except (ValueError, RecursionError):
        dados = None
    if not isinstance(dados, dict):
        return JsonResponse({'error': 'Pedido inválido.'}, status=400)
    ip = ip_do_cliente(request)
    if not permitido('cotar', ip, 120, 60):
        return JsonResponse({'error': 'Muitas tentativas. Aguarde um minuto.'}, status=429)

    site = SiteConfig.load()
    abertas = vendas_abertas(site)
    precos = site.show_prices or abertas
    cupom = limpo(dados.get('coupon'), 30) if abertas else ''
    if cupom and not permitido('cupom', ip, 30, 600):
        # Sem isto daria para descobrir cupons por tentativa e erro.
        return JsonResponse({'error': 'Muitas tentativas de cupom. Aguarde alguns minutos.'}, status=429)
    c = cotar(
        normalizar_itens(dados.get('items')),
        cupom=cupom,
        cep=limpo(dados.get('cep'), 10),
        entrega=dados.get('shipping'),
        email=limpo(dados.get('email'), 254),
        pagamento=str(dados.get('payment') or ''),
    )

    def valor(v):
        return None if v is None or not precos else f'{v:.2f}'

    return JsonResponse({
        'lines': [
            {
                'slug': li.product.slug,
                'variant': li.variant.size if li.variant else '',
                'name': li.product.name,
                'url': li.product.get_absolute_url(),
                'image': li.product.image.url if li.product.image else '',
                'quantity': li.quantity,
                'unit_price': valor(li.unit_price),
                'total': valor(li.total) if li.unit_price is not None else None,
                # No portfólio o pedido é uma conversa: não há problema a apontar.
                'problem': li.problem if abertas else '',
            }
            for li in c.lines
        ],
        'removed': c.removed,
        'subtotal': valor(c.subtotal),
        'discount': valor(c.discount),
        'pix_discount': valor(c.pix_discount),
        'total': valor(c.total),
        'coupon': {'code': c.coupon.code, 'label': c.coupon.label} if c.coupon else None,
        'coupon_error': c.coupon_error,
        'shipping_options': [{**o, 'price': f'{o["price"]:.2f}'} for o in c.shipping_options]
        if abertas
        else [],
        'shipping': c.shipping['id'] if c.shipping else None,
        'can_checkout': abertas and c.can_checkout,
    })


# --- Finalização ------------------------------------------------------------


def _metodos(pagamento):
    metodos = []
    if pagamento.pix_ready:
        metodos.append((Order.PIX, 'Pix', pagamento.pix_discount_percent))
    if pagamento.mp_ready:
        metodos.append((Order.MP, 'Cartão ou boleto', 0))
    return metodos


def checkout(request):
    if not vendas_abertas():
        return redirect('cart')
    pagamento = PaymentConfig.load()
    metodos = _metodos(pagamento)
    inicial = {}
    if request.user.is_authenticated:
        ultimo = request.user.orders.first()
        inicial = {'customer_name': request.user.get_full_name(), 'customer_email': request.user.email}
        if ultimo:
            inicial |= {c: getattr(ultimo, c) for c in CheckoutForm.Meta.fields if c != 'customer_note'}

    erro = ''
    if request.method == 'POST':
        entrega = request.POST.get('shipping', '')
        retirada = (
            entrega.isdecimal()
            and len(entrega) < 10
            and ShippingOption.objects.filter(pk=entrega, is_active=True, is_pickup=True).exists()
        )
        form = CheckoutForm(request.POST, retirada=retirada)
        metodo = request.POST.get('payment', '')
        itens = _itens_do_formulario(request)
        chave = _uuid(request.POST.get('chave'))
        if metodo not in {m[0] for m in metodos}:
            erro = 'Escolha uma forma de pagamento.'
        elif not entrega:
            erro = 'Escolha uma forma de entrega.'
        elif chave is None:
            erro = 'O formulário expirou. Confira os dados e envie de novo.'
        elif form.is_valid():
            if not permitido('pedido', ip_do_cliente(request), 15, 3600):
                erro = 'Muitos pedidos em pouco tempo. Fale conosco pelo WhatsApp.'
            else:
                dados = {c: form.cleaned_data[c] for c in CheckoutForm.Meta.fields}
                if retirada:
                    # Não guardamos endereço de quem vai buscar.
                    dados |= dict.fromkeys(
                        ('cep', 'street', 'number', 'complement', 'district', 'city', 'state'), ''
                    )
                try:
                    pedido = criar_pedido(
                        itens=itens,
                        dados=dados,
                        cupom=limpo(request.POST.get('coupon'), 30),
                        entrega=entrega,
                        pagamento=metodo,
                        chave=chave,
                        user=request.user if request.user.is_authenticated else None,
                    )
                except PedidoErro as e:
                    erro = str(e)
                else:
                    request.session['limpar_carrinho'] = str(pedido.public_id)
                    if metodo == Order.MP:
                        _gerar_cobranca(request, pedido, pagamento)
                    return redirect(pedido)
        else:
            erro = 'Confira os campos destacados.'
    else:
        form = CheckoutForm(initial=inicial)
    return render(
        request,
        'landing_page/carrinho/checkout.html',
        {
            'form': form,
            'metodos': metodos,
            'erro': erro,
            'estados': ESTADOS,
            # Mantida entre tentativas para o reenvio não duplicar o pedido.
            'chave': _uuid(request.POST.get('chave')) or uuid.uuid4(),
            'escolhido': request.POST.get('payment') or (metodos[0][0] if metodos else ''),
            'entrega': request.POST.get('shipping', ''),
        },
        status=422 if erro else 200,
    )


def _uuid(valor):
    try:
        return uuid.UUID(valor or '')
    except ValueError:
        return None


def _itens_do_formulario(request):
    bruto = request.POST.get('items', '')
    if len(bruto) > MAX_CORPO:
        return []
    try:
        return normalizar_itens(json.loads(bruto))
    except (ValueError, RecursionError):
        return []


def _gerar_cobranca(request, pedido, cfg):
    try:
        pedido.mp_init_point = mercadopago.criar_preferencia(
            pedido,
            cfg.mp_access_token,
            url_absoluta(request, pedido.get_absolute_url()),
            url_absoluta(request, reverse('mp_webhook')),
            SiteConfig.load().brand_name,
        )
        pedido.save(update_fields=['mp_init_point'])
    except mercadopago.MercadoPagoErro:
        messages.error(
            request,
            'Não conseguimos abrir o pagamento agora. Seu pedido está guardado: tente de novo em instantes.',
        )


# --- Pedido -----------------------------------------------------------------


def order_detail(request, public_id):
    """Página do pedido. O endereço (UUID aleatório) é a chave de acesso, por
    isso dados pessoais aparecem parcialmente cobertos."""
    pedido = get_object_or_404(Order.objects.prefetch_related('items__product'), public_id=public_id)
    cfg = PaymentConfig.load()
    if (
        pedido.is_payable
        and pedido.payment_method == Order.MP
        and request.GET.get('payment_id')
        and cfg.mp_ready
        and permitido('conferir', pedido.pk, 10, 600)
    ):
        # Voltando do Mercado Pago: confere na API em vez de esperar o aviso.
        _conferir_mp(pedido, cfg)
        pedido.refresh_from_db()
    contexto = {'pedido': pedido, 'pagamento': cfg}
    if pedido.is_payable and pedido.payment_method == Order.PIX and cfg.pix_ready:
        codigo = pix.copia_e_cola(cfg.pix_key, cfg.pix_holder, cfg.pix_city, pedido.total, pedido.code)
        contexto |= {'pix_codigo': codigo, 'pix_qr': pix.qr_svg(codigo)}
    if request.session.get('limpar_carrinho') == str(pedido.public_id):
        del request.session['limpar_carrinho']
        contexto['limpar_carrinho'] = True
    site = SiteConfig.load()
    if site.whatsapp_url:
        texto = quote(f'Olá! Sobre o meu pedido {pedido.code}: ')
        contexto['whatsapp_pedido'] = f'{site.whatsapp_url}?text={texto}'
    return render(request, 'landing_page/pedido/order_detail.html', contexto)


def _conferir_mp(pedido, cfg):
    try:
        for pagamento in mercadopago.pagamentos_do_pedido(pedido, cfg.mp_access_token):
            aplicar_pagamento_mp(pagamento)
    except mercadopago.MercadoPagoErro:
        logger.info('Conferência do pedido %s adiada', pedido.pk)


@require_POST
def order_inform_payment(request, public_id):
    pedido = get_object_or_404(Order, public_id=public_id, payment_method=Order.PIX)
    if pedido.is_payable and not pedido.payment_informed_at:
        pedido.payment_informed_at = timezone.now()
        pedido.save(update_fields=['payment_informed_at'])
        OrderEvent.objects.create(order=pedido, text='Cliente informou que pagou o Pix')
        site = SiteConfig.load()
        enviar(
            f'Conferir Pix do pedido {pedido.code}',
            f'{pedido.customer_name} informou que pagou o pedido {pedido.code}. '
            'Confira o extrato e confirme no painel.',
            [site.email] if site.email else emails_dos_donos(),
        )
    messages.success(request, 'Obrigado! Vamos conferir e avisar assim que o pagamento for confirmado.')
    return redirect(pedido)


@require_POST
def order_pay(request, public_id):
    """Abre (ou reabre) o pagamento no Mercado Pago."""
    pedido = get_object_or_404(Order, public_id=public_id, payment_method=Order.MP)
    cfg = PaymentConfig.load()
    if not pedido.is_payable or not cfg.mp_ready:
        return redirect(pedido)
    if not pedido.mp_init_point and permitido('cobranca', pedido.pk, 5, 600):
        _gerar_cobranca(request, pedido, cfg)
    return redirect(pedido.mp_init_point or pedido.get_absolute_url())


@csrf_exempt
@require_POST
def mp_webhook(request):
    """Aviso do Mercado Pago. O corpo só diz QUAL pagamento mudou; o estado é
    lido na API deles, com a nossa credencial."""
    cfg = PaymentConfig.load()
    if not cfg.mp_access_token or not cfg.mp_webhook_secret:
        return HttpResponse(status=404)
    data_id = request.GET.get('data.id', '')
    if not mercadopago.assinatura_valida(
        cfg.mp_webhook_secret,
        request.headers.get('x-signature', ''),
        request.headers.get('x-request-id', ''),
        data_id,
    ):
        logger.warning('Webhook com assinatura inválida')
        return HttpResponse(status=401)
    if request.GET.get('type') != 'payment':
        return HttpResponse(status=200)
    try:
        aplicar_pagamento_mp(mercadopago.buscar_pagamento(data_id, cfg.mp_access_token))
    except mercadopago.MercadoPagoErro:
        # Erro nosso ou deles: 5xx faz o Mercado Pago tentar de novo.
        return HttpResponse(status=503)
    return HttpResponse(status=200)


# --- Contagem ----------------------------------------------------------------


@require_POST
def measure(request):
    """Soma uma visita ou um clique no WhatsApp (veja loja/metricas.py)."""
    vazio = HttpResponse(status=204)
    if request.user.is_staff:  # quem cuida da loja não é visita
        return vazio
    if len(request.body) > MAX_CORPO or not permitido('medir', ip_do_cliente(request), 60, 60):
        return HttpResponse(status=429)
    try:
        dados = json.loads(request.body)
        tipo, origem, pecas = dados['tipo'], dados['origem'], dados.get('pecas', [])
        valido = tipo in metricas.TIPOS and origem in metricas.ORIGENS and isinstance(pecas, list)
    except (ValueError, RecursionError, KeyError, TypeError, AttributeError):
        valido = False
    if not valido:
        return HttpResponse(status=400)
    metricas.registrar(tipo, origem, [limpo(p, 60) for p in pecas[: metricas.MAX_PECAS]])
    return vazio


# --- Contato ----------------------------------------------------------------


def _formulario(request, form_class, template, destino):
    form = form_class(request.POST or None)
    if request.method == 'POST':
        if form.parece_robo:
            return redirect(f'{reverse(destino)}?enviado=1')
        if not permitido('contato', ip_do_cliente(request), 6, 3600):
            form.add_error(None, 'Muitas mensagens em pouco tempo. Chame no WhatsApp.')
        elif form.is_valid():
            msg = form.save()
            site = SiteConfig.load()
            enviar(
                f'{msg.get_kind_display()}: {msg.name}',
                f'{msg.name}\n{msg.phone} {msg.email}\n\n{msg.text}',
                [site.email] if site.email else emails_dos_donos(),
                msg.email or None,
            )
            request.session['mensagem_enviada'] = (f'Olá! Sou {msg.name} e escrevi pelo site.\n\n{msg.text}')[
                :1500
            ]
            return redirect(f'{reverse(destino)}?enviado=1')
    contexto = {'form': form, 'enviado': request.GET.get('enviado') == '1', 'etapas': ETAPAS}
    if contexto['enviado']:
        texto = request.session.pop('mensagem_enviada', '')
        url = SiteConfig.load().whatsapp_url
        if texto and url:
            contexto['whatsapp_mensagem'] = f'{url}?text={quote(texto)}'
    return render(request, template, contexto)


def contact(request):
    return _formulario(request, ContatoForm, 'landing_page/contato/contact_us.html', 'contact_us')


def custom_request(request):
    return _formulario(request, ConsultaForm, 'landing_page/consulta/consulta.html', 'consulta_personalizada')
