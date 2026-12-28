from datetime import timedelta

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Case, F, Prefetch, Q, When
from django.urls import reverse
from django.utils import timezone
from django.utils.text import slugify


def generate_unique_slug(model_class, name, instance_pk=None):
    # O campo tem 50 posições; sobra espaço para o sufixo "-12". Um nome só com
    # símbolos resultaria em slug vazio e a página da peça não teria endereço.
    base_slug = slugify(name)[:44].strip('-') or 'item'
    slug = base_slug
    counter = 1
    queryset = model_class.objects.filter(slug=slug)
    if instance_pk:
        queryset = queryset.exclude(pk=instance_pk)

    while queryset.exists():
        slug = f'{base_slug}-{counter}'
        counter += 1
        queryset = model_class.objects.filter(slug=slug)
        if instance_pk:
            queryset = queryset.exclude(pk=instance_pk)

    return slug


class Category(models.Model):
    name = models.CharField(max_length=50)
    slug = models.SlugField(blank=True, unique=True)
    image = models.ImageField(upload_to='categories/', blank=True, null=True)

    class Meta:
        verbose_name = 'Categoria'
        verbose_name_plural = 'Categorias'
        ordering = ['name']

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = generate_unique_slug(Category, self.name, self.pk)
        super().save(*args, **kwargs)

    def get_absolute_url(self):
        return reverse('products_by_category', kwargs={'category_slug': self.slug})


class Subcategory(models.Model):
    name = models.CharField(max_length=50)
    category = models.ForeignKey(
        Category, on_delete=models.CASCADE, related_name='subcategories'
    )

    class Meta:
        verbose_name = 'Subcategoria'
        verbose_name_plural = 'Subcategorias'
        ordering = ['category', 'name']

    def __str__(self):
        return f'{self.category.name} > {self.name}'


class Material(models.Model):
    name = models.CharField(max_length=50)

    class Meta:
        verbose_name = 'Material'
        verbose_name_plural = 'Materiais'
        ordering = ['name']

    def __str__(self):
        return self.name


class Occasion(models.Model):
    name = models.CharField(max_length=50)

    class Meta:
        verbose_name = 'Ocasião'
        verbose_name_plural = 'Ocasiões'
        ordering = ['name']

    def __str__(self):
        return self.name


class ProductQuerySet(models.QuerySet):
    def published(self):
        return self.filter(is_active=True)

    def on_sale(self):
        """Mesma regra de Product.is_on_sale, só que resolvida no banco."""
        agora = timezone.now()
        return self.filter(
            Q(promo_starts_at__isnull=True) | Q(promo_starts_at__lte=agora),
            Q(promo_ends_at__isnull=True) | Q(promo_ends_at__gt=agora),
            promo_price__isnull=False,
            price__isnull=False,
            promo_price__lt=F('price'),
        )

    def with_effective_price(self):
        """Anota o preço que o cliente paga, para filtrar e ordenar por ele."""
        agora = timezone.now()
        return self.annotate(
            effective_price=Case(
                When(
                    (Q(promo_starts_at__isnull=True) | Q(promo_starts_at__lte=agora))
                    & (Q(promo_ends_at__isnull=True) | Q(promo_ends_at__gt=agora))
                    & Q(promo_price__isnull=False, promo_price__lt=F('price')),
                    then=F('promo_price'),
                ),
                default=F('price'),
            )
        )

    def for_cards(self):
        """Tudo o que o card da vitrine usa, sem uma consulta por peça."""
        return self.select_related('category', 'material').prefetch_related(
            Prefetch('variants', to_attr='_variants_cache')
        )


