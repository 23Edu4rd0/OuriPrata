"""Pix "copia e cola" (BR Code), conforme o manual do Banco Central (EMV MPM).

Gerado aqui mesmo, a partir da chave cadastrada: não depende de banco,
intermediário nem internet.
"""

import re
import unicodedata

import segno

from .documentos import cnpj_valido, cpf_valido, normalizar_cnpj, so_digitos


def validar_chave(tipo, chave):
    """Devolve a chave no formato do Banco Central ou levanta ValueError."""
    chave = (chave or '').strip()
    if tipo == 'cpf' and cpf_valido(chave):
        return so_digitos(chave)
    if tipo == 'cnpj' and cnpj_valido(chave):
        return normalizar_cnpj(chave)
    if tipo == 'email' and re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+', chave):
        return chave.lower()
    if tipo == 'telefone':
        numero = so_digitos(chave)
        if len(numero) in {10, 11}:
            numero = '55' + numero
        if len(numero) in {12, 13} and numero.startswith('55'):
            return f'+{numero}'
    if tipo == 'aleatoria' and re.fullmatch(r'[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}', chave.lower()):
        return chave.lower()
    raise ValueError('A chave não corresponde ao tipo escolhido.')


def _ascii(texto, limite):
    sem_acento = unicodedata.normalize('NFKD', texto).encode('ascii', 'ignore').decode()
    limpo = ' '.join(re.sub(r'[^A-Za-z0-9 ]', '', sem_acento).split())
    return limpo[:limite].strip()


def _campo(ident, valor):
    return f'{ident}{len(valor):02d}{valor}'


def crc16(texto):
    crc = 0xFFFF
    for byte in texto.encode('ascii'):
        crc ^= byte << 8
        for _ in range(8):
            crc = ((crc << 1) ^ 0x1021 if crc & 0x8000 else crc << 1) & 0xFFFF
    return f'{crc:04X}'


def copia_e_cola(chave, titular, cidade, valor, identificador):
    txid = re.sub(r'[^A-Za-z0-9]', '', identificador)[:25] or '***'
    corpo = ''.join([
        _campo('00', '01'),
        _campo('26', _campo('00', 'br.gov.bcb.pix') + _campo('01', chave)),
        _campo('52', '0000'),
        _campo('53', '986'),
        _campo('54', f'{valor:.2f}'),
        _campo('58', 'BR'),
        _campo('59', _ascii(titular, 25) or 'LOJA'),
        _campo('60', _ascii(cidade, 15) or 'BRASIL'),
        _campo('62', _campo('05', txid)),
        '6304',
    ])
    return corpo + crc16(corpo)


def qr_svg(texto):
    return segno.make(texto, error='m').svg_inline(scale=5, border=2, dark='#111', omitsize=True)
