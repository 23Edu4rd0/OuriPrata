import hashlib
import hmac
import json
import uuid
from datetime import timedelta
from decimal import Decimal
from unittest.mock import patch

from django.core import mail
from django.urls import reverse
from django.utils import timezone

from loja import pix
from loja.mercadopago import assinatura_valida
from loja.models import Coupon, Order, PaymentConfig, SiteConfig
from loja.pedidos import PedidoErro, aplicar_pagamento_mp, cancelar_vencidos, mudar_situacao
from loja.precos import cotar, normalizar_itens
from loja.vendas import vendas_abertas

from .base import DADOS, LojaTestCase


class PixTests(LojaTestCase):
    def test_exemplo_do_manual_do_banco_central(self):
        corpo = (
            '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-426655440000'
            '5204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304'
        )
        self.assertEqual(pix.crc16(corpo), '1D3D')

    def test_codigo_traz_chave_valor_e_pedido(self):
        codigo = pix.copia_e_cola('loja@example.com', 'José & Cia', 'São João', Decimal('99.9'), 'OP-1')
        for trecho in ('0116loja@example.com', '540599.90', '5908Jose Cia', '6008Sao Joao', '0503OP1'):
            self.assertIn(trecho, codigo)
        self.assertEqual(codigo[-4:], pix.crc16(codigo[:-4]))

    def test_chave_que_nao_combina_com_o_tipo_e_recusada(self):
        for tipo, chave in (('cpf', '111.111.111-11'), ('email', 'sem-arroba'), ('aleatoria', 'x')):
            with self.subTest(tipo), self.assertRaises(ValueError):
                pix.validar_chave(tipo, chave)
        self.assertEqual(pix.validar_chave('telefone', '(37) 99999-8888'), '+5537999998888')


class CotacaoTests(LojaTestCase):
    def test_centavos_e_promocao(self):
        c = cotar([('anel-lua', '16', 2), ('colar-sol', '', 1)], cep='35500-000', entrega=self.frete.pk)
        self.assertEqual((c.subtotal, c.total), (Decimal('479.80'), Decimal('499.80')))

    def test_itens_do_navegador_nao_sao_confiaveis(self):
        bruto = [
            {'slug': 'colar-sol', 'quantity': 1, 'price': 0.01},
            {'slug': 'colar-sol', 'quantity': 1},
            {'slug': 'anel-lua', 'quantity': -3},
            {'slug': 'x\x00', 'quantity': float('inf')},
            'lixo',
            None,
        ]
        itens = normalizar_itens(bruto)
        self.assertEqual(itens, [('colar-sol', '', 2)])
        self.assertIn('só temos 1', cotar(itens).problems[0])

    def test_tamanho_obrigatorio_quando_a_peca_tem_tamanhos(self):
        self.assertFalse(cotar([('anel-lua', '99', 1)]).can_checkout)

    def test_cupons(self):
        Coupon.objects.create(code='DEZ', value=10, applies_to_sale_items=False)
        Coupon.objects.create(code='FIXO', kind=Coupon.FIXED, value=500)
        Coupon.objects.create(code='FRETE', kind=Coupon.SHIPPING)
        Coupon.objects.create(code='MIN', value=10, min_subtotal=1000)
        Coupon.objects.create(code='VENCIDO', value=10, ends_at=timezone.now() - timedelta(days=1))
        itens = [('anel-lua', '16', 1), ('colar-sol', '', 1)]

        def com(codigo):
            return cotar(itens, cupom=codigo, cep='35500000', entrega=self.frete.pk)

        self.assertEqual(com('dez').discount, Decimal('19.99'))
        self.assertEqual(com('FIXO').total, Decimal('20'))
        self.assertEqual(com('FRETE').total, Decimal('279.90'))
        self.assertIn('1.000,00', com('MIN').coupon_error)
        self.assertTrue(com('VENCIDO').coupon_error)
        self.assertTrue(cotar([('colar-sol', '', 1)], cupom='DEZ').coupon_error)

    def test_entrega_respeita_estados(self):
        self.frete.states = ['SP']
        self.frete.save()
        self.assertEqual(cotar([('colar-sol', '', 1)], cep='35500-000').shipping_options, [])


