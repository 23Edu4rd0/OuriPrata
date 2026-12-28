# Lançamento

**Situação:** proposta, aguardando aprovação. Prioridade P0.

## Problema
A OuriPrata vende por WhatsApp e Instagram (confirmado em 28/12/2026). Hoje não há site funcionando nos
endereços conhecidos, então quem se interessa por uma peça depende de foto solta e de pergunta por mensagem.
*Hipótese a validar:* boa parte das conversas gasta tempo com preço, tamanho e disponibilidade.

## Para quem
1. Cliente que vem do Instagram, no celular, e quer ver peça, preço e tamanho antes de chamar.
2. Pessoa que cuida da loja, não programa e atende pelo WhatsApp.

## Opções
| | A. Só publicar | B. Vitrine medida (recomendada) | C. Loja completa |
| --- | --- | --- | --- |
| Entra | Site atual no ar, com peças reais | A + WhatsApp como ação principal + contagem de contatos + base segura | B + Pix, cartão, frete e textos legais revisados |
| Fica de fora | Medição | Venda online | — |
| Risco | Não saber se funciona | Pouco | Lidar com dinheiro antes de saber se há demanda |

## Escopo da opção B
**P0, sem isto não lança**
- Site no Railway com domínio próprio e dados reais de contato, WhatsApp e Instagram.
- Pelo menos 20 peças reais, com foto, preço e tamanhos.
- Na página da peça, em modo portfólio, o botão principal chama no WhatsApp; a lista de interesse vem depois.
- O painel mostra, por peça e por origem, visitas e cliques no WhatsApp, sem identificar a pessoa.
- Servidor que não trava com serviço lento; backup de banco e fotos com restauração testada.
- Depoimentos, garantia, "à prova d'água" e "hipoalergênico" confirmados ou retirados.

**P1, logo depois**
- Buscas sem resultado no painel.
- Testes automáticos a cada envio e alerta quando o site cair.

**P2, antes de abrir a venda online**
- Riscos 2 a 4 de `decisions/architect/operacao-da-loja.md`.
- Teste real de Pix, Mercado Pago e e-mail; revisão jurídica dos textos.

**Fora por enquanto:** assistente com IA paga (o modo básico continua), loja dentro do Instagram, cálculo dos
Correios e funções novas no provador.

## Histórias
- Como cliente do Instagram, quero abrir a peça e ver preço e tamanhos, para chamar já decidido.
- Como cliente, quero que a mensagem já diga qual é a peça, para não precisar explicar. *(já existe)*
- Como quem cuida da loja, quero saber quais peças geram conversa, para escolher o que divulgar.

## Como saber se deu certo, em 30 dias
Metas iniciais, sem histórico para comparar; ajustar após as duas primeiras semanas.
- 20 peças reais publicadas sem ajuda de quem programa.
- De cada 100 visitas a páginas de peça, ao menos 5 cliques no WhatsApp.
- Ao menos 5 vendas fechadas que começaram no site. É o sinal para abrir a venda online.

O clique não prova que a conversa aconteceu; a venda é anotada por quem atende.

## Riscos
- Faltarem fotos boas: começar pelas 20 peças mais pedidas.
- Pouca visita: o link precisa estar na bio e nos stories; o site não atrai gente sozinho.
