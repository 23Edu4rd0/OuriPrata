# Arquitetura [DISCOVERED]

Áreas ativas: `operacao-da-loja` — o que acontece quando algo externo falha ou demora (em análise).

| Módulo | Dono de | Depende de |
| --- | --- | --- |
| `catalogo` | Peças, coleções, busca, vitrine | `loja`, `accounts` |
| `loja` | Configuração, preço, cupom, pedido, pagamento, e-mail, limites | `catalogo` |
| `painel` | Telas da administração | `loja`, `catalogo` |
| `assistente` | Respostas, com ou sem IA | `loja`, `catalogo` |
| `accounts` | Contas, favoritos, histórico | `loja`, `catalogo` |

Princípios já seguidos no código:
- Preço e estoque só são decididos no servidor, em transação com trava (`loja/pedidos.py`).
- `mudar_situacao` muda a situação do pedido; a exceção é o pagamento aprovado depois do cancelamento.
- O estado do pagamento vem da API do Mercado Pago, nunca do corpo do aviso.
- `catalogo` e `loja` dependem um do outro. Aceitável neste tamanho.

Área ativa desde 28/12/2026: `typescript-na-cloudflare`. O que está acima descreve o Django, que ficou como referência.
