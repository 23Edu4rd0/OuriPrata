from django.urls import path
from django.views.generic import RedirectView

from . import views

urlpatterns = [
    path('', views.home, name='home'),
    path('colecao/', views.all_products, name='all_products'),
    path('promocoes/', views.promotions, name='promotions'),
    path('buscar/', views.search_products, name='search_products'),
    path('buscar/sugestoes/', views.search_suggestions, name='search_suggestions'),
    path('product/<slug:slug>/', views.product_detail, name='product_detail'),
    path('product/<slug:slug>/avaliar/', views.submit_review, name='submit_review'),
    path('favoritos/', views.wishlist, name='wishlist'),
    path('pecas/cards/', views.product_cards, name='product_cards'),
    path('provador/', views.try_on, name='try_on'),
    path('categoria/<slug:category_slug>/', views.products_by_category,
         name='products_by_category'),
    path('sobre/', views.page, {'slug': 'sobre'}, name='about_us'),
    path('perguntas-frequentes/', views.faq, name='faq'),
    path('politica-de-privacidade/', views.page, {'slug': 'privacidade'},
         name='politica_privacidade'),
    path('termos-de-uso/', views.page, {'slug': 'termos'}, name='termos_uso'),
    path('trocas-e-devolucoes/', views.page, {'slug': 'trocas'}, name='trocas'),
    path('colecoes/', views.collection_list, name='collection_list'),
    path('colecoes/<slug:slug>/', views.collection_detail, name='collection_detail'),
    path('robots.txt', views.robots, name='robots'),
    # Endereço antigo do catálogo
    path('catalogo/', RedirectView.as_view(pattern_name='all_products', permanent=True),
         name='catalogo'),
]