class Product(models.Model):
    TRY_ON_CHOICES = [
        ('', 'Não disponível no provador'),
        ('anel', 'Anel / aliança (mão)'),
        ('brinco', 'Brinco (orelhas)'),
        ('colar', 'Colar / gargantilha (colo)'),
        ('pulseira', 'Pulseira (pulso)'),
    ]
    GENDER_CHOICES = [
        ('feminino', 'Feminino'),
        ('masculino', 'Masculino'),
        ('unissex', 'Unissex'),
    ]

    name = models.CharField(max_length=100)
    slug = models.SlugField(blank=True, unique=True)
    description = models.TextField(blank=True, null=True)
    price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
        verbose_name='Preço',
        help_text='Em branco, o site mostra "Consulte".',
    )
    promo_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
        verbose_name='Preço promocional',
        help_text='Deixe em branco se a peça não está em promoção. Precisa ser menor que o preço normal.',
    )
    promo_starts_at = models.DateTimeField(
        null=True, blank=True, verbose_name='Promoção começa em',
        help_text='Em branco, começa imediatamente.',
    )
    promo_ends_at = models.DateTimeField(
        null=True, blank=True, verbose_name='Promoção termina em',
        help_text='Em branco, vale até você retirar.',
    )
    is_active = models.BooleanField(
        default=True, verbose_name='Publicada',
        help_text='Desmarque para esconder a peça do site sem apagá-la.',
    )
    featured = models.BooleanField(default=False, verbose_name='Destaque')
    image = models.ImageField(upload_to='catalog', blank=True, null=True)
    sku = models.CharField(
        max_length=40, blank=True, verbose_name='Código interno',
    )
    weight_grams = models.DecimalField(
        max_digits=7, decimal_places=2, null=True, blank=True,
        verbose_name='Peso (g)',
    )
    dimensions = models.CharField(
        max_length=80, blank=True, verbose_name='Dimensões',
        help_text='Ex: 45 cm, pingente de 1,2 cm.',
    )
    search_terms = models.CharField(
        max_length=200, blank=True, verbose_name='Palavras para a busca',
        help_text='Outros nomes pelos quais procuram a peça, separados por '
                  'vírgula. Ex: solitário, noivado, pedido.',
    )
    try_on_type = models.CharField(
        max_length=10, choices=TRY_ON_CHOICES, blank=True,
        verbose_name='Provador virtual',
    )
    try_on_image = models.ImageField(
        upload_to='provador/', blank=True, null=True,
        verbose_name='Imagem para o provador (PNG sem fundo)',
        help_text='Se não enviar, o site tenta remover o fundo da foto '
                  'principal. Funciona melhor com fundo liso e claro.',
    )
    stock_quantity = models.PositiveIntegerField(
        null=True, blank=True,
        help_text='Deixe em branco para estoque ilimitado. Use variantes para controle por tamanho.'
    )
    created_at = models.DateTimeField(auto_now_add=True)

    material = models.ForeignKey(
        # PROTECT: com CASCADE, apagar "Prata 925" levava junto todas as
        # peças de prata.
        Material, on_delete=models.PROTECT, related_name='products'
    )
    occasion = models.ForeignKey(
        Occasion,
        on_delete=models.SET_NULL,
        related_name='products',
        null=True,
        blank=True,
    )
    category = models.ForeignKey(
        Category,
        on_delete=models.SET_NULL,
        related_name='products',
        null=True,
        blank=True,
    )
    gender = models.CharField(
        max_length=20, choices=GENDER_CHOICES, blank=True
    )

    objects = ProductQuerySet.as_manager()

    class Meta:
        verbose_name = 'Peça'
        verbose_name_plural = 'Peças'
        ordering = ['-featured', 'name']

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = generate_unique_slug(Product, self.name, self.pk)
        super().save(*args, **kwargs)

    def clean(self):
        if self.promo_price is not None:
            if self.price is None:
                raise ValidationError({
                    'promo_price': 'Defina o preço normal antes de cadastrar uma promoção.'
                })
            if self.promo_price >= self.price:
                raise ValidationError({
                    'promo_price': 'O preço promocional precisa ser menor que o preço normal.'
                })
        if (
            self.promo_starts_at and self.promo_ends_at
            and self.promo_ends_at <= self.promo_starts_at
        ):
            raise ValidationError({
                'promo_ends_at': 'O fim da promoção precisa ser depois do início.'
            })

    def get_absolute_url(self):
        return reverse('product_detail', kwargs={'slug': self.slug})

    def extra_images(self):
        return self.images.all()

    @property
    def is_new(self):
        return self.created_at and self.created_at >= timezone.now() - timedelta(days=14)

    @property
    def is_on_sale(self):
        return (
            self.promo_price is not None
            and self.price is not None
            and self.promo_price < self.price
            and (not self.promo_starts_at or self.promo_starts_at <= timezone.now())
            and (not self.promo_ends_at or self.promo_ends_at > timezone.now())
        )

    @property
    def current_price(self):
        """Preço que o cliente paga — o promocional quando há promoção válida."""
        return self.promo_price if self.is_on_sale else self.price

    @property
    def discount_percent(self):
        if not self.is_on_sale:
            return None
        return int(round((1 - self.promo_price / self.price) * 100))

    @property
    def variant_list(self):
        cache = getattr(self, '_variants_cache', None)
        return cache if cache is not None else list(self.variants.all())

    @property
    def available_quantity(self):
        """Unidades disponíveis; None quando o estoque é ilimitado.

        Havendo tamanhos, quem manda é o estoque deles.
        """
        variantes = self.variant_list
        if variantes:
            return sum(v.stock for v in variantes)
        return self.stock_quantity

    @property
    def is_out_of_stock(self):
        return self.available_quantity == 0

    @property
    def is_low_stock(self):
        qtd = self.available_quantity
        return qtd is not None and 0 < qtd <= 3

    @property
    def try_on_available(self):
        return bool(self.try_on_type and (self.try_on_image or self.image))


