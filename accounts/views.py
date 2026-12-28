import json

from django.contrib import messages
from django.contrib.auth import login, logout
from django.contrib.auth import views as auth_views
from django.contrib.auth.decorators import login_required
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse_lazy
from django.utils import timezone
from django.views.decorators.http import require_POST

from catalogo.models import Product
from loja.limites import ip_do_cliente, permitido
from loja.models import Order

from .forms import DadosForm, ExcluirContaForm, LoginForm, RedefinirSenhaForm, SignupForm
from .models import BrowsingHistory, Wishlist

SESSAO_EQUIPE = 60 * 60 * 8


class AccountLoginView(auth_views.LoginView):
    template_name = 'accounts/login.html'
    authentication_form = LoginForm
    redirect_authenticated_user = True

    def form_valid(self, form):
        resposta = super().form_valid(form)
        if form.get_user().is_staff:
            # Quem acessa o painel fica conectado por um turno, não por semanas.
            self.request.session.set_expiry(SESSAO_EQUIPE)
        return resposta

    def get_context_data(self, **kwargs):
        contexto = super().get_context_data(**kwargs)
        # O Django usa o nome `site` para outra coisa e esconderia o SiteConfig
        # dos templates.
        del contexto['site'], contexto['site_name']
        return contexto

    def get_default_redirect_url(self):
        if self.request.user.is_staff:
            return reverse_lazy('painel:inicio')
        return super().get_default_redirect_url()


class AccountLogoutView(auth_views.LogoutView):
    pass


class PasswordResetView(auth_views.PasswordResetView):
    template_name = 'accounts/senha_pedir.html'
    email_template_name = 'accounts/senha_email.txt'
    subject_template_name = 'accounts/senha_assunto.txt'
    form_class = RedefinirSenhaForm
    success_url = reverse_lazy('password_reset_done')


def signup(request):
    if request.user.is_authenticated:
        return redirect('profile')
    form = SignupForm(request.POST or None)
    if request.method == 'POST':
        if not permitido('cadastro', ip_do_cliente(request), 10, 3600):
            form.add_error(None, 'Muitos cadastros em pouco tempo. Tente mais tarde.')
        elif form.is_valid():
            user = form.save()
            login(request, user)
            return redirect('profile')
    return render(request, 'accounts/signup.html', {'form': form})


@login_required
def profile(request):
    form = DadosForm(request.POST or None, instance=request.user)
    if request.method == 'POST' and form.is_valid():
        form.save()
        messages.success(request, 'Dados atualizados.')
        return redirect('profile')
    publicados = Product.objects.published()
    favoritos = (
        publicados.filter(wishlisted_by__user=request.user).order_by('-wishlisted_by__created_at').for_cards()
    )
    vistos = BrowsingHistory.objects.filter(user=request.user, product__is_active=True).values_list(
        'product_id', flat=True
    )[:10]
    por_id = publicados.for_cards().in_bulk(list(vistos))
    return render(
        request,
        'accounts/profile.html',
        {
            'form': form,
            'pedidos': request.user.orders.all()[:20],
            'wishlist': favoritos,
            'history': [por_id[i] for i in vistos if i in por_id],
        },
    )


@login_required
def delete_account(request):
    """Exclusão pelo próprio cliente (LGPD, art. 18). Os pedidos ficam sem
    vínculo com a conta: a loja é obrigada a guardá-los para o fisco."""
    if request.user.is_staff:
        messages.error(request, 'Contas da equipe são removidas pela tela Equipe do painel.')
        return redirect('profile')
    form = ExcluirContaForm(request.POST or None)
    abertos = request.user.orders.filter(
        status__in=[Order.PENDING, Order.PAID, Order.PREPARING, Order.SHIPPED]
    ).exists()
    if request.method == 'POST' and not abertos and form.is_valid():
        if not permitido('confirmar-senha', request.user.pk, 6, 900):
            form.add_error('senha', 'Muitas tentativas. Aguarde 15 minutos.')
        elif request.user.check_password(form.cleaned_data['senha']):
            user = request.user
            logout(request)
            user.delete()
            messages.success(request, 'Sua conta foi excluída.')
            return redirect('home')
        else:
            form.add_error('senha', 'Senha incorreta.')
    return render(request, 'accounts/excluir.html', {'form': form, 'abertos': abertos})


@login_required
@require_POST
def toggle_wishlist(request):
    """Grava o estado desejado, em vez de inverter o atual: assim o aparelho e
    a conta não ficam trocados quando já estavam diferentes."""
    product = get_object_or_404(Product, slug=request.POST.get('slug'))
    if request.POST.get('active') == '1':
        Wishlist.objects.get_or_create(user=request.user, product=product)
    else:
        Wishlist.objects.filter(user=request.user, product=product).delete()
    return JsonResponse({'active': request.POST.get('active') == '1'})


@login_required
@require_POST
def sync_wishlist(request):
    """Junta os favoritos guardados no aparelho com os da conta."""
    try:
        slugs = json.loads(request.POST.get('slugs', '[]'))
    except ValueError:
        slugs = []
    if isinstance(slugs, list):
        slugs = [s for s in slugs[:200] if isinstance(s, str)]
        Wishlist.objects.bulk_create(
            [
                Wishlist(user=request.user, product=p, created_at=timezone.now())
                for p in Product.objects.published().filter(slug__in=slugs)
            ],
            ignore_conflicts=True,
        )
    todos = Wishlist.objects.filter(user=request.user, product__is_active=True)
    return JsonResponse({'slugs': list(todos.values_list('product__slug', flat=True))})
