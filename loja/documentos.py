"""Validação de CPF, CNPJ, CEP e telefone — só contas, nada sai do servidor."""

import re


def so_digitos(valor):
    return re.sub(r'\D', '', valor or '')


def _digito(numeros, pesos):
    resto = sum(int(n) * p for n, p in zip(numeros, pesos)) % 11
    return '0' if resto < 2 else str(11 - resto)


def cpf_valido(valor):
    n = so_digitos(valor)
    if len(n) != 11 or n == n[0] * 11:
        return False
    d1 = _digito(n[:9], range(10, 1, -1))
    d2 = _digito(n[:9] + d1, range(11, 1, -1))
    return n[9:] == d1 + d2


def normalizar_cnpj(valor):
    """Desde julho de 2026 o CNPJ pode ter letras nas 12 primeiras posições."""
    return re.sub(r'[^0-9A-Z]', '', (valor or '').upper())


def cnpj_valido(valor):
    n = normalizar_cnpj(valor)
    if not re.fullmatch(r'[0-9A-Z]{12}\d{2}', n) or n == n[0] * 14:
        return False
    # O cálculo oficial usa o código ASCII menos 48: para dígitos dá o próprio
    # número, para letras dá 17 em diante.
    valores = [ord(c) - 48 for c in n[:12]]
    pesos = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    d1 = int(_digito(valores, pesos))
    d2 = _digito(valores + [d1], [6] + pesos)
    return n[12:] == f'{d1}{d2}'


def documento_valido(valor):
    return cpf_valido(valor) or cnpj_valido(valor)


# Faixas de CEP por estado (Correios). Resolver aqui evita depender de um
# serviço externo para calcular o frete.
_FAIXAS = [
    (1000, 19999, 'SP'),
    (20000, 28999, 'RJ'),
    (29000, 29999, 'ES'),
    (30000, 39999, 'MG'),
    (40000, 48999, 'BA'),
    (49000, 49999, 'SE'),
    (50000, 56999, 'PE'),
    (57000, 57999, 'AL'),
    (58000, 58999, 'PB'),
    (59000, 59999, 'RN'),
    (60000, 63999, 'CE'),
    (64000, 64999, 'PI'),
    (65000, 65999, 'MA'),
    (66000, 68899, 'PA'),
    (68900, 68999, 'AP'),
    (69000, 69299, 'AM'),
    (69300, 69399, 'RR'),
    (69400, 69899, 'AM'),
    (69900, 69999, 'AC'),
    (70000, 72799, 'DF'),
    (72800, 72999, 'GO'),
    (73000, 73699, 'DF'),
    (73700, 76799, 'GO'),
    (76800, 76999, 'RO'),
    (77000, 77999, 'TO'),
    (78000, 78899, 'MT'),
    (79000, 79999, 'MS'),
    (80000, 87999, 'PR'),
    (88000, 89999, 'SC'),
    (90000, 99999, 'RS'),
]

ESTADOS = [
    ('AC', 'Acre'),
    ('AL', 'Alagoas'),
    ('AP', 'Amapá'),
    ('AM', 'Amazonas'),
    ('BA', 'Bahia'),
    ('CE', 'Ceará'),
    ('DF', 'Distrito Federal'),
    ('ES', 'Espírito Santo'),
    ('GO', 'Goiás'),
    ('MA', 'Maranhão'),
    ('MT', 'Mato Grosso'),
    ('MS', 'Mato Grosso do Sul'),
    ('MG', 'Minas Gerais'),
    ('PA', 'Pará'),
    ('PB', 'Paraíba'),
    ('PR', 'Paraná'),
    ('PE', 'Pernambuco'),
    ('PI', 'Piauí'),
    ('RJ', 'Rio de Janeiro'),
    ('RN', 'Rio Grande do Norte'),
    ('RS', 'Rio Grande do Sul'),
    ('RO', 'Rondônia'),
    ('RR', 'Roraima'),
    ('SC', 'Santa Catarina'),
    ('SP', 'São Paulo'),
    ('SE', 'Sergipe'),
    ('TO', 'Tocantins'),
]


def uf_do_cep(cep):
    n = so_digitos(cep)
    if len(n) != 8:
        return None
    prefixo = int(n[:5])
    return next((uf for a, b, uf in _FAIXAS if a <= prefixo <= b), None)
