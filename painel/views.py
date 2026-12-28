"""Painel da loja. O acesso (login, equipe, duas etapas) é conferido em
loja.middleware.SegurancaMiddleware; aqui fica só o que é restrito a donos."""

from datetime import timedelta
from functools import wraps

import segno
from django.contrib import messages
from django.contrib.auth import update_session_auth_hash
from django.contrib.auth.forms import PasswordChangeForm
from django.core.paginator import Paginator
from django.db import transaction
from django.db.models import Count, ProtectedError, Q, Sum
from django.http import FileResponse, Http404
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.utils import timezone
from django.utils.http import url_has_allowed_host_and_scheme
from django.views.decorators.http import require_POST
from django_otp import login as otp_login
from django_otp.plugins.otp_static.models import StaticDevice, StaticToken
from django_otp.plugins.otp_totp.models import TOTPDevice

from catalogo.busca import normalizar
from catalogo.models import Category, Collection, Material, Occasion, Product, Review
from loja import backup, metricas, tema
from loja.auditoria import auditar
from loja.emails import enviar
from loja.forms import CLASSE
from loja.imagens import recortar_fundo
from loja.limites import permitido
from loja.models import (
    AuditLog,
    Benefit,
    ContactMessage,
    Coupon,
    Faq,
    HomeSection,
    IntegrationConfig,
    Order,
    Page,
    PaymentConfig,
    ShippingOption,
    SiteConfig,
    Testimonial,
)
from loja.pedidos import TRANSICOES, PedidoErro, cancelar_vencidos, mudar_situacao
from loja.vendas import requisitos, vendas_abertas

from . import forms


def so_dono(view):
    @wraps(view)
    def interna(request, *args, **kwargs):
        if not request.user.is_superuser:
            messages.error(request, 'Só quem tem acesso de dono pode abrir esta tela.')
            return redirect('painel:inicio')
        return view(request, *args, **kwargs)

    return interna


def _rotulos(form):
    return ', '.join(
        str(form.fields[c].label or c)
        for c in form.changed_data
        if c in form.fields and c not in {'senha_atual', 'codigo'}
    )


def _paginar(request, qs, por=30):
    return Paginator(qs, por).get_page(request.GET.get('pagina'))


# --- Início -----------------------------------------------------------------


def inicio(request):
    cancelar_vencidos()
    mes = timezone.now() - timedelta(days=30)
    pagos = Order.objects.filter(paid_at__gte=mes).exclude(status__in=[Order.CANCELED, Order.REFUNDED])
    resumo = pagos.aggregate(total=Sum('total'), qtd=Count('id'))
    qtd = resumo['qtd'] or 0
    produtos = Product.objects.published().prefetch_related('variants')
    falta = [r for r in requisitos() if not r[1]]
    return render(
        request,
        'painel/inicio.html',
        {
            'vendido': resumo['total'] or 0,
            'pedidos_pagos': qtd,
            'ticket': (resumo['total'] / qtd) if qtd else 0,
            'a_conferir': Order.objects.filter(
                Q(status=Order.PENDING, payment_informed_at__isnull=False) | ~Q(attention='')
            ).count(),
            'a_enviar': Order.objects.filter(status__in=[Order.PAID, Order.PREPARING]).count(),
            'aguardando': Order.objects.filter(status=Order.PENDING).count(),
            'mensagens_novas': ContactMessage.objects.filter(is_done=False).count(),
            'estoque_baixo': [p for p in produtos if p.is_low_stock or p.is_out_of_stock][:8],
            'total_pecas': produtos.count(),
            'sem_foto': produtos.filter(Q(image='') | Q(image__isnull=True)).count(),
            'recentes': Order.objects.all()[:6],
            'falta': falta,
            'aberta': vendas_abertas(),
            'numeros': metricas.resumo(30),
            'cobrar_backup': request.user.is_superuser and backup.atrasado() and Product.objects.exists(),
        },
    )


