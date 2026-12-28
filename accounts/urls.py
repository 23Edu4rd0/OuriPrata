from django.contrib.auth import views as auth_views
from django.urls import path

from . import views

urlpatterns = [
    path('entrar/', views.AccountLoginView.as_view(), name='login'),
    path('sair/', views.AccountLogoutView.as_view(), name='logout'),
    path('cadastro/', views.signup, name='signup'),
    path('perfil/', views.profile, name='profile'),
    path('excluir/', views.delete_account, name='delete_account'),
    path('favoritos/alternar/', views.toggle_wishlist, name='toggle_wishlist'),
    path('favoritos/sincronizar/', views.sync_wishlist, name='sync_wishlist'),
    path('senha/', views.PasswordResetView.as_view(), name='password_reset'),
    path(
        'senha/enviada/',
        auth_views.PasswordResetDoneView.as_view(template_name='accounts/senha_enviada.html'),
        name='password_reset_done',
    ),
    path(
        'senha/nova/<uidb64>/<token>/',
        auth_views.PasswordResetConfirmView.as_view(template_name='accounts/senha_nova.html'),
        name='password_reset_confirm',
    ),
    path(
        'senha/pronta/',
        auth_views.PasswordResetCompleteView.as_view(template_name='accounts/senha_pronta.html'),
        name='password_reset_complete',
    ),
]
