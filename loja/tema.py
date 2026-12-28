"""Cores e fontes que a dona da loja escolhe no painel.

O CSS usa variáveis (veja tailwind.config.js), então trocar o tema não exige
recompilar nada: o base.html imprime só os valores.
"""

import re

FONTES = {
    'cormorant': ('Clássica — Cormorant', '"Cormorant Garamond", Georgia, serif'),
    'playfair': ('Editorial — Playfair', '"Playfair Display", Georgia, serif'),
    'jost': ('Moderna — Jost', '"Jost", system-ui, sans-serif'),
}

# fundos: do mais claro ao mais escuro. A cor de destaque vem à parte.
PALETAS = {
    'marfim': ('Marfim e ouro', '#b8922e', '#241a13', ['#fdfaf5', '#f7f2ea', '#f0e8db', '#e8dcc8']),
    'prata': ('Prata', '#5f7186', '#1b2128', ['#f8f9fa', '#f0f2f4', '#e4e8ec', '#d3d9df']),
    'rose': ('Ouro rosé', '#b06a5b', '#2a1a18', ['#fdf8f7', '#f8eeeb', '#f1dfda', '#e7ccc5']),
    'esmeralda': ('Esmeralda', '#2f7a5c', '#13231c', ['#f7faf8', '#edf3ef', '#dde8e1', '#c8d9cf']),
}

# Neutro frio da marca (Ouri*Prata*), igual em todas as paletas: faixas e fundo
# das fotos.
PRATA = {100: '#eef0f2', 200: '#dde1e5'}

HEX = re.compile(r'^#[0-9a-fA-F]{6}$')


def _rgb(hexa):
    return tuple(int(hexa[i : i + 2], 16) for i in (1, 3, 5))


def _mistura(cor, alvo, peso):
    return tuple(round(c + (a - c) * peso) for c, a in zip(cor, alvo))


def _luminancia(cor):
    canais = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in (v / 255 for v in cor)]
    return 0.2126 * canais[0] + 0.7152 * canais[1] + 0.0722 * canais[2]


def contraste(a, b):
    la, lb = sorted((_luminancia(a), _luminancia(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def variaveis_css(paleta, destaque='', fonte='cormorant'):
    _, cor, tinta, fundos = PALETAS.get(paleta, PALETAS['marfim'])
    if HEX.match(destaque or ''):
        cor = destaque
    base = _rgb(cor)
    branco, preto = (255, 255, 255), (0, 0, 0)

    # 700 é a cor usada em texto pequeno e em botões com letra branca.
    # Escurece até passar no contraste AA (4,5:1), seja qual for a escolha.
    peso, texto = 0.0, base
    while contraste(texto, _rgb(fundos[1])) < 4.6 and peso < 1:
        peso += 0.04
        texto = _mistura(base, preto, peso)

    tons = {
        50: _mistura(base, branco, 0.93),
        100: _mistura(base, branco, 0.82),
        200: _mistura(base, branco, 0.62),
        300: _mistura(base, branco, 0.38),
        400: _mistura(base, branco, 0.14),
        500: base,
        600: _mistura(base, texto, 0.6),
        700: texto,
    }
    linhas = [f'--gold-{k}:{" ".join(map(str, v))}' for k, v in tons.items()]
    linhas += [f'--cream-{k}:{" ".join(map(str, _rgb(v)))}' for k, v in zip((50, 100, 200, 300), fundos)]
    linhas += [f'--prata-{k}:{" ".join(map(str, _rgb(v)))}' for k, v in PRATA.items()]
    linhas.append(f'--ink:{" ".join(map(str, _rgb(tinta)))}')
    linhas.append(f'--font-titulo:{FONTES.get(fonte, FONTES["cormorant"])[1]}')
    return ';'.join(linhas)
