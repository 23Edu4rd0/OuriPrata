# Decisões do projeto

Registro curto do que foi decidido, das alternativas e do motivo.

## Portfólio que vira loja

O site nasce como portfólio (vitrine + WhatsApp). A venda online só liga quando
a dona da loja ativa a chave **e** tudo abaixo está verdadeiro: forma de
pagamento válida, dados legais (nome e CPF/CNPJ, exigidos pelo Decreto
7.962/2013), entrega cadastrada, e-mail de contato e verificação em duas etapas.
A condição é recalculada a cada acesso: se a chave Pix for apagada, o site volta
sozinho a ser portfólio em vez de vender sem ter como receber.

## Pagamento

- **Pix direto**: gera o QR Code padrão do Banco Central com a chave cadastrada.
  Não tem taxa nem intermediário; a confirmação é manual no painel.
- **Mercado Pago (opcional)**: cartão, boleto e Pix com confirmação automática,
  sempre na página deles. **Nenhum dado de cartão passa pelo nosso servidor.**
- Descartado: formulário de cartão próprio (exigiria certificação PCI).

## Preço nunca vem do navegador

O carrinho fica no navegador e guarda apenas peça, tamanho e quantidade como
fonte. Preço, desconto, frete e estoque são recalculados no servidor
(`loja/precos.py`) e o pedido é gravado numa transação com trava de estoque.

## Painel próprio em vez do admin do Django

O admin do Django expõe tabelas; quem cuida da loja pensa em tarefas. O painel
(`/painel/`) é organizado por tarefa, em português. O admin técnico (`/admin/`)
continua existindo só para superusuários e passa pelas mesmas proteções.

## Dados sensíveis

- Trocar chave Pix, tokens ou e-mail de envio pede senha (e código de 2 etapas)
  de novo: é o golpe mais provável — alguém com a sessão aberta trocar o destino
  do dinheiro. A troca fica no histórico e gera aviso por e-mail.
- Tokens e senhas ficam cifrados no banco (Fernet) e nunca voltam para a tela.

## Provador virtual

A foto fica no aparelho do cliente e a montagem é feita no navegador. Há também
modelos ilustrados para quem não quer usar foto. Posicionamento é por arraste;
rastreamento automático de mão/rosto foi descartado por peso (~10 MB) e ganho
incerto em peças pequenas.

## Busca

Feita em Python sobre o catálogo publicado: ignora acento, entende plural,
sinônimos, erro de digitação e faixa de preço ("anel até 200"). Funciona igual em
SQLite e Postgres. Serve bem até alguns milhares de peças; acima disso, migrar
para a busca textual do Postgres.

## Assistente

Com chave da Anthropic, usa Claude com ferramentas que consultam só dados
públicos da loja. Sem chave, responde com a busca e as perguntas frequentes. Não
tem acesso a pedidos nem a clientes, então não há o que vazar por ele.

## Visual

As decisões de cor, letra, espaço e forma, com os sites comparados, estão em
`DESIGN.md`.