class PedidoTests(LojaTestCase):
    def setUp(self):
        self.abrir_loja()

    def estoque(self):
        self.colar.refresh_from_db()
        return self.colar.stock_quantity

    def test_reserva_estoque_uma_vez_por_chave(self):
        chave = uuid.uuid4()
        a, b = self.pedido(chave=chave), self.pedido(chave=chave)
        self.assertEqual((a.pk, self.estoque()), (b.pk, 0))
        with self.assertRaises(PedidoErro):
            self.pedido()

    def test_cancelar_devolve_estoque_e_encerra(self):
        p = self.pedido()
        mudar_situacao(p.pk, Order.CANCELED)
        mudar_situacao(p.pk, Order.CANCELED)
        self.assertEqual(self.estoque(), 1)
        with self.assertRaises(PedidoErro):
            mudar_situacao(p.pk, Order.PAID)

    def test_vencido_e_cancelado_menos_se_o_cliente_avisou(self):
        p = self.pedido()
        Order.objects.update(
            expires_at=timezone.now() - timedelta(hours=1), payment_informed_at=timezone.now()
        )
        cancelar_vencidos()
        self.assertEqual(Order.objects.get(pk=p.pk).status, Order.PENDING)
        Order.objects.update(payment_informed_at=None)
        cancelar_vencidos()
        self.assertEqual(Order.objects.get(pk=p.pk).status, Order.CANCELED)

    def test_limites_do_cupom(self):
        Coupon.objects.create(code='UMAVEZ', value=10, max_uses_per_customer=1)
        Coupon.objects.create(code='PRIMEIRA', value=10, first_purchase_only=True)
        anel = [('anel-lua', '16', 1)]
        self.pedido(itens=anel, cupom='UMAVEZ')
        for codigo in ('UMAVEZ', 'PRIMEIRA'):
            with self.subTest(codigo), self.assertRaises(PedidoErro):
                self.pedido(itens=anel, cupom=codigo, email='ANA@example.com')

    def formulario(self, **extra):
        return (
            DADOS
            | {
                'items': json.dumps([{'slug': 'colar-sol', 'quantity': 1, 'price': 1}]),
                'shipping': self.frete.pk,
                'payment': 'pix',
                'coupon': '',
                'chave': str(uuid.uuid4()),
                'accept': 'on',
                'aceite': 'on',
            }
            | extra
        )

    def test_finalizar_pela_tela(self):
        with self.captureOnCommitCallbacks(execute=True):
            r = self.client.post(reverse('checkout'), self.formulario())
        self.assertEqual(r.status_code, 302, r.context and (r.context['erro'], r.context['form'].errors))
        p = Order.objects.get()
        self.assertEqual(p.total, Decimal('100'))
        self.assertTrue(mail.outbox)
        pagina = self.client.get(r.url)
        self.assertContains(pagina, 'br.gov.bcb.pix')
        self.assertNotContains(pagina, DADOS['customer_cpf'])
        # Com no-referrer o navegador manda Origin: null e o CSRF barra o botão.
        self.assertNotContains(pagina, 'no-referrer')
        self.assertEqual(pagina.headers['Cache-Control'], 'no-store, private')

    def test_loja_fechada_nao_vende(self):
        self.dispositivo.delete()
        self.assertFalse(vendas_abertas())
        r = self.client.post(reverse('checkout'), self.formulario())
        self.assertRedirects(r, reverse('cart'))
        self.assertFalse(Order.objects.exists())

    def test_cada_requisito_ausente_fecha_a_loja(self):
        self.assertTrue(vendas_abertas())
        for modelo, campo, valor in (
            (SiteConfig, 'legal_document', ''),
            (SiteConfig, 'email', ''),
            (PaymentConfig, 'pix_key', ''),
        ):
            with self.subTest(campo):
                obj = modelo.load()
                antes = getattr(obj, campo)
                setattr(obj, campo, valor)
                if modelo is PaymentConfig:
                    obj.mp_active = False
                obj.save()
                self.assertFalse(vendas_abertas())
                setattr(obj, campo, antes)
                obj.save()

    def test_corpos_malformados_nao_derrubam(self):
        for corpo in (
            b'',
            b'[]',
            b'{"items": 3}',
            b'[' * 15000,
            b'{"items":[{"slug":"\\u0000","quantity":1}]}',
        ):
            r = self.client.post(reverse('quote_cart'), corpo, content_type='application/json')
            self.assertIn(r.status_code, (200, 400))
        r = self.client.post(reverse('checkout'), self.formulario(items='[' * 15000))
        self.assertEqual(r.status_code, 422)