class ProductImage(models.Model):
    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name='images'
    )
    image = models.ImageField(upload_to='catalog/extra')
    description = models.CharField(max_length=100, blank=True, null=True)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        verbose_name = 'Foto da peça'
        verbose_name_plural = 'Fotos da peça'
        ordering = ['order']

    def __str__(self):
        return f'Image of {self.product.name} ({self.id})'


class ProductVariant(models.Model):
    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name='variants'
    )
    size = models.CharField(max_length=30)
    stock = models.PositiveIntegerField(default=0)

    class Meta:
        unique_together = ('product', 'size')
        ordering = ['size']
        verbose_name = 'Variante'
        verbose_name_plural = 'Variantes'

    def __str__(self):
        return f'{self.product.name} — {self.size}'


class Collection(models.Model):
    name = models.CharField(max_length=100)
    slug = models.SlugField(blank=True, unique=True)
    description = models.TextField(blank=True)
    image = models.ImageField(upload_to='collections/', blank=True, null=True)
    products = models.ManyToManyField(Product, blank=True, related_name='collections')
    featured = models.BooleanField(default=False)
    is_season = models.BooleanField(
        default=False,
        verbose_name='Coleção da estação',
        help_text='Exibe as peças desta coleção em destaque na página inicial. '
                  'Se marcar mais de uma, vale a primeira em ordem alfabética.',
    )
    season_label = models.CharField(
        max_length=60,
        blank=True,
        verbose_name='Rótulo da estação',
        help_text='Ex: "Coleção de Inverno". Se vazio, usa "Coleção da estação".',
    )

    class Meta:
        ordering = ['name']
        verbose_name = 'Coleção'
        verbose_name_plural = 'Coleções'

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = generate_unique_slug(Collection, self.name, self.pk)
        super().save(*args, **kwargs)

    def get_absolute_url(self):
        return reverse('collection_detail', kwargs={'slug': self.slug})


class Review(models.Model):
    RATING_CHOICES = [(i, i) for i in range(1, 6)]

    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name='reviews'
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='reviews'
    )
    rating = models.PositiveSmallIntegerField(choices=RATING_CHOICES)
    comment = models.TextField(blank=True)
    is_visible = models.BooleanField(default=True, verbose_name='Visível')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('product', 'user')
        ordering = ['-created_at']
        verbose_name = 'Avaliação'
        verbose_name_plural = 'Avaliações'

    def __str__(self):
        return f'{self.user.username} — {self.product.name} ({self.rating}★)'
