"""Tratamento das fotos enviadas pelo painel."""

import io

from django.core.exceptions import ValidationError
from django.core.files.base import ContentFile
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

MAX_BYTES = 12 * 1024 * 1024
MAX_PIXELS = 50_000_000
LADO = 1800


def _abrir(arquivo):
    if arquivo.size > MAX_BYTES:
        raise ValidationError('A imagem passa de 12 MB. Envie uma versão menor.')
    try:
        arquivo.seek(0)
        im = Image.open(arquivo)
        # Checar antes de decodificar: um PNG de poucos KB pode abrir em
        # gigabytes de memória.
        if im.width * im.height > MAX_PIXELS:
            raise ValidationError('A imagem tem dimensões grandes demais.')
        if im.format not in {'JPEG', 'PNG', 'WEBP', 'MPO'}:
            raise ValidationError('Envie JPG, PNG ou WebP.')
        im.load()
    except ValidationError:
        raise
    except Exception as erro:
        raise ValidationError('Não consegui abrir esta imagem.') from erro
    return ImageOps.exif_transpose(im)


def _salvar(im, nome):
    saida = io.BytesIO()
    im.save(saida, 'WEBP', quality=86, method=4)
    base = nome.rsplit('/', 1)[-1].rsplit('.', 1)[0][:60] or 'foto'
    return ContentFile(saida.getvalue(), name=f'{base}.webp')


def otimizar(arquivo):
    """Reduz, converte para WebP e descarta metadados.

    Regravar a imagem remove o GPS que o celular põe na foto e qualquer
    conteúdo estranho escondido no arquivo.
    """
    im = _abrir(arquivo)
    transparente = im.mode in {'RGBA', 'LA', 'PA'} or 'transparency' in im.info
    im = im.convert('RGBA' if transparente else 'RGB')
    im.thumbnail((LADO, LADO))
    return _salvar(im, arquivo.name)


def recortar_fundo(arquivo, tolerancia=34):
    """Torna transparente o fundo liso da foto, a partir das bordas.

    Devolve None quando o fundo não é liso — melhor não oferecer o recorte do
    que mostrar um retângulo colado na foto do cliente.
    """
    im = _abrir(arquivo).convert('RGB')
    im.thumbnail((900, 900))
    w, h = im.size
    marca = (255, 0, 255)
    tela = im.copy()
    bordas = [(x, y) for x in range(0, w, max(w // 12, 1)) for y in (0, h - 1)]
    bordas += [(x, y) for y in range(0, h, max(h // 12, 1)) for x in (0, w - 1)]
    for ponto in bordas:
        if tela.getpixel(ponto) != marca:
            ImageDraw.floodfill(tela, ponto, marca, thresh=tolerancia)
    diferenca = ImageChops.difference(tela, Image.new('RGB', (w, h), marca)).convert('L')
    alfa = diferenca.point(lambda v: 255 if v else 0)
    cobertura = sum(alfa.histogram()[128:]) / (w * h)
    if not 0.005 < cobertura < 0.7:  # noqa: PLR2004
        return None
    alfa = alfa.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    recorte = im.convert('RGBA')
    recorte.putalpha(alfa)
    caixa = alfa.getbbox()
    return _salvar(recorte.crop(caixa), arquivo.name) if caixa else None
