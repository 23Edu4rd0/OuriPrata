# Design da OuriPrata

Joalheria de ouro e prata que é vitrine e loja. **Direção: vitrine clara, com a peça como única coisa
que brilha.** Fundo marfim, faixas prata, cantos quase retos, tinta escura nas ações e ouro só em
detalhes.

Os valores ficam em `theme/static_src/tailwind.config.js`, `theme/static_src/src/styles.css` e
`loja/tema.py`. Nas telas, use os nomes; nunca um valor solto.

## De onde veio

Já eram da marca: Cormorant Garamond com Inter, marfim, ouro e marrom-tinta.
Em 28/12/2026 comparamos as páginas iniciais (no computador) de seis joalherias:

| Site | O que se vê |
| --- | --- |
| Mejuri | Branco e cinzas neutros, texto preto, cantos retos, sem serifa |
| Catbird | Fundo `#f9f7f3`, texto `#2a2a2a`, título serifado, cantos de 2px |
| Missoma | Branco e bege, texto `#121212`, título com serifa leve |
| Vivara | Branco, Cormorant nos títulos, salmão só em ofertas e avisos |
| H.Stern | Branco e cinza, botões retos, letra própria |
| Aurate | Bege `#efeae6`, verde-escuro nas ações, cantos retos |

Padrão comum: fundo neutro, texto quase preto, foto grande, cantos retos e cor forte só em campanha.
Dourado não é cor de botão em nenhuma. O que nos separa delas é o par **marfim (ouro) e prata**, que
vem do nome.

## Cor

Valores da paleta padrão, Marfim e ouro. O painel oferece outras três com os mesmos papéis.

| Nome | Valor | Papel |
| --- | --- | --- |
| `cream-50` | `#fdfaf5` | Fundo da página |
| `cream-100` | `#f7f2ea` | Seção alternada e fundo do painel |
| `white` | `#ffffff` | Cartões, campos e botão sobre foto escura |
| `prata-100` | `#eef0f2` | Faixas e fundo de foto; igual em todas as paletas |
| `prata-200` | `#dde1e5` | Fim do degradê quando a categoria não tem foto |
| `ink` | `#241a13` | Títulos, botão principal e rodapé |
| `ink/75` | — | Texto corrido; `ink/65` é o mínimo para texto pequeno |
| `ink/10`, `ink/25` | — | Divisórias; borda de campo e de botão |
| `gold-700` | `#846921` | Links, selo de desconto, ícones, passar o mouse no botão |
| `gold-600` | calculado | Foco do teclado, estrelas e números grandes; nunca texto pequeno |
| `gold-500` | `#b8922e` | Base da paleta; nunca em texto |
| `whatsapp` | `#128C4A` | Só o botão do WhatsApp |

Sucesso, aviso e erro usam `emerald`, `amber` e `red`, sempre com texto junto, nunca só a cor.
`gold-700` é escurecido até passar de 4,5:1, inclusive quando a loja escolhe cor própria.
Não há modo escuro: as fotos de joia pedem fundo claro.

## Tipografia

Títulos em Cormorant Garamond 500 (trocável no painel); o resto em Inter 400, 500 e 600.

| Nome | Tamanho / linha | Uso |
| --- | --- | --- |
| `display` | 46 a 76px / 1,02 | Só o banner |
| `t1` | 38 a 50px / 1,08 | Título da página |
| `t2` | 32 a 42px / 1,12 | Título de seção |
| `t3` | 24px / 1,2 | Título de cartão |
| `lg` | 18 / 28px | Abertura de texto |
| `base` | 16 / 26px | Texto e campos |
| `sm` | 15 / 22px | Botões, menus e dados da peça |
| `xs` | 12 / 16px | Selos e ajuda de campo |

Texto corrido até 60 caracteres por linha. Sem caixa-alta espaçada e sem rótulo acima de cada título.

## Espaço

Escala de 4px do Tailwind. Seção: 56px no celular e 80px no computador (`op-section`). Largura máxima
de 1320px, com margens de 16, 24 e 40px (`op-container`). Alinhado à esquerda; centralizar só em tela
vazia ou confirmação.

## Forma e profundidade

- `controle`, 2px: botões, campos, selos e filtros.
- `painel`, 4px: cartões, fotos e janelas.
- `full`: só o que é redondo, como botão de ícone, contador e botões flutuantes.
- Sombra `soft`: só no que flutua sobre a página. Cartão usa borda.

## Componentes

- **Botão principal** (`op-btn--primary`): tinta com letra branca; ouro ao passar o mouse. Um por área.
- **Secundário** (`op-btn--ghost`): contorno. **Sobre foto escura** (`op-btn--light`): branco.
- **Perigo** (`op-btn--danger`): cancelar e excluir. **Discreto** (`op-link`): sublinhado.
- Botões têm 48px de altura (40px na versão `op-btn--sm`); desativado fica com 45% de opacidade.
- **Foco**: contorno de 2px em `gold-600`, sempre visível.
- **Campo** (`op-field`): rótulo sempre à vista, ajuda embaixo, erro em texto.
- **Cartão de peça**: foto, nome, material e preço, sem moldura nem sombra.
- **Topo**: marca, menu, busca e ícones. **Rodapé**: fundo tinta, em colunas.

## Imagens e ícones

- Peça: foto quadrada ou 4:5, fundo claro e liso, luz lateral, sem texto por cima.
- Banner: foto escura e horizontal, com área livre à esquerda para o título.
- Categoria sem foto mostra a inicial sobre prata.
- Ícones só do Bootstrap Icons. Sem emoji.
- Movimento curto (até 0,3s) e desligado para quem pede menos animação.
