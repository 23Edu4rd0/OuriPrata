# Operação da loja: riscos encontrados [DISCOVERED]

Nenhuma solução foi decidida. Esta página só registra o que o código faz hoje.

1. **O site para quando um serviço externo demora.** `gunicorn --workers 2` usa processos que atendem um
   pedido por vez. IA (12 s), Mercado Pago (10 s) e SMTP (10 s) rodam dentro da requisição, e as fotos
   passam pelos mesmos processos. Medido em 28/12/2026, com duas chamadas simuladas de 8 s: a página
   inicial levou 8,4 s; com `--threads 8`, 0,02 s.
2. **E-mail que falha se perde.** `loja/emails.py` registra no log e não tenta de novo.
3. **O cancelamento por prazo depende de visita** ao carrinho, à finalização ou ao painel. Se a última
   unidade ficar reservada, ela aparece esgotada até alguém abrir uma dessas telas.
4. **Pedido do Mercado Pago vence sem consultar o Mercado Pago.** Se o aviso falhar ou o boleto compensar
   depois do prazo (padrão de 24 h), o pedido é cancelado. O pagamento posterior é aceito, mas a peça pode
   já ter sido vendida; o painel sinaliza.
5. **Um disco só.** As fotos ficam num volume de um contêiner: não dá para ter duas cópias do site.