def resultados(request):
    dias = {'7': 7, '90': 90}.get(request.GET.get('dias'), 30)
    link = f'{request.build_absolute_uri(reverse("home"))}?utm_source=instagram'
    return render(
        request,
        'painel/resultados.html',
        {'dias': dias, 'periodos': [7, 30, 90], 'r': metricas.resumo(dias), 'link_bio': link},
    )


# --- Pedidos ----------------------------------------------------------------


def pedidos(request):
    cancelar_vencidos()
    qs = Order.objects.all()
    situacao, busca = request.GET.get('situacao', ''), request.GET.get('q', '').strip()
    if situacao == 'conferir':
        qs = qs.filter(Q(status=Order.PENDING, payment_informed_at__isnull=False) | ~Q(attention=''))
    elif situacao in dict(Order.STATUS):
        qs = qs.filter(status=situacao)
    if busca:
        filtro = Q(customer_name__icontains=busca) | Q(customer_email__icontains=busca)
        numero = busca.upper().removeprefix('OP-').lstrip('0')
        if numero.isdecimal() and len(numero) < 10:  # noqa: PLR2004
            filtro |= Q(pk=numero)
        qs = qs.filter(filtro)
    return render(
        request,
        'painel/pedidos.html',
        {
            'pagina': _paginar(request, qs),
            'situacao': situacao,
            'busca': busca,
            'situacoes': [('', 'Todos'), ('conferir', 'Conferir'), *Order.STATUS],
        },
    )


def pedido(request, pk):
    obj = get_object_or_404(Order.objects.prefetch_related('items__product', 'events__user'), pk=pk)
    form = forms.PedidoForm(request.POST or None, instance=obj)
    if request.method == 'POST' and form.is_valid():
        # Só estes dois campos: gravar o objeto inteiro desfaria uma mudança de
        # situação que chegasse no meio.
        obj.save(update_fields=form.Meta.fields)
        auditar(request, f'Editou o pedido {obj.code}', _rotulos(form))
        messages.success(request, 'Pedido atualizado.')
        return redirect('painel:pedido', pk)
    proximas = [(s, r) for s, r in Order.STATUS if s in TRANSICOES[obj.status]]
    return render(request, 'painel/pedido.html', {'obj': obj, 'form': form, 'proximas': proximas})


@require_POST
def pedido_situacao(request, pk):
    obj = get_object_or_404(Order, pk=pk)
    nova = request.POST.get('situacao', '')
    if nova not in dict(Order.STATUS):
        raise Http404
    try:
        obj = mudar_situacao(pk, nova, user=request.user)
    except PedidoErro as erro:
        messages.error(request, str(erro))
    else:
        auditar(request, f'Pedido {obj.code}: {obj.get_status_display()}')
        messages.success(request, f'Pedido marcado como “{obj.get_status_display()}”.')
    return redirect('painel:pedido', pk)


@require_POST
def pedido_resolver(request, pk):
    obj = get_object_or_404(Order, pk=pk)
    auditar(request, f'Resolveu o alerta do pedido {obj.code}', obj.attention)
    Order.objects.filter(pk=pk).update(attention='')
    return redirect('painel:pedido', pk)


# --- Peças ------------------------------------------------------------------


def pecas(request):
    qs = Product.objects.for_cards()
    busca, filtro = request.GET.get('q', '').strip(), request.GET.get('filtro', '')
    if filtro == 'promocao':
        qs = qs.on_sale()
    elif filtro == 'rascunho':
        qs = qs.filter(is_active=False)
    elif filtro.isdecimal() and len(filtro) < 10:  # noqa: PLR2004
        qs = qs.filter(category_id=filtro)
    if busca:
        alvo = normalizar(busca)
        qs = [p for p in qs if alvo in normalizar(f'{p.name} {p.sku} {p.search_terms}')]
    return render(
        request,
        'painel/pecas.html',
        {
            'pagina': _paginar(request, qs),
            'busca': busca,
            'filtro': filtro,
            'categorias': Category.objects.all(),
        },
    )


