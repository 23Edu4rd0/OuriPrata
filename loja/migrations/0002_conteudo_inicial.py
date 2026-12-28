"""Leva para o banco os textos que antes ficavam escritos nos templates.

Só cria o que ainda não existe; depois disso tudo é editado no painel.
"""

from django.db import migrations

SECOES = [
    ('vantagens', '', ''),
    ('categorias', 'Compre por categoria', ''),
    ('lancamentos', 'Lançamentos', 'As peças que acabaram de chegar.'),
    ('promocoes', 'Promoções', 'Preços especiais por tempo limitado.'),
    ('estacao', 'Coleção da estação', ''),
    ('provador', 'Veja em você antes de escolher',
     'Experimente anéis, brincos e colares na tela, com uma foto sua ou em um dos nossos modelos.'),
    ('destaques', 'Peças em destaque', 'Uma seleção da casa.'),
    ('colecoes', 'Coleções', 'Peças que conversam entre si.'),
    ('depoimentos', 'Quem usa, aprova', ''),
    ('consulta', 'Uma joia criada para você',
     'Conte sua ideia: o metal, a ocasião, a história que quer guardar. Desenhamos uma peça do '
     'zero, com você acompanhando cada etapa.'),
    ('perguntas', 'Perguntas frequentes', ''),
]

VANTAGENS = [
    ('home', "À prova d'água", 'water'), ('home', 'Hipoalergênico', 'heart'),
    ('home', 'Alta durabilidade', 'gem'), ('home', 'Banho de ouro 18k', 'stars'),
    ('home', 'Design exclusivo', 'palette'),
    ('peca', 'Garantia de 90 dias', 'shield-check'),
    ('peca', 'Envio para todo o Brasil', 'truck'),
    ('peca', 'Troca em até 7 dias', 'arrow-repeat'),
]

DEPOIMENTOS = [
    ('Ana Beatriz M.', 'São Paulo, SP',
     'Comprei um anel de prata para presentear e a qualidade superou todas as expectativas. O '
     'acabamento é impecável e a embalagem chegou lindíssima. Com certeza voltarei a comprar.'),
    ('Camila R.', 'Belo Horizonte, MG',
     'Uso o colar de ouro todos os dias, há mais de um ano, e ele continua perfeito. É raro '
     'encontrar uma joia com esse nível de cuidado no design e na durabilidade. Vale cada centavo.'),
    ('Fernanda L.', 'Rio de Janeiro, RJ',
     'Pedi uma consulta personalizada e fiquei impressionada com a atenção aos detalhes. A peça '
     'ficou exatamente como eu imaginava. O atendimento foi excepcional do início ao fim.'),
]

PERGUNTAS = [
    ('Como descubro o tamanho do meu anel?',
     'Meça o diâmetro interno de um anel que já serve em você, ou passe um barbante em volta do '
     'dedo e meça o comprimento. Mande a medida pelo WhatsApp que indicamos o número certo.'),
    ('Como cuidar das minhas joias?',
     'Guarde cada peça separada e longe de umidade. Evite contato com perfume, cloro e produtos '
     'de limpeza. Para limpar, use uma flanela macia e seca.'),
    ('A prata escurece?',
     'Sim, é uma reação natural da prata com o ar e a pele, e não é defeito. Uma flanela própria '
     'para prata devolve o brilho.'),
    ('Vocês fazem peças sob medida?',
     'Fazemos. Preencha a consulta personalizada contando sua ideia e respondemos com as '
     'possibilidades, o prazo e o orçamento.'),
    ('Posso trocar ou devolver?',
     'Compras feitas pela internet podem ser devolvidas em até 7 dias depois do recebimento. '
     'Veja os detalhes na página de trocas e devoluções.'),
]

