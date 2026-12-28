"""Integração com o Checkout Pro do Mercado Pago.

O cliente paga na página do Mercado Pago; aqui só criamos a cobrança e
conferimos o resultado consultando a API — nunca confiando no que chega pela URL
de retorno ou no corpo do aviso.
"""

import hashlib
import hmac
import logging
from decimal import Decimal

import httpx

logger = logging.getLogger(__name__)

API = 'https://api.mercadopago.com'


class MercadoPagoErro(Exception):
    pass


def _chamar(metodo, caminho, token, **kwargs):
    try:
        r = httpx.request(
            metodo,
            f'{API}{caminho}',
            timeout=10,
            headers={'Authorization': f'Bearer {token}', **kwargs.pop('headers', {})},
            **kwargs,
        )
        r.raise_for_status()
        return r.json()
    except (httpx.HTTPError, ValueError) as erro:
        # Só o tipo e o status: o corpo pode trazer dados do cliente.
        status = getattr(getattr(erro, 'response', None), 'status_code', '-')
        logger.warning('Mercado Pago falhou: %s %s status=%s', metodo, type(erro).__name__, status)
        raise MercadoPagoErro('O Mercado Pago não respondeu como esperado.') from erro


def testar_token(token):
    """Confere a credencial antes de salvá-la."""
    return _chamar('GET', '/users/me', token)


def criar_preferencia(pedido, token, url_pedido, url_webhook, nome_loja):
    # Um item com o total: cupom, frete e desconto já foram aplicados aqui, e
    # o Mercado Pago não aceita item negativo.
    dados = {
        'items': [
            {
                'id': pedido.code,
                'title': f'Pedido {pedido.code} — {nome_loja}',
                'quantity': 1,
                'currency_id': 'BRL',
                'unit_price': float(pedido.total),
            }
        ],
        'payer': {'name': pedido.customer_name, 'email': pedido.customer_email},
        'external_reference': str(pedido.public_id),
        'back_urls': {k: url_pedido for k in ('success', 'pending', 'failure')},
        'notification_url': url_webhook,
        'expires': True,
        'expiration_date_to': pedido.expires_at.isoformat(timespec='milliseconds'),
    }
    if url_pedido.startswith('https://'):
        dados['auto_return'] = 'approved'
    resposta = _chamar(
        'POST',
        '/checkout/preferences',
        token,
        json=dados,
        headers={'X-Idempotency-Key': str(pedido.public_id)},
    )
    destino = resposta.get('init_point', '')
    if not destino.startswith('https://'):
        raise MercadoPagoErro('Resposta sem link de pagamento.')
    return destino


def buscar_pagamento(payment_id, token):
    if not str(payment_id).isdecimal():
        raise MercadoPagoErro('Identificador de pagamento inválido.')
    return _chamar('GET', f'/v1/payments/{payment_id}', token)


def pagamentos_do_pedido(pedido, token):
    dados = _chamar('GET', '/v1/payments/search', token, params={'external_reference': str(pedido.public_id)})
    return dados.get('results', [])


def assinatura_valida(segredo, cabecalho, request_id, data_id):
    """Confere o x-signature: "ts=...,v1=<hmac>"."""
    partes = dict(p.strip().split('=', 1) for p in (cabecalho or '').split(',') if '=' in p)
    ts, v1 = partes.get('ts', ''), partes.get('v1', '')
    if not (segredo and ts and v1 and data_id):
        return False
    manifesto = f'id:{data_id.lower()};'
    if request_id:
        manifesto += f'request-id:{request_id};'
    manifesto += f'ts:{ts};'
    esperado = hmac.new(segredo.encode(), manifesto.encode(), hashlib.sha256).hexdigest()
    return hmac.compare_digest(esperado.encode(), v1.encode())


def valor_confere(pagamento, pedido):
    return (
        pagamento.get('currency_id') == 'BRL'
        and Decimal(str(pagamento.get('transaction_amount', 0))) == pedido.total
    )