def peca(request, pk=None):
    obj = get_object_or_404(Product, pk=pk) if pk else Product()
    dados = (request.POST or None, request.FILES or None)
    form = forms.ProdutoForm(*dados, instance=obj)
    fotos = forms.FotosFormSet(*dados, instance=obj, prefix='fotos')
    tamanhos = forms.TamanhosFormSet(*dados, instance=obj, prefix='tamanhos')
    if request.method == 'POST':
        if all([form.is_valid(), fotos.is_valid(), tamanhos.is_valid()]):
            with transaction.atomic():
                obj = form.save()
                for conjunto in (fotos, tamanhos):
                    conjunto.instance = obj
                    conjunto.save()
            _preparar_provador(request, obj, form)
            auditar(request, f'{"Editou" if pk else "Cadastrou"} a peça {obj.name}', _rotulos(form))
            messages.success(request, f'“{obj.name}” foi salva.')
            return redirect('painel:peca_nova' if 'mais_uma' in request.POST else 'painel:pecas')
        messages.error(request, 'Confira os campos destacados.')
    return render(
        request,
        'painel/peca.html',
        {
            'form': form,
            'fotos': fotos,
            'tamanhos': tamanhos,
            'obj': obj if pk else None,
            'pode_cadastrar': Material.objects.exists(),
        },
    )


def _preparar_provador(request, obj, form):
    if not obj.try_on_type or not obj.image:
        return
    if obj.try_on_image and not form.cleaned_data['refazer_recorte']:
        return
    recorte = recortar_fundo(obj.image)
    if recorte is None:
        messages.warning(
            request,
            'Não consegui separar a peça do fundo da foto. Para o provador '
            'ficar bom, envie um PNG sem fundo.',
        )
        return
    obj.try_on_image.save(recorte.name, recorte)


@require_POST
def peca_duplicar(request, pk):
    obj = get_object_or_404(Product, pk=pk)
    tamanhos = list(obj.variants.all())
    # As imagens não são copiadas: os dois registros apontariam para o mesmo
    # arquivo, e trocar a foto de um mexeria no outro.
    obj.pk = None
    obj._state.adding = True
    obj.name, obj.slug = f'{obj.name[:90]} (cópia)', ''
    obj.is_active, obj.image, obj.try_on_image = False, None, None
    obj.save()
    for t in tamanhos:
        t.pk, t.product, t.stock = None, obj, 0
        t._state.adding = True
        t.save()
    auditar(request, f'Duplicou a peça {obj.name}')
    messages.success(request, 'Cópia criada como rascunho. Falta a foto.')
    return redirect('painel:peca', obj.pk)


# --- Cadastros simples ------------------------------------------------------


class Cadastro:
    """Descreve um cadastro para as telas genéricas de lista e edição."""

    def __init__(self, model, form, titulo, descricao='', colunas=(), novo='Adicionar', dono=False):
        self.model, self.form, self.titulo, self.descricao = model, form, titulo, descricao
        self.colunas, self.novo, self.dono = colunas, novo, dono


CADASTROS = {
    'categorias': Cadastro(
        Category,
        forms.CategoriaForm,
        'Categorias',
        'Aparecem na página inicial e nos filtros.',
        novo='Nova categoria',
    ),
    'materiais': Cadastro(
        Material, forms.MaterialForm, 'Materiais', 'Ex: Prata 925, Ouro 18k.', novo='Novo material'
    ),
    'ocasioes': Cadastro(
        Occasion, forms.OcasiaoForm, 'Ocasiões', 'Ex: Casamento, Dia a dia.', novo='Nova ocasião'
    ),
    'colecoes': Cadastro(
        Collection,
        forms.ColecaoForm,
        'Coleções',
        'Agrupe peças por tema ou estação.',
        [('Na página inicial', 'featured'), ('Da estação', 'is_season')],
        'Nova coleção',
    ),
    'cupons': Cadastro(
        Coupon,
        forms.CupomForm,
        'Cupons',
        'Funcionam quando a venda online está ligada.',
        [('Desconto', 'label'), ('Situação', 'situation'), ('Usos', 'uses'), ('Divulgado', 'is_public')],
        'Novo cupom',
    ),
    'entregas': Cadastro(
        ShippingOption,
        forms.EntregaForm,
        'Entrega e frete',
        'O cliente vê as opções que atendem o CEP dele.',
        [('Prazo', 'days'), ('Preço', 'price'), ('Ativa', 'is_active')],
        'Nova forma de entrega',
    ),
    'depoimentos': Cadastro(
        Testimonial,
        forms.DepoimentoForm,
        'Depoimentos',
        'Publique só depoimentos reais e com autorização do cliente.',
        [('Cidade', 'city'), ('Visível', 'is_active')],
        'Novo depoimento',
    ),
    'vantagens': Cadastro(
        Benefit,
        forms.VantagemForm,
        'Vantagens e garantias',
        'Frases curtas da página inicial e da página da peça.',
        [('Onde', 'get_place_display'), ('Visível', 'is_active')],
        'Nova vantagem',
    ),
    'perguntas': Cadastro(
        Faq,
        forms.PerguntaForm,
        'Perguntas frequentes',
        'Também são usadas pelo assistente para responder.',
        [('Visível', 'is_active')],
        'Nova pergunta',
    ),
}


