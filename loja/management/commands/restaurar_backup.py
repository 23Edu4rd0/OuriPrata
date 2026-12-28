from django.core.management.base import BaseCommand, CommandError

from catalogo.models import Product
from loja.backup import BackupErro, restaurar
from loja.models import Order


class Command(BaseCommand):
    help = 'Restaura um backup baixado pelo painel. Apaga o conteúdo atual do site.'

    def add_arguments(self, parser):
        parser.add_argument('arquivo')
        parser.add_argument(
            '--substituir',
            action='store_true',
            help='Confirma que as peças e os pedidos atuais serão apagados.',
        )

    def handle(self, *args, arquivo, substituir, **opcoes):
        pecas, pedidos = Product.objects.count(), Order.objects.count()
        if (pecas or pedidos) and not substituir:
            raise CommandError(
                f'O site já tem {pecas} peças e {pedidos} pedidos, que seriam apagados. '
                'Baixe um backup antes e repita com --substituir.'
            )
        try:
            fotos = restaurar(arquivo)
        except BackupErro as erro:
            raise CommandError(str(erro)) from erro
        self.stdout.write(
            f'Restaurado: {Product.objects.count()} peças, {Order.objects.count()} pedidos e {fotos} fotos.\n'
            'Entre no painel, ative a verificação em duas etapas e cadastre de novo as chaves do '
            'Mercado Pago, do e-mail e da IA.'
        )
