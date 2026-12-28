from .models import SiteConfig
from .vendas import vendas_abertas


def loja(request):
    site = getattr(request, '_site_config', None) or SiteConfig.load()
    vendendo = vendas_abertas(site)
    return {
        'site': site,
        'vendas_abertas': vendendo,
        'precos_visiveis': site.show_prices or vendendo,
    }