def _cadastro(nome):
    if nome not in CADASTROS:
        raise Http404
    return CADASTROS[nome]


def _valor(obj, attr):
    valor = getattr(obj, attr)
    return valor() if callable(valor) else valor


def lista(request, nome):
    c = _cadastro(nome)
    pagina = _paginar(request, c.model.objects.all(), 50)
    linhas = [(o, [_valor(o, attr) for _, attr in c.colunas]) for o in pagina]
    return render(request, 'painel/lista.html', {'c': c, 'nome': nome, 'pagina': pagina, 'linhas': linhas})


def editar(request, nome, pk=None):
    c = _cadastro(nome)
    obj = get_object_or_404(c.model, pk=pk) if pk else None
    form = c.form(request.POST or None, request.FILES or None, instance=obj)
    if request.method == 'POST':
        if form.is_valid():
            salvo = form.save()
            auditar(request, f'{c.titulo}: {"editou" if pk else "criou"} “{salvo}”', _rotulos(form))
            messages.success(request, 'Salvo.')
            return redirect('painel:lista', nome)
        messages.error(request, 'Confira os campos destacados.')
    return render(request, 'painel/editar.html', {'c': c, 'nome': nome, 'form': form, 'obj': obj})


@require_POST
def excluir(request, nome, pk):
    if nome == 'pecas':
        model, destino = Product, redirect('painel:pecas')
    else:
        model, destino = _cadastro(nome).model, redirect('painel:lista', nome)
    obj = get_object_or_404(model, pk=pk)
    texto = str(obj)
    try:
        obj.delete()
    except ProtectedError:
        messages.error(request, f'“{texto}” está em uso por alguma peça. Troque nas peças antes de excluir.')
        return destino
    auditar(request, f'Excluiu {model._meta.verbose_name.lower()} “{texto}”')
    messages.success(request, f'“{texto}” foi excluído.')
    return destino


# --- Avaliações e mensagens -------------------------------------------------


def avaliacoes(request):
    if request.method == 'POST':
        r = get_object_or_404(Review, pk=request.POST.get('id'))
        r.is_visible = not r.is_visible
        r.save(update_fields=['is_visible'])
        auditar(request, f'{"Mostrou" if r.is_visible else "Ocultou"} avaliação de {r.product.name}')
        return redirect(request.get_full_path())
    return render(
        request,
        'painel/avaliacoes.html',
        {'pagina': _paginar(request, Review.objects.select_related('product', 'user'))},
    )


def mensagens(request):
    if request.method == 'POST':
        m = get_object_or_404(ContactMessage, pk=request.POST.get('id'))
        if 'excluir' in request.POST:
            auditar(request, f'Excluiu mensagem de {m.name}')
            m.delete()
        else:
            m.is_done = not m.is_done
            m.save(update_fields=['is_done'])
        return redirect(request.get_full_path())
    return render(
        request, 'painel/mensagens.html', {'pagina': _paginar(request, ContactMessage.objects.all())}
    )


# --- Conteúdo ---------------------------------------------------------------


