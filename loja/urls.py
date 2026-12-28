from django.urls import path

from . import views

urlpatterns = [
    path('carrinho/', views.cart_page, name='cart'),
    path('carrinho/cotar/', views.quote_cart, name='quote_cart'),
    path('finalizar/', views.checkout, name='checkout'),
    path('pedido/<uuid:public_id>/', views.order_detail, name='order_detail'),
    path('pedido/<uuid:public_id>/paguei/', views.order_inform_payment, name='order_inform_payment'),
    path('pedido/<uuid:public_id>/pagar/', views.order_pay, name='order_pay'),
    path('pagamentos/mercadopago/aviso/', views.mp_webhook, name='mp_webhook'),
    path('medir/', views.measure, name='measure'),
    path('contato/', views.contact, name='contact_us'),
    path('consulta-personalizada/', views.custom_request, name='consulta_personalizada'),
]
