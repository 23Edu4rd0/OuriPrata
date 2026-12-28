# ADR-001: Vitrine medida, sem serviços novos

**Status:** Accepted
**Date:** 2026-12-28
**Feature:** lancamento

## Contexto
A opção B do lançamento foi aprovada. Uma loja pequena, sem pessoa técnica no dia a dia, num contêiner com
Postgres e um disco. O site precisa contar visitas e cliques no WhatsApp, não travar com serviço externo
lento e não perder dados.

## Decisão
1. **Contagem própria e agregada.** O navegador avisa o servidor; o banco soma por dia, peça e origem
   (`DailyCount`). Não se guarda pessoa, IP, horário nem cookie. A mesma aba conta cada peça uma vez.
2. **Servidor com threads.** `gthread`, 2 processos com 8 threads: uma chamada lenta ocupa uma thread, não
   o site.
3. **Verificação de saúde** em `/saude/`, respondida antes da checagem de domínio e de HTTPS, porque o
   Railway usa um domínio próprio para isso. Confere também o banco.
4. **Backup baixado pelo painel**, com banco e fotos num zip, e comando de restauração testado. O painel
   cobra quando o último passa de 7 dias.

## Alternativas
| Alternativa | A favor | Contra | Por que não |
| --- | --- | --- | --- |
| Google Analytics | Pronto, completo | Cookies, aviso de consentimento, dados para terceiros, exige abrir a CSP | A loja precisa de três números |
| Contar no servidor, na página da peça | Não depende de JavaScript | Conta robôs e prévias de link do WhatsApp | Inflaria as visitas |
| Fila com processo separado (Celery/Redis) | Tira as chamadas da requisição | Mais dois serviços para pagar e cuidar | Threads bastam neste volume |
| Só o backup do Railway | Automático | Exige plano Pro; restaura só no mesmo projeto; some junto com o volume | Vale como camada extra |
| Envio automático para outro armazenamento | Não depende de lembrar | Mais uma conta, chaves e agendador | Próximo passo se o backup manual falhar |

## Consequências
- **Bom:** nenhum serviço novo, nenhum dado pessoal novo, painel com o número que decide a venda online.
- **Ruim:** o backup depende de alguém baixar. Quem bloqueia JavaScript não é contado.
- **Riscos:** o zip tem dados de clientes: só o dono baixa, com senha e código. Chaves de serviços
  saem em branco e a segunda etapa fica de fora: as duas são cadastradas de novo depois de restaurar.

## Dependências
O volume único impede mais de uma cópia do site. Se isso for necessário, as fotos precisam sair do disco.