def _config(
    request, form_class, titulo, template, acao, *, instancia, sensivel=False, extra=None, com_user=False
):
    kwargs = {'user': request.user} if com_user else {}
    form = form_class(request.POST or None, request.FILES or None, instance=instancia, **kwargs)
    if request.method == 'POST':
        if form.is_valid():
            form.save()
            auditar(request, acao, _rotulos(form), sensivel)
            messages.success(request, 'Alterações salvas.')
            return redirect(request.path)
        messages.error(request, 'Confira os campos destacados.')
    return render(request, template, {'form': form, 'titulo': titulo, **(extra or {})})


def aparencia(request):
    return _config(
        request,
        forms.AparenciaForm,
        'Aparência',
        'painel/aparencia.html',
        'Alterou a aparência do site',
        instancia=SiteConfig.load(),
        extra={'paletas': tema.PALETAS.items()},
    )


def contato(request):
    return _config(
        request,
        forms.ContatoLojaForm,
        'Contato e dados legais',
        'painel/contato.html',
        'Alterou contato e dados legais',
        instancia=SiteConfig.load(),
    )


def pagina_inicial(request):
    formset = forms.SecoesFormSet(request.POST or None, queryset=HomeSection.objects.all())
    if request.method == 'POST' and formset.is_valid():
        formset.save()
        auditar(request, 'Reorganizou a página inicial')
        messages.success(request, 'Página inicial atualizada.')
        return redirect('painel:pagina_inicial')
    return render(request, 'painel/pagina_inicial.html', {'formset': formset})


def paginas(request):
    return render(request, 'painel/paginas.html', {'paginas': Page.objects.all()})


def pagina(request, pk):
    obj = get_object_or_404(Page, pk=pk)
    form = forms.PaginaForm(request.POST or None, request.FILES or None, instance=obj)
    if request.method == 'POST' and form.is_valid():
        form.save()
        auditar(request, f'Editou a página {obj.title}')
        messages.success(request, 'Página salva.')
        return redirect('painel:paginas')
    return render(request, 'painel/pagina.html', {'form': form, 'obj': obj})


# --- Vendas e pagamentos (só donos) -----------------------------------------


@so_dono
def vendas(request):
    site = SiteConfig.load()
    lista_req = requisitos(site)
    pronto = all(ok for _, ok, _ in lista_req)
    form = forms.VendasForm(request.POST or None, instance=site)
    if request.method == 'POST' and form.is_valid():
        if form.cleaned_data['sales_active'] and not pronto:
            messages.error(request, 'Ainda falta concluir a lista abaixo para ligar as vendas.')
            return redirect('painel:vendas')
        form.save()
        estado = 'ligada' if site.sales_active else 'desligada'
        auditar(
            request,
            f'Configurou vendas (venda online {estado})',
            _rotulos(form),
            'sales_active' in form.changed_data,
        )
        messages.success(
            request,
            'Venda online ligada. Faça um pedido de teste!'
            if 'sales_active' in form.changed_data and site.sales_active
            else 'Alterações salvas.',
        )
        return redirect('painel:vendas')
    return render(
        request,
        'painel/vendas.html',
        {'form': form, 'requisitos': lista_req, 'pronto': pronto, 'aberta': vendas_abertas(site)},
    )


@so_dono
def pagamentos(request):
    from loja.views import url_absoluta  # noqa: PLC0415

    return _config(
        request,
        forms.PagamentoForm,
        'Pagamentos',
        'painel/pagamentos.html',
        'Alterou a conta de recebimento',
        instancia=PaymentConfig.load(),
        sensivel=True,
        com_user=True,
        extra={'url_webhook': url_absoluta(request, reverse('mp_webhook'))},
    )


@so_dono
def email(request):
    if request.method == 'POST' and 'testar' in request.POST:
        para = request.user.email or SiteConfig.load().email
        if not para:
            messages.error(request, 'Sua conta não tem e-mail para receber o teste.')
        elif permitido('email-teste', request.user.pk, 5, 600) and enviar(
            'Teste de e-mail', 'Se você está lendo isto, o envio está funcionando.', [para]
        ):
            messages.success(request, f'Teste enviado para {para}.')
        else:
            messages.error(request, 'O envio falhou. Confira servidor, usuário e senha.')
        return redirect('painel:email')
    return _config(
        request,
        forms.EmailForm,
        'E-mail',
        'painel/email.html',
        'Alterou o servidor de e-mail',
        instancia=IntegrationConfig.load(),
        sensivel=True,
        com_user=True,
    )


