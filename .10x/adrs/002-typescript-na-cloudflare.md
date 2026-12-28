# ADR-002: vitrine em TypeScript, inteira no plano grátis da Cloudflare

**Status:** Aceito · **Data:** 28/12/2026 · **Funcionalidade:** lancamento
**Substitui em parte:** ADR-001 (hospedagem e forma do backup; o escopo da vitrine medida continua)

## Contexto
O pedido é hospedar na Cloudflare sem pagar. O plano grátis dá 10 ms de CPU por requisição, e o Django gasta
19 ms na página inicial e 171 ms para conferir uma senha. Foi pedida a troca da stack para TypeScript, com
Drizzle como ORM.

## Decisão
- **Workers + Hono**, HTML montado no servidor com JSX. O CSS, as fontes e os scripts atuais são reaproveitados.
- **D1 (SQLite) com Drizzle.** Dinheiro em centavos inteiros e datas em segundos. Várias escritas que
  dependem uma da outra vão num `batch`, que é atômico (o D1 não tem transação interativa).
- **Fotos no Workers KV**, não no R2: o R2 pede cartão cadastrado até para o uso grátis. O acesso fica só em
  `src/comum/fotos.ts`, para trocar de lugar sem mexer no resto. O navegador reduz e converte a foto; o servidor
  confere tipo e tamanho.
- **Senha derivada no navegador** (PBKDF2, 600 mil voltas). O servidor guarda só um HMAC com chave secreta do
  resultado. Segundo fator por aplicativo autenticador.
- **Busca com índice pronto**, calculado ao salvar a peça.
- **Backup montado no navegador** (dados em JSON e fotos num zip); restauração por script.

## Alternativas
| Opção | Por que não |
|---|---|
| Django em contêiner na Cloudflare | Exige plano pago |
| Vitrine estática e painel em outro serviço | Dois sistemas para cuidar, e o painel grátis dorme |
| Next.js | Mais CPU e mais peso para páginas que quase não têm interação |
| Prisma | Cerca de 880 KB a mais no Worker; Drizzle soma 19 KB |

## Consequências
- Custo zero até uns 4 mil visitantes novos por dia (100 mil requisições; cada foto conta uma).
- Entrar no painel exige JavaScript ligado.
- Venda online, contas de cliente, avaliações e IA ficam para a segunda fase. O Django continua no
  repositório até lá, como referência; não é publicado.
- Foto trocada continua guardada no KV. Com 1 GB, isso só pesa depois de milhares de trocas.
