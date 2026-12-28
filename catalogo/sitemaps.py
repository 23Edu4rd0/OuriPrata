from django.contrib.sitemaps import Sitemap
from django.urls import reverse

from .models import Category, Collection, Product


class Pecas(Sitemap):
    changefreq = 'weekly'
    priority = 0.8

    def items(self):
        return Product.objects.published().order_by('pk')


class Categorias(Sitemap):
    def items(self):
        return Category.objects.order_by('pk')


class Colecoes(Sitemap):
    def items(self):
        return Collection.objects.order_by('pk')


class Paginas(Sitemap):
    def items(self):
        return ['home', 'all_products', 'collection_list', 'promotions', 'about_us', 'contact_us']

    def location(self, item):
        return reverse(item)


SITEMAPS = {'pecas': Pecas, 'categorias': Categorias, 'colecoes': Colecoes, 'paginas': Paginas}
