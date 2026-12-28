from django.conf import settings
from django.db import migrations
from django.db.models import Max


def remover_repetidos(apps, schema_editor):
    """Antes havia uma linha por visita; fica só a mais recente de cada peça."""
    Historico = apps.get_model('accounts', 'BrowsingHistory')
    repetidos = (
        Historico.objects.order_by().values('user_id', 'product_id')
        .annotate(ultima=Max('viewed_at'))
    )
    for grupo in repetidos.iterator():
        linhas = Historico.objects.filter(
            user_id=grupo['user_id'], product_id=grupo['product_id']
        ).order_by('-viewed_at', '-pk')
        manter = linhas.values_list('pk', flat=True).first()
        linhas.exclude(pk=manter).delete()


class Migration(migrations.Migration):
    # Apagar linhas e criar a restrição na mesma transação faz o Postgres
    # reclamar de gatilhos pendentes nas chaves estrangeiras.
    atomic = False

    dependencies = [
        ('accounts', '0001_initial'),
        ('catalogo', '0007_loja_completa'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.RunPython(remover_repetidos, migrations.RunPython.noop),
        migrations.AlterUniqueTogether(
            name='browsinghistory',
            unique_together={('user', 'product')},
        ),
    ]