def recursos(request):
    """Provador e assistente. A chave da IA (que gera custo) é só do dono."""
    site, cfg = SiteConfig.load(), IntegrationConfig.load()
    parte = request.POST.get('parte')
    form = forms.RecursosForm(request.POST if parte == 'site' else None, instance=site)
    ia = (
        forms.ChaveIAForm(request.POST if parte == 'ia' else None, instance=cfg, user=request.user)
        if request.user.is_superuser
        else None
    )
    if request.method == 'POST':
        alvo = form if parte == 'site' else ia
        if alvo is None:
            raise Http404
        if alvo.is_valid():
            alvo.save()
            auditar(
                request,
                'Alterou assistente e provador' if parte == 'site' else 'Alterou a inteligência artificial',
                _rotulos(alvo),
                parte == 'ia',
            )
            messages.success(request, 'Alterações salvas.')
            return redirect('painel:recursos')
        messages.error(request, 'Confira os campos destacados.')
    return render(
        request, 'painel/recursos.html', {'form': form, 'ia': ia, 'ia_ligada': bool(cfg.ai_api_key)}
    )


@so_dono
def copia(request):
    form = forms.ConfirmarForm(request.POST or None, user=request.user)
    if request.method == 'POST' and form.is_valid():
        arquivo = backup.gerar()
        auditar(request, backup.ACAO, sensivel=True)
        nome = f'ouriprata-{timezone.localtime():%Y-%m-%d-%Hh%M}.zip'
        return FileResponse(arquivo, as_attachment=True, filename=nome)
    return render(request, 'painel/backup.html', {'form': form, 'ultimo': backup.ultimo()})


# --- Segurança --------------------------------------------------------------


def _destino_seguro(request):
    destino = request.GET.get('next', '')
    seguro = url_has_allowed_host_and_scheme(
        destino, allowed_hosts={request.get_host()}, require_https=request.is_secure()
    )
    return destino if seguro else reverse('painel:inicio')


def verificar(request):
    """Segunda etapa do login."""
    if request.user.is_verified():
        return redirect(_destino_seguro(request))
    form = forms.CodigoForm(request.POST or None)
    if request.method == 'POST' and form.is_valid():
        if not permitido('codigo', request.user.pk, 8, 900):
            form.add_error(None, 'Muitas tentativas. Aguarde 15 minutos.')
        else:
            dispositivo = forms.conferir_codigo(request.user, form.cleaned_data['codigo'])
            if dispositivo:
                otp_login(request, dispositivo)
                return redirect(_destino_seguro(request))
            form.add_error('codigo', 'Código incorreto.')
    return render(request, 'painel/verificar.html', {'form': form})


