-- Conteúdo inicial. Depois disto, tudo é editado no painel.
INSERT INTO `site_config` (`id`) VALUES (1);
--> statement-breakpoint
INSERT INTO `home_sections` (`key`, `title`, `subtitle`, `sort_order`) VALUES
('vantagens', '', '', 10),
('categorias', 'Compre por categoria', '', 20),
('lancamentos', 'Lançamentos', 'As peças que acabaram de chegar.', 30),
('promocoes', 'Promoções', 'Preços especiais por tempo limitado.', 40),
('estacao', 'Coleção da estação', '', 50),
('provador', 'Veja em você antes de escolher', 'Experimente anéis, brincos e colares na tela, com uma foto sua ou em um dos nossos modelos.', 60),
('destaques', 'Peças em destaque', 'Uma seleção da casa.', 70),
('colecoes', 'Coleções', 'Peças que conversam entre si.', 80),
('depoimentos', 'Quem usa, aprova', '', 90),
('consulta', 'Uma joia criada para você', 'Conte sua ideia: o metal, a ocasião, a história que quer guardar. Desenhamos uma peça do zero, com você acompanhando cada etapa.', 100),
('perguntas', 'Perguntas frequentes', '', 110);
--> statement-breakpoint
-- Promessas que a loja precisa confirmar antes ficam escondidas.
INSERT INTO `benefits` (`place`, `text`, `icon`, `is_active`, `sort_order`) VALUES
('home', 'À prova d''água', 'water', 0, 0),
('home', 'Hipoalergênico', 'heart', 0, 10),
('home', 'Alta durabilidade', 'gem', 1, 20),
('home', 'Banho de ouro 18k', 'stars', 1, 30),
('home', 'Design exclusivo', 'palette', 1, 40),
('peca', 'Garantia de 90 dias', 'shield-check', 0, 50),
('peca', 'Envio para todo o Brasil', 'truck', 1, 60),
('peca', 'Troca em até 7 dias', 'arrow-repeat', 1, 70);
--> statement-breakpoint
-- Exemplos: só publique depoimento real e autorizado.
INSERT INTO `testimonials` (`name`, `city`, `text`, `is_active`, `sort_order`) VALUES
('Ana Beatriz M.', 'São Paulo, SP', 'Comprei um anel de prata para presentear e a qualidade superou todas as expectativas. O acabamento é impecável e a embalagem chegou lindíssima. Com certeza voltarei a comprar.', 0, 0),
('Camila R.', 'Belo Horizonte, MG', 'Uso o colar de ouro todos os dias, há mais de um ano, e ele continua perfeito. É raro encontrar uma joia com esse nível de cuidado no design e na durabilidade. Vale cada centavo.', 0, 10),
('Fernanda L.', 'Rio de Janeiro, RJ', 'Pedi uma consulta personalizada e fiquei impressionada com a atenção aos detalhes. A peça ficou exatamente como eu imaginava. O atendimento foi excepcional do início ao fim.', 0, 20);
--> statement-breakpoint
INSERT INTO `faqs` (`question`, `answer`, `sort_order`) VALUES
('Como descubro o tamanho do meu anel?', 'Meça o diâmetro interno de um anel que já serve em você, ou passe um barbante em volta do dedo e meça o comprimento. Mande a medida pelo WhatsApp que indicamos o número certo.', 0),
('Como cuidar das minhas joias?', 'Guarde cada peça separada e longe de umidade. Evite contato com perfume, cloro e produtos de limpeza. Para limpar, use uma flanela macia e seca.', 10),
('A prata escurece?', 'Sim, é uma reação natural da prata com o ar e a pele, e não é defeito. Uma flanela própria para prata devolve o brilho.', 20),
('Vocês fazem peças sob medida?', 'Fazemos. Preencha a consulta personalizada contando sua ideia e respondemos com as possibilidades, o prazo e o orçamento.', 30),
('Posso trocar ou devolver?', 'Compras feitas pela internet podem ser devolvidas em até 7 dias depois do recebimento. Veja os detalhes na página de trocas e devoluções.', 40);
--> statement-breakpoint
INSERT INTO `pages` (`slug`, `title`, `subtitle`, `body`) VALUES
('sobre', 'A beleza mora na calmaria', 'Um convite para notar a sutileza nos pequenos detalhes.', 'Acreditamos que as coisas que escolhemos carregar junto ao corpo dizem muito sobre o ritmo que desejamos para os nossos dias. Em um mundo que se move rápido demais, a OuriPrata nasce como uma busca por espaço, silêncio e intenção.

Para nós, o design é uma forma de afeto. Traços puros de prata e o calor discreto do ouro desenhados não para ostentar, mas para se fundirem à sua rotina de forma orgânica, quase invisível, mas profundamente presente.

Não nos interessam as tendências passageiras. Criamos pensando em rituais, na poesia do cotidiano e em objetos que ganham vida própria à medida que acompanham as suas próprias histórias e atravessam gerações.

## Do que são feitas
- **Materiais nobres:** prata 925 e ouro 18k trabalhados com precisão artesanal.
- **Feito com intenção:** cada peça nasce de um cuidado que vai muito além da forma.
- **Para durar gerações:** design atemporal que acompanha histórias ao longo do tempo.'),
('privacidade', 'Política de privacidade', 'O que coletamos, por que e como você controla.', 'Esta política explica como usamos seus dados pessoais, conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018).

## O que coletamos
- **Mensagens:** nome, contato e o que você escreve nos formulários de contato e de joia sob medida.

O site não tem cadastro de cliente e não recebe pagamento. A compra é combinada pelo WhatsApp, que tem a própria política de privacidade.

## Para que usamos
- Responder às suas mensagens e combinar seu pedido.
- Cumprir obrigações legais.
- Proteger o site contra abuso.

## Com quem compartilhamos
Somente com quem é necessário para o site funcionar: a Cloudflare, que hospeda as páginas e os dados. Não vendemos seus dados.

## Assistente do site
As respostas são automáticas e saem do próprio site. As perguntas não ficam guardadas.

## Provador virtual
A foto usada no provador fica só no seu aparelho. Ela não é enviada para nós.

## Cookies
Quem só visita não recebe cookies nossos; a equipe da loja recebe um, para entrar no painel. A lista de interesse e os favoritos ficam guardados no seu navegador.

Contamos quantas visitas e quantos cliques no WhatsApp cada peça recebe. É só uma soma por dia: não guardamos quem visitou.

## Seus direitos
Você pode pedir acesso, correção ou exclusão dos seus dados a qualquer momento pelos canais de contato.'),
('termos', 'Termos de uso', 'Regras para usar o site.', 'Ao usar este site, você concorda com os termos abaixo.

## Conteúdo
Imagens, textos e descrições pertencem à OuriPrata e não podem ser reproduzidos sem autorização.

## Imagens e informações
Procuramos manter tudo atualizado e preciso. As cores podem variar um pouco conforme a iluminação da foto e a sua tela. O provador virtual é uma simulação: tamanho e caimento podem ser diferentes na peça real.

## Preços e pedidos
O site funciona como catálogo. A compra, o pagamento e o envio são combinados pelo WhatsApp ou pessoalmente, e valem as condições acertadas na conversa.

## Promoções
Valem no período e nas condições informadas, enquanto houver estoque.

## Assistente
As respostas do assistente são automáticas e podem conter erros. Valem as informações da página da peça e da conversa com a loja.'),
('trocas', 'Trocas e devoluções', 'Seus direitos e como pedir.', '## Arrependimento
Comprou pela internet e mudou de ideia? Você tem **7 dias corridos** depois do recebimento para devolver, sem precisar explicar o motivo, conforme o artigo 49 do Código de Defesa do Consumidor. Devolvemos o valor pago, incluindo o frete.

## Defeito
Para joias, o prazo legal para reclamar de defeito é de **90 dias**. Fale conosco com fotos da peça e a data da compra.

## Peças sob medida
Peças feitas ou gravadas especialmente para você são combinadas caso a caso antes da produção.

## Como pedir
- Entre em contato pelo WhatsApp ou pela página de contato.
- Envie a peça sem uso e, se possível, na embalagem original.
- Depois de recebermos, o reembolso sai pela mesma forma de pagamento.');
