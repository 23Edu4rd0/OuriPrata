# Situação

**Fase:** Entrega da vitrine medida (28/12/2026)

- [x] Descoberta do projeto existente
- [x] `lancamento`: opção B aprovada, ADR-001 aceito
- [x] `lancamento`: construída; 73 testes passam em SQLite e Postgres
- [x] `lancamento`: backup restaurado de SQLite para Postgres, com fotos
- [ ] `lancamento`: README e decisões de sde, qa, security e devops
- [ ] `lancamento`: publicar. O pedido agora é Cloudflare no plano grátis

**Hospedagem:** o Django não cabe no plano grátis da Cloudflare (10 ms de CPU por requisição; a página
inicial gasta 19 ms e conferir uma senha, 171 ms). Contêiner exige o plano pago.

**Aguardando:** escolha entre vitrine na Cloudflare com o painel em outro serviço grátis, ou só vitrine.
