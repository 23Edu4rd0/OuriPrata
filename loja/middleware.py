from django.conf import settings
from django.contrib.auth.views import redirect_to_login
from django.db import DatabaseError, connection
from django.http import Http404, HttpResponse
from django.shortcuts import redirect
from django.urls import reverse
from django_otp import user_has_device


class SaudeMiddleware:
    """Responde /saude/ antes de tudo.

    O Railway consulta com um domínio dele e sem HTTPS: ALLOWED_HOSTS e o
    redirecionamento barrariam a consulta e o deploy nunca ficaria pronto.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.path != '/saude/':
            return self.get_response(request)
        try:
            with connection.cursor() as c:
                c.execute('SELECT 1')
        except DatabaseError:
            return HttpResponse('banco fora do ar', status=503, content_type='text/plain')
        return HttpResponse('ok', content_type='text/plain')


class SegurancaMiddleware:
    """Porta de entrada do painel e do admin, e cabeçalhos extras.

    A regra fica aqui, e não em cada view, para uma tela nova já nascer
    protegida: esquecer um decorator não abre nada.
    """

    PROTEGIDOS = ('/painel/', '/admin/')

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        protegido = request.path.startswith(self.PROTEGIDOS)
        resposta = self._barrar(request) if protegido else None
        if resposta is None:
            resposta = self.get_response(request)
        if protegido or request.path.startswith(('/conta/', '/pedido/', '/finalizar/')):
            # Voltar no navegador de um computador compartilhado não pode
            # mostrar pedido nem painel depois de sair.
            resposta['Cache-Control'] = 'no-store, private'
            resposta['X-Robots-Tag'] = 'noindex'
        # A câmera é usada só pelo provador, na própria página.
        resposta.setdefault(
            'Permissions-Policy', 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()'
        )
        return resposta

    @staticmethod
    def _barrar(request):
        user = request.user
        if not user.is_authenticated:
            return redirect_to_login(request.get_full_path(), settings.LOGIN_URL)
        if not user.is_staff:
            raise Http404
        if request.path.startswith('/admin/') and not user.is_superuser:
            raise Http404
        verificar = reverse('painel:verificar')
        if user_has_device(user) and not user.is_verified() and request.path != verificar:
            return redirect(f'{verificar}?next={request.path}')
        return None
