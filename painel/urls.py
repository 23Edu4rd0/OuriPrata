from django.urls import path

from . import views

app_name = 'painel'

urlpatterns = [
    path('', views.inicio, name='inicio'),
    path('resultados/', views.resultados, name='resultados'),
    path('backup/', views.copia, name='backup'),
    path('verificar/', views.verificar, name='verificar'),
    path('pedidos/', views.pedidos, name='pedidos'),
    path('pedidos/<int:pk>/', views.pedido, name='pedido'),
    path('pedidos/<int:pk>/situacao/', views.pedido_situacao, name='pedido_situacao'),
    path('pedidos/<int:pk>/resolver/', views.pedido_resolver, name='pedido_resolver'),
    path('pecas/', views.pecas, name='pecas'),
    path('pecas/nova/', views.peca, name='peca_nova'),
    path('pecas/<int:pk>/', views.peca, name='peca'),
    path('pecas/<int:pk>/duplicar/', views.peca_duplicar, name='peca_duplicar'),
    path('avaliacoes/', views.avaliacoes, name='avaliacoes'),
    path('mensagens/', views.mensagens, name='mensagens'),
    path('aparencia/', views.aparencia, name='aparencia'),
    path('contato/', views.contato, name='contato'),
    path('pagina-inicial/', views.pagina_inicial, name='pagina_inicial'),
    path('paginas/', views.paginas, name='paginas'),
    path('paginas/<int:pk>/', views.pagina, name='pagina'),
    path('vendas/', views.vendas, name='vendas'),
    path('pagamentos/', views.pagamentos, name='pagamentos'),
    path('email/', views.email, name='email'),
    path('recursos/', views.recursos, name='recursos'),
    path('seguranca/', views.seguranca, name='seguranca'),
    path('equipe/', views.equipe, name='equipe'),
    path('equipe/<int:pk>/remover/', views.equipe_remover, name='equipe_remover'),
    path('historico/', views.historico, name='historico'),
    path('cadastros/entregas/', views.lista, {'nome': 'entregas'}, name='entregas'),
    path('cadastros/<slug:nome>/', views.lista, name='lista'),
    path('cadastros/<slug:nome>/novo/', views.editar, name='novo'),
    path('cadastros/<slug:nome>/<int:pk>/', views.editar, name='editar'),
    path('cadastros/<slug:nome>/<int:pk>/excluir/', views.excluir, name='excluir'),
]
