import json

from django.http import Http404, JsonResponse
from django.views.decorators.http import require_POST

from loja.limites import ip_do_cliente, permitido
from loja.models import SiteConfig
from loja.templatetags.loja import brl
from loja.vendas import vendas_abertas

from .servico import responder

MAX_PERGUNTA = 500
MAX_HISTORICO = 8


@require_POST
def perguntar(request):
    site = SiteConfig.load()
    if not site.assistant_active:
        raise Http404
    try:
        pergunta = json.loads(request.body[:4000]).get('message', '')
    except (ValueError, AttributeError, RecursionError):
        pergunta = ''
    pergunta = pergunta.replace('\x00', '').strip()[:MAX_PERGUNTA] if isinstance(pergunta, str) else ''
    if not pergunta:
        return JsonResponse({'error': 'Escreva sua pergunta.'}, status=400)
    ip = ip_do_cliente(request)
    if not permitido('assistente', ip, 12, 60) or not permitido('assistente-h', ip, 80, 3600):
        return JsonResponse({'error': 'Muitas perguntas seguidas. Aguarde um instante.'}, status=429)

    # O histórico fica na sessão do servidor: se viesse do navegador, daria
    # para inventar falas do assistente e conduzir a conversa.
    historico = request.session.get('assistente', [])
    r = responder(pergunta, historico)
    historico += [{'role': 'user', 'content': pergunta}, {'role': 'assistant', 'content': r.texto}]
    request.session['assistente'] = historico[-MAX_HISTORICO:]

    precos = site.show_prices or vendas_abertas(site)
    return JsonResponse({
        'text': r.texto,
        'products': [
            {
                'name': p.name,
                'url': p.get_absolute_url(),
                'image': p.image.url if p.image else '',
                'price': (brl(p.current_price) or 'Consulte') if precos else '',
            }
            for p in r.pecas
        ],
    })
