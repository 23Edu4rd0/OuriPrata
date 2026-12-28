# OuriPrata

Site de joalheria: vitrine com busca, provador virtual, assistente, promoções e pedido pelo
WhatsApp, mais um painel para a loja mudar tudo sem mexer em código. Roda inteiro no plano grátis
da Cloudflare, em TypeScript.

O projeto Django que veio antes continua no repositório só como referência para a venda online, que
ainda não foi refeita ([docs/django.md](docs/django.md)). Ele não é publicado.

## Para quem cuida da loja

O painel fica em `/painel/`. O acesso é criado por um link que o dono envia em **Equipe**.

| Quero… | Tela |
| --- | --- |
| Cadastrar peça, preço, promoção, tamanhos e fotos | Peças |
| Ver quais peças geram conversa e de onde vêm as visitas | Resultados |
| Trocar cores, letras, logotipo, banner e faixa de aviso | Aparência |
| Escolher e ordenar o que aparece na capa | Página inicial |
| Mudar WhatsApp, Instagram, endereço e dados legais | Contato e dados |
| Esconder preços, ligar ou desligar assistente e provador | Preços e recursos |
| Editar Sobre, privacidade, termos e trocas | Páginas |
| Dar acesso a outra pessoa, ou senha nova a quem esqueceu | Equipe |
| Guardar uma cópia de tudo | Backup |

Na bio do Instagram, use o endereço com `/?utm_source=instagram` (está pronto em Resultados).

## Para quem desenvolve

Precisa do Node 22. O arquivo `.dev.vars` guarda o segredo local e não vai para o Git.

```bash
npm ci
```

```bash
echo "SEGREDO=$(openssl rand -hex 32)" > .dev.vars
```

```bash
npm run dev
```

Com o site no ar em `http://localhost:8787`, crie o primeiro acesso:

```bash
npm run convite
```

Antes de publicar:

```bash
npm run tipos && npm test
```

| Pasta | O que tem |
| --- | --- |
| `src/rotas/` | Vitrine, entrada da equipe |
| `src/painel/` | Painel. `campos.ts` lista tudo que dá para editar |
| `src/views/` | O HTML das páginas |
| `src/comum/` | Busca, preços, senhas, sessões, fotos e contagem de visitas |
| `src/db/`, `migrations/` | Tabelas (Drizzle). Depois de mudar: `npm run banco:migrar` |
| `static/`, `estilos/` | JavaScript, imagens e CSS do navegador |
| `testes/` | Testes, com o banco e as fotos da Cloudflare simulados no computador |
| `DESIGN.md` | Cores, letras, espaços e componentes |
| `.10x/adrs/` | O que foi decidido e por quê |

### Publicar

Na primeira vez, entre na conta (`npx wrangler login`), crie o banco e o espaço das fotos e copie os
dois códigos para `wrangler.jsonc`:

```bash
npx wrangler d1 create ouriprata
```

```bash
npx wrangler kv namespace create FOTOS
```

Publique, grave o segredo e crie o link do primeiro dono:

```bash
npm run publicar
```

```bash
openssl rand -hex 32 | npx wrangler secret put SEGREDO
```

```bash
npm run convite -- https://endereco-do-site
```

Depois, `npm run publicar` basta. **Não troque o `SEGREDO`:** as senhas e a verificação em duas etapas
de todos deixam de funcionar, e cada pessoa precisa de um link novo.

Para desfazer uma publicação ruim, `npx wrangler rollback`. Para voltar só o banco a um momento dos
últimos 7 dias, `npx wrangler d1 time-travel restore ouriprata --timestamp=2026-12-28T12:00:00Z`.

### Restaurar um backup

Descompacte o arquivo baixado no painel. O comando **troca** peças, textos e mensagens atuais pelos do
backup; as contas da equipe não mudam. Teste antes com `--local`.

```bash
node scripts/restaurar.mjs pasta-do-backup --remote
```

### Ninguém consegue entrar

Quem tem acesso à conta da Cloudflare cria um link de dono novo com `npm run convite`, como acima.

### Limites do plano grátis

100 mil pedidos por dia, 10 ms de processador por pedido, 1 GB de fotos e mil fotos enviadas por dia
(cada foto conta como duas). Passando do limite, o site mostra erro até o dia seguinte; não há cobrança.