class MercadoPagoTests(LojaTestCase):
    def setUp(self):
        self.abrir_loja()
        self.p = self.pedido(pagamento=Order.MP)

    def pagamento(self, **extra):
        return {
            'id': 55,
            'status': 'approved',
            'currency_id': 'BRL',
            'transaction_amount': 100.0,
            'external_reference': str(self.p.public_id),
        } | extra

    def atual(self):
        return Order.objects.get(pk=self.p.pk)

    def avisar(self, segredo='segredo', data_id='55'):
        v1 = hmac.new(
            segredo.encode(), f'id:{data_id};request-id:r1;ts:1;'.encode(), hashlib.sha256
        ).hexdigest()
        return self.client.post(
            reverse('mp_webhook') + f'?data.id={data_id}&type=payment',
            headers={'x-signature': f'ts=1,v1={v1}', 'x-request-id': 'r1'},
        )

    @patch('loja.mercadopago.buscar_pagamento')
    def test_aviso_assinado_confirma_e_repetido_nao_muda_nada(self, buscar):
        buscar.return_value = self.pagamento()
        self.assertEqual(self.avisar().status_code, 200)
        self.assertEqual(self.avisar().status_code, 200)
        self.assertEqual((self.atual().status, self.atual().attention), (Order.PAID, ''))
        self.assertEqual(self.p.events.filter(text__startswith='Pag').count(), 1)

    @patch('loja.mercadopago.buscar_pagamento')
    def test_aviso_falso_nem_consulta(self, buscar):
        self.assertEqual(self.avisar('outro').status_code, 401)
        self.assertEqual(self.client.post(reverse('mp_webhook') + '?data.id=55').status_code, 401)
        buscar.assert_not_called()
        self.assertFalse(assinatura_valida('', 'ts=1,v1=x', '', '55'))

    def test_valor_ou_moeda_diferente_nao_paga(self):
        for extra in ({'transaction_amount': 1}, {'currency_id': 'ARS'}):
            aplicar_pagamento_mp(self.pagamento(**extra))
            self.assertEqual(self.atual().status, Order.PENDING)
            self.assertTrue(self.atual().attention)

    def test_segundo_pagamento_pede_atencao(self):
        aplicar_pagamento_mp(self.pagamento())
        aplicar_pagamento_mp(self.pagamento(id=56))
        self.assertIn('56', self.atual().attention)

    def test_pago_depois_de_cancelado_sem_estoque(self):
        mudar_situacao(self.p.pk, Order.CANCELED)
        self.pedido()  # outra pessoa leva a única unidade
        aplicar_pagamento_mp(self.pagamento())
        self.assertEqual(self.atual().status, Order.PAID)
        self.assertIn('sem estoque', self.atual().attention)
        self.colar.refresh_from_db()
        self.assertEqual(self.colar.stock_quantity, 0)

    def test_estorno_e_referencia_estranha(self):
        aplicar_pagamento_mp(self.pagamento())
        aplicar_pagamento_mp(self.pagamento(status='refunded'))
        self.assertEqual(self.atual().status, Order.REFUNDED)
        self.assertIsNone(aplicar_pagamento_mp(self.pagamento(external_reference='x')))