PAGINAS = [
    ('sobre', 'A beleza mora na calmaria', 'Um convite para notar a sutileza nos pequenos detalhes.',
     """Acreditamos que as coisas que escolhemos carregar junto ao corpo dizem muito sobre o ritmo que desejamos para os nossos dias. Em um mundo que se move rápido demais, a OuriPrata nasce como uma busca por espaço, silêncio e intenção.

Para nós, o design é uma forma de afeto. Traços puros de prata e o calor discreto do ouro desenhados não para ostentar, mas para se fundirem à sua rotina de forma orgânica, quase invisível, mas profundamente presente.

Não nos interessam as tendências passageiras. Criamos pensando em rituais, na poesia do cotidiano e em objetos que ganham vida própria à medida que acompanham as suas próprias histórias e atravessam gerações.

## Do que são feitas
- **Materiais nobres:** prata 925 e ouro 18k trabalhados com precisão artesanal.
- **Feito com intenção:** cada peça nasce de um cuidado que vai muito além da forma.
- **Para durar gerações:** design atemporal que acompanha histórias ao longo do tempo."""),
    ('privacidade', 'Política de privacidade', 'O que coletamos, por que e como você controla.',
     """Esta política explica como usamos seus dados pessoais, conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018).

## O que coletamos
- **Conta:** nome, e-mail e senha (guardada de forma que nem nós conseguimos ler).
- **Pedidos:** nome, e-mail, celular, endereço de entrega e, se você informar, CPF.
- **Mensagens:** o que você escreve nos formulários de contato e de consulta personalizada.
- **Navegação:** com a conta aberta, as peças que você viu e favoritou.

Não recebemos nem guardamos número de cartão. Quando essa forma de pagamento está disponível, os dados são digitados diretamente na página do Mercado Pago.

## Para que usamos
- Processar, entregar e dar suporte aos seus pedidos.
- Responder às suas mensagens.
- Cumprir obrigações fiscais e legais.
- Proteger o site contra fraude e abuso.

## Com quem compartilhamos
Somente com quem é necessário para o serviço funcionar: transportadora, processador de pagamento, hospedagem do site e provedor de e-mail. Não vendemos seus dados.

## Assistente do site
As perguntas feitas ao assistente podem ser processadas pela Anthropic, empresa que fornece a inteligência artificial. Não envie dados pessoais por ali.

## Provador virtual
A foto usada no provador fica só no seu aparelho. Ela não é enviada para nós.

## Cookies
Usamos apenas os necessários para manter a sessão aberta e proteger os formulários. Carrinho e favoritos ficam guardados no seu navegador.

Contamos quantas visitas e quantos cliques no WhatsApp cada peça recebe. É só uma soma por dia: não guardamos quem visitou.

## Seus direitos
Você pode pedir acesso, correção ou exclusão dos seus dados a qualquer momento pelos canais de contato. A conta pode ser excluída direto na página de perfil. Registros de pedidos são mantidos pelo prazo exigido em lei."""),
    ('termos', 'Termos de uso', 'Regras para usar o site.',
     """Ao usar este site, você concorda com os termos abaixo.

## Conteúdo
Imagens, textos e descrições pertencem à OuriPrata e não podem ser reproduzidos sem autorização.

## Imagens e informações
Procuramos manter tudo atualizado e preciso. As cores podem variar um pouco conforme a iluminação da foto e a sua tela. O provador virtual é uma simulação: tamanho e caimento podem ser diferentes na peça real.

## Preços e pedidos
Quando a compra pelo site está disponível, o pedido é confirmado depois da aprovação do pagamento. Pedidos não pagos no prazo informado são cancelados automaticamente. Quando não está, o site funciona como catálogo, e a negociação é feita pelo WhatsApp ou pessoalmente.

## Cupons e promoções
Valem no período e nas condições informadas, enquanto houver estoque.

## Assistente
As respostas do assistente são automáticas e podem conter erros. Valem as informações da página da peça e do resumo do pedido.

## Sua conta
Você é responsável por manter sua senha em segredo. Avise se notar uso indevido."""),
    ('trocas', 'Trocas e devoluções', 'Seus direitos e como pedir.',
     """## Arrependimento
Comprou pela internet e mudou de ideia? Você tem **7 dias corridos** depois do recebimento para devolver, sem precisar explicar o motivo, conforme o artigo 49 do Código de Defesa do Consumidor. Devolvemos o valor pago, incluindo o frete.

## Defeito
Para joias, o prazo legal para reclamar de defeito é de **90 dias**. Fale conosco com fotos da peça e o número do pedido.

## Peças sob medida
Peças feitas ou gravadas especialmente para você são combinadas caso a caso antes da produção.

## Como pedir
- Entre em contato pelo WhatsApp ou pela página de contato, com o número do pedido.
- Envie a peça sem uso e, se possível, na embalagem original.
- Depois de recebermos, o reembolso sai pela mesma forma de pagamento."""),
]


def criar(apps, schema_editor):
    def modelo(nome):
        return apps.get_model('loja', nome)

    for i, (chave, titulo, texto) in enumerate(SECOES):
        modelo('HomeSection').objects.get_or_create(
            key=chave, defaults={'title': titulo, 'subtitle': texto, 'order': (i + 1) * 10})
    if not modelo('Benefit').objects.exists():
        for i, (onde, texto, icone) in enumerate(VANTAGENS):
            modelo('Benefit').objects.create(place=onde, text=texto, icon=icone, order=i)
    if not modelo('Testimonial').objects.exists():
        for i, (nome, cidade, texto) in enumerate(DEPOIMENTOS):
            modelo('Testimonial').objects.create(name=nome, city=cidade, text=texto, order=i)
    if not modelo('Faq').objects.exists():
        for i, (pergunta, resposta) in enumerate(PERGUNTAS):
            modelo('Faq').objects.create(question=pergunta, answer=resposta, order=i)
    for slug, titulo, texto, corpo in PAGINAS:
        modelo('Page').objects.get_or_create(
            slug=slug, defaults={'title': titulo, 'subtitle': texto, 'body': corpo})


class Migration(migrations.Migration):
    dependencies = [('loja', '0001_initial')]
    operations = [migrations.RunPython(criar, migrations.RunPython.noop)]
