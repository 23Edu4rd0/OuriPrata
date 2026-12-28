# TypeScript na Cloudflare: publicação

Passos no README. Um Worker, um banco D1, um espaço KV e o segredo `SEGREDO`. Sem cartão.

- Voltar atrás: `wrangler rollback` para o código, Time Travel do D1 (7 dias) para os dados.
- Migração só acrescenta. Remover coluna fica para uma publicação depois, para o `rollback` funcionar.
- Acompanhar: erros e processador em Workers > ouriprata > Observability.
