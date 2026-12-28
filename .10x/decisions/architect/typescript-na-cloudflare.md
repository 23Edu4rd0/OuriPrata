# TypeScript na Cloudflare

Decisão e alternativas em `adrs/002-typescript-na-cloudflare.md`.

| Parte | Dona de |
| --- | --- |
| `src/index.tsx` | Origem dos formulários, cabeçalhos de segurança, sessão, fotos |
| `src/rotas/` | Páginas públicas e entrada da equipe |
| `src/painel/` | Administração; `campos.ts` define telas, conferência e gravação |
| `src/comum/` | Regras sem HTML. Não importa de `rotas`, `painel` nem `views` |

- Trabalho pesado fica no navegador: derivar a senha, reduzir foto, tirar fundo, montar o `.zip`.
- A busca lê o índice pronto de `products.search_index`. Quem muda nome de peça, categoria, material
  ou ocasião chama `reindexar`.
- Consultas em `db.batch` precisam de apelido nas colunas de mesmo nome: o D1 devolve objetos, e duas
  `name` viram uma só.
- Fotos nunca são trocadas no lugar: cada envio tem chave nova. As antigas ficam no KV.