def seguranca(request):
    user = request.user
    ativo = TOTPDevice.objects.filter(user=user, confirmed=True).first()
    acao = request.POST.get('acao')
    senha_form = PasswordChangeForm(user, request.POST if acao == 'senha' else None)
    for campo in senha_form.fields.values():
        campo.widget.attrs['class'] = CLASSE
    remover = forms.ConfirmarForm(request.POST if acao in {'desativar', 'codigos'} else None, user=user)
    codigo_form = forms.CodigoForm(request.POST if acao == 'ativar' else None)
    del codigo_form.fields['codigo'].widget.attrs['autofocus']

    if acao == 'senha' and senha_form.is_valid():
        senha_form.save()
        update_session_auth_hash(request, user)
        auditar(request, 'Trocou a própria senha', sensivel=True)
        messages.success(request, 'Senha alterada.')
        return redirect('painel:seguranca')

    if acao == 'ativar' and not ativo and codigo_form.is_valid():
        novo = TOTPDevice.objects.filter(user=user, confirmed=False).first()
        if (
            novo
            and permitido('codigo', user.pk, 8, 900)
            and novo.verify_token(codigo_form.cleaned_data['codigo'].replace(' ', ''))
        ):
            novo.confirmed = True
            novo.save()
            otp_login(request, novo)
            auditar(request, 'Ativou a verificação em duas etapas', sensivel=True)
            return _mostrar_codigos(request)
        codigo_form.add_error('codigo', 'Código incorreto. Confira a hora do celular.')

    if acao in {'desativar', 'codigos'} and ativo and remover.is_valid():
        if acao == 'codigos':
            auditar(request, 'Gerou novos códigos de reserva', sensivel=True)
            return _mostrar_codigos(request)
        TOTPDevice.objects.filter(user=user).delete()
        StaticDevice.objects.filter(user=user).delete()
        auditar(request, 'Desativou a verificação em duas etapas', sensivel=True)
        messages.success(request, 'Verificação em duas etapas desativada.')
        return redirect('painel:seguranca')

    contexto = {'ativo': ativo, 'senha_form': senha_form, 'remover': remover, 'codigo_form': codigo_form}
    if not ativo:
        novo, _ = TOTPDevice.objects.get_or_create(
            user=user, confirmed=False, defaults={'name': 'Aplicativo autenticador'}
        )
        contexto['qr'] = segno.make(novo.config_url, error='m').svg_inline(scale=4, border=2, omitsize=True)
        import base64  # noqa: PLC0415

        contexto['chave'] = base64.b32encode(novo.bin_key).decode().rstrip('=')
    else:
        contexto['codigos_restantes'] = StaticToken.objects.filter(device__user=user).count()
    return render(request, 'painel/seguranca.html', contexto)


def _mostrar_codigos(request):
    """Gera os códigos de reserva e mostra uma única vez."""
    StaticDevice.objects.filter(user=request.user).delete()
    dispositivo = StaticDevice.objects.create(user=request.user, name='Códigos de reserva')
    codigos = [StaticToken.random_token() for _ in range(10)]
    StaticToken.objects.bulk_create([StaticToken(device=dispositivo, token=c) for c in codigos])
    return render(request, 'painel/codigos.html', {'codigos': codigos})


@so_dono
def equipe(request):
    from django.contrib.auth import get_user_model  # noqa: PLC0415

    User = get_user_model()
    form = forms.EquipeForm(request.POST or None, user=request.user)
    if request.method == 'POST' and form.is_valid():
        conta, dono = form.conta, form.cleaned_data['papel'] == 'dono'
        if conta == request.user:
            messages.error(request, 'Você não pode mudar o próprio acesso.')
        else:
            conta.is_staff, conta.is_superuser = True, dono
            conta.save(update_fields=['is_staff', 'is_superuser'])
            auditar(request, f'Deu acesso de {"dono" if dono else "equipe"} a {conta.email}', sensivel=True)
            messages.success(request, f'{conta.email} agora tem acesso ao painel.')
        return redirect('painel:equipe')
    pessoas = User.objects.filter(is_staff=True, is_active=True).order_by('-is_superuser', 'username')
    com_2fa = set(TOTPDevice.objects.filter(confirmed=True).values_list('user_id', flat=True))
    return render(
        request, 'painel/equipe.html', {'form': form, 'pessoas': [(p, p.pk in com_2fa) for p in pessoas]}
    )


@so_dono
@require_POST
def equipe_remover(request, pk):
    from django.contrib.auth import get_user_model  # noqa: PLC0415

    conta = get_object_or_404(get_user_model(), pk=pk, is_staff=True)
    if conta == request.user:
        messages.error(request, 'Você não pode remover o próprio acesso.')
    else:
        conta.is_staff = conta.is_superuser = False
        conta.save(update_fields=['is_staff', 'is_superuser'])
        auditar(request, f'Removeu o acesso de {conta.get_username()}', sensivel=True)
        messages.success(request, 'Acesso removido.')
    return redirect('painel:equipe')


@so_dono
def historico(request):
    return render(request, 'painel/historico.html', {'pagina': _paginar(request, AuditLog.objects.all(), 50)})
