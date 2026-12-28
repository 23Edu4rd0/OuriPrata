# OuriPrata

Site de joalheria em Django. Começa como **portfólio** (vitrine e WhatsApp) e vira **loja** quando
quem cuida dela cadastra a conta de recebimento e liga as vendas no painel, sem mexer em código.

## Para quem cuida da loja

Entre em `/conta/entrar/` e o painel abre em `/painel/`.

| Quero… | Tela |
| --- | --- |
| Cadastrar peça, preço, promoção, tamanhos e fotos | Peças |
| Trocar cores, letras, logotipo, banner e faixa de aviso | Aparência |
| Escolher e ordenar o que aparece na capa | Página inicial |
| Mudar WhatsApp, endereço, redes e dados legais | Contato e dados |
| Criar cupom | Cupons |
| Editar Sobre, privacidade, termos e trocas | Páginas |
| Ligar a inteligência artificial do assistente | Assistente e provador |
| Dar acesso a outra pessoa | Equipe |

### Começar a vender

1. **Segurança**: ative a verificação em duas etapas e guarde os códigos de reserva.
2. **Pagamentos**: cadastre a chave Pix e, se quiser cartão e boleto, o Mercado Pago.
3. **Contato e dados**: preencha nome ou razão social, CNPJ/CPF, e-mail, WhatsApp e endereço.
4. **Entregas**: crie pelo menos uma forma de entrega. O valor é fixo, por estado; não há cálculo
   automático dos Correios.
5. **E-mail**: configure o envio, para os avisos de pedido chegarem.
6. **Vendas**: ligue a venda online e faça um pedido de teste.

No Pix direto, confira o valor **no extrato do banco** antes de confirmar o pedido. Comprovante
enviado por mensagem pode ser falso.

## Para quem desenvolve

```bash
poetry install
cp .env.example .env
poetry run python manage.py migrate
poetry run python manage.py createsuperuser
poetry run python manage.py runserver
```

O CSS compilado fica no repositório porque o Railway não tem Node. Depois de mudar classes:

```bash
cd theme/static_src && npm ci && npm run build
```

Testes e estilo:

```bash
poetry run python manage.py test tests
poetry run ruff check .
```

| Pasta | O que tem |
| --- | --- |
| `catalogo/` | Peças, coleções, busca e vitrine |
| `loja/` | Configuração, preços, cupons, pedidos, Pix, Mercado Pago e segurança |
| `painel/` | Telas de administração |
| `assistente/` | Assistente, com IA ou no modo básico |
| `accounts/` | Contas, favoritos e histórico |
| `docs/decisoes.md` | O que foi decidido e por quê |
| `DESIGN.md` | Cores, letras, espaços e componentes |

### Publicar

O deploy é no Railway (`deploy-railway.sh`). As variáveis estão explicadas em `.env.example`. Com
domínio próprio, defina `SITE_URL`, `ALLOWED_HOSTS` e `CSRF_TRUSTED_ORIGINS`. Defina também
`FIELD_ENCRYPTION_KEY` antes de cadastrar tokens: trocá-la depois obriga a recadastrá-los.

### Perdi o celular e os códigos de reserva

Com acesso ao servidor, remova a segunda etapa da conta e ative de novo pelo painel. Enquanto
nenhum dono tiver a verificação ativa, a venda online fica fechada.

```bash
python manage.py shell -c "from django.contrib.auth.models import User; from django_otp import devices_for_user; [d.delete() for d in devices_for_user(User.objects.get(username='USUARIO'))]"
```
