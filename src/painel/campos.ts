/* O que dá para editar no painel. Para um campo novo: coluna no banco e uma
   linha aqui; tela, conferência e gravação saem da mesma lista. */
import { benefits, categories, collections, faqs, materials, occasions, testimonials } from '../db';
import { GENEROS } from '../comum/catalogo';
import type { Campo } from '../comum/formulario';
import { FONTES } from '../comum/tema';

const T = (nome: string, rotulo: string, max: number, mais: Partial<Campo> = {}): Campo => ({ nome, rotulo, max, ...mais });
const largo = 'sm:col-span-2';
const nome = (max = 50) => T('name', 'Nome', max, { obrigatorio: true });
const mostrar: Campo = { nome: 'isActive', rotulo: 'Mostrar no site', tipo: 'sim' };
const ordem: Campo = { nome: 'order', rotulo: 'Ordem', tipo: 'inteiro', ajuda: 'Números menores aparecem primeiro.' };
const ICONES: [string, string][] = [
  ['award', 'Medalha'], ['shield-check', 'Escudo'], ['truck', 'Caminhão'], ['arrow-repeat', 'Troca'], ['gem', 'Joia'], ['water', 'Água'],
  ['stars', 'Brilho'], ['palette', 'Paleta'], ['gift', 'Presente'], ['heart', 'Coração'], ['credit-card', 'Cartão'], ['whatsapp', 'WhatsApp'],
];
const LUGARES: [string, string][] = [['home', 'Página inicial'], ['peca', 'Página da peça']];

// --- Cadastros simples --------------------------------------------------------

/** As tabelas têm colunas diferentes; todas têm id, e o resto passa por `campos`. */
export type Cadastro = {
  tabela: typeof faqs; titulo: string; descricao: string; novo: string; campos: Campo[];
  colunas?: [rotulo: string, campo: string, nomes?: Record<string, string>][];
  chave?: string; slug?: boolean; indexa?: 'categoryId' | 'materialId' | 'occasionId';
};
const tab = (t: unknown) => t as typeof faqs;
export const CADASTROS: Record<string, Cadastro> = {
  categorias: {
    tabela: tab(categories), titulo: 'Categorias', descricao: 'Aparecem na página inicial e nos filtros.', novo: 'Nova categoria', slug: true, indexa: 'categoryId',
    campos: [nome(), { nome: 'image', rotulo: 'Imagem', tipo: 'foto' }],
  },
  materiais: { tabela: tab(materials), titulo: 'Materiais', descricao: 'Ex: Prata 925, Ouro 18k.', novo: 'Novo material', indexa: 'materialId', campos: [nome()] },
  ocasioes: { tabela: tab(occasions), titulo: 'Ocasiões', descricao: 'Ex: Casamento, Dia a dia.', novo: 'Nova ocasião', indexa: 'occasionId', campos: [nome()] },
  colecoes: {
    tabela: tab(collections), titulo: 'Coleções', descricao: 'Agrupe peças por tema ou estação.', novo: 'Nova coleção', slug: true,
    colunas: [['Na página inicial', 'featured'], ['Da estação', 'isSeason']],
    campos: [
      nome(100), T('description', 'Descrição', 1000, { tipo: 'area', linhas: 3 }), { nome: 'image', rotulo: 'Imagem', tipo: 'foto' },
      { nome: 'featured', rotulo: 'Mostrar na página inicial', tipo: 'sim' },
      { nome: 'isSeason', rotulo: 'Coleção da estação', tipo: 'sim', ajuda: 'Mostra as peças desta coleção em destaque na página inicial.' },
      T('seasonLabel', 'Rótulo da estação', 60, { ajuda: 'Ex: Coleção de Inverno.' }),
    ],
  },
  depoimentos: {
    tabela: tab(testimonials), titulo: 'Depoimentos', descricao: 'Publique só depoimentos reais e com autorização do cliente.', novo: 'Novo depoimento',
    colunas: [['Cidade', 'city'], ['Visível', 'isActive']],
    campos: [nome(60), T('city', 'Cidade', 60), T('text', 'Depoimento', 500, { tipo: 'area', obrigatorio: true }),
      { nome: 'rating', rotulo: 'Nota', tipo: 'ref', obrigatorio: true, opcoes: [5, 4, 3, 2, 1].map((n) => [String(n), String(n)]) }, mostrar, ordem],
  },
  vantagens: {
    tabela: tab(benefits), titulo: 'Vantagens e garantias', descricao: 'Frases curtas da página inicial e da página da peça. Prometa só o que a loja cumpre.', novo: 'Nova vantagem', chave: 'text',
    colunas: [['Onde', 'place', Object.fromEntries(LUGARES)], ['Visível', 'isActive']],
    campos: [T('text', 'Texto', 60, { obrigatorio: true }), { nome: 'icon', rotulo: 'Ícone', tipo: 'opcoes', opcoes: ICONES, obrigatorio: true }, { nome: 'place', rotulo: 'Onde aparece', tipo: 'opcoes', opcoes: LUGARES, obrigatorio: true }, mostrar, ordem],
  },
  perguntas: {
    tabela: faqs, titulo: 'Perguntas frequentes', descricao: 'Também são usadas pelo assistente para responder.', novo: 'Nova pergunta', chave: 'question',
    colunas: [['Visível', 'isActive']],
    campos: [T('question', 'Pergunta', 160, { obrigatorio: true }), T('answer', 'Resposta', 1500, { tipo: 'area', obrigatorio: true }), mostrar, ordem],
  },
};

// --- Peça -----------------------------------------------------------------------

type Opcoes = [string, string][];
export const camposDaPeca = (categorias: Opcoes, materiais: Opcoes, ocasioes: Opcoes) => ({
  basico: [
    T('name', 'Nome', 100, { obrigatorio: true, classe: largo }), { nome: 'image', rotulo: 'Foto principal', tipo: 'foto', classe: largo },
    { nome: 'categoryId', rotulo: 'Categoria', tipo: 'ref', opcoes: categorias }, { nome: 'materialId', rotulo: 'Material', tipo: 'ref', opcoes: materiais, obrigatorio: true },
    { nome: 'occasionId', rotulo: 'Ocasião', tipo: 'ref', opcoes: ocasioes }, { nome: 'gender', rotulo: 'Para quem', tipo: 'opcoes', opcoes: [['', 'Não informar'], ...GENEROS] },
    T('description', 'Descrição', 5000, { tipo: 'area', linhas: 5, classe: largo }),
    { nome: 'isActive', rotulo: 'Publicada', tipo: 'sim', ajuda: 'Desmarque para esconder a peça sem apagá-la.' }, { nome: 'featured', rotulo: 'Destaque', tipo: 'sim' },
  ] as Campo[],
  preco: [
    { nome: 'price', rotulo: 'Preço', tipo: 'dinheiro', ajuda: 'Em branco, o site mostra “Sob consulta”.' },
    { nome: 'promoPrice', rotulo: 'Preço promocional', tipo: 'dinheiro', ajuda: 'Menor que o preço normal. Em branco, sem promoção.' },
    { nome: 'promoStartsAt', rotulo: 'Promoção começa em', tipo: 'data', ajuda: 'Em branco, começa já.' },
    { nome: 'promoEndsAt', rotulo: 'Promoção termina em', tipo: 'data', ajuda: 'Em branco, vale até você retirar.' },
  ] as Campo[],
  estoque: [{ nome: 'stock', rotulo: 'Estoque', tipo: 'inteiro', ajuda: 'Em branco, sem controle. Se a peça tem tamanhos, use a tabela de tamanhos.' }] as Campo[],
  provador: [
    { nome: 'tryOnType', rotulo: 'Onde a peça é usada', tipo: 'opcoes', opcoes: [['', 'Não mostrar no provador'], ['anel', 'Anel / aliança (mão)'], ['brinco', 'Brinco (orelhas)'], ['colar', 'Colar / gargantilha (colo)'], ['pulseira', 'Pulseira (pulso)']] },
    { nome: 'tryOnImage', rotulo: 'Imagem sem fundo', tipo: 'foto' },
  ] as Campo[],
  detalhes: [
    T('sku', 'Código interno', 40), { nome: 'weight', rotulo: 'Peso (g)', tipo: 'centesimos' }, T('dimensions', 'Dimensões', 120, { ajuda: 'Ex: 45 cm, pingente de 1,2 cm.', classe: largo }),
    T('searchTerms', 'Palavras para a busca', 200, { ajuda: 'Outros nomes pelos quais procuram a peça, separados por vírgula.', classe: largo }),
  ] as Campo[],
});
export const CAMPOS_TAMANHO: Campo[] = [T('size', 'Tamanho', 30), { nome: 'stock', rotulo: 'Estoque', tipo: 'inteiro' }];
export const CAMPOS_FOTO: Campo[] = [{ nome: 'image', rotulo: 'Foto', tipo: 'foto' }, { nome: 'order', rotulo: 'Ordem', tipo: 'inteiro' }];
export const CAMPOS_PAGINA: Campo[] = [
  T('title', 'Título', 100, { obrigatorio: true }), T('subtitle', 'Texto de apoio', 200),
  T('body', 'Conteúdo', 20000, { tipo: 'area', linhas: 18, obrigatorio: true, ajuda: 'Uma linha em branco separa parágrafos. Comece a linha com “## ” para subtítulo, “- ” para lista e use **negrito**.' }),
  { nome: 'image', rotulo: 'Imagem', tipo: 'foto' },
];
export const CAMPOS_SECAO: Campo[] = [T('title', 'Título', 80), T('subtitle', 'Texto de apoio', 200)];

// --- Configurações ------------------------------------------------------------------

export type Parte = { titulo: string; texto?: string; campos: Campo[]; grade?: boolean };
export type Tela = { titulo: string; acao: string; botao: string; partes: Parte[] };
export const CONFIGURACOES: Record<string, Tela> = {
  aparencia: {
    titulo: 'Aparência', acao: 'Alterou a aparência do site', botao: 'Salvar aparência',
    partes: [
      { titulo: 'Marca', grade: true, campos: [T('brandName', 'Nome da loja', 60, { obrigatorio: true }), T('brandTagline', 'Complemento do nome', 40), { nome: 'logo', rotulo: 'Logotipo', tipo: 'foto', ajuda: 'Opcional. Sem logotipo, o nome aparece escrito.', classe: largo }] },
      { titulo: 'Letras', campos: [{ nome: 'headingFont', rotulo: 'Fonte dos títulos', tipo: 'radio', opcoes: Object.entries(FONTES).map(([k, f]) => [k, f[0]]) }] },
      { titulo: 'Banner da página inicial', grade: true, campos: [
        T('heroTitle', 'Título do banner', 80, { obrigatorio: true, classe: largo }), T('heroSubtitle', 'Texto do banner', 180, { classe: largo }),
        T('heroButton', 'Botão do banner', 30), T('heroButtonUrl', 'Link do botão', 200, { tipo: 'link' }),
        { nome: 'heroImage', rotulo: 'Imagem do banner', tipo: 'foto', ajuda: 'De preferência horizontal.' }, { nome: 'heroImageMobile', rotulo: 'Imagem para celular', tipo: 'foto', ajuda: 'Opcional, vertical.' }] },
      { titulo: 'Faixa de aviso', campos: [{ nome: 'announcementActive', rotulo: 'Mostrar faixa de aviso', tipo: 'sim' }, T('announcementText', 'Texto da faixa', 120), T('announcementUrl', 'Link da faixa', 200, { tipo: 'link', ajuda: 'Opcional. Ex: /promocoes/' })] },
      { titulo: 'Rodapé e Google', campos: [T('footerText', 'Texto do rodapé', 200), T('metaDescription', 'Descrição para o Google', 160, { obrigatorio: true })] },
    ],
  },
  contato: {
    titulo: 'Contato e dados legais', acao: 'Alterou contato e dados legais', botao: 'Salvar',
    partes: [
      { titulo: 'Contato', grade: true, campos: [
        { nome: 'whatsapp', rotulo: 'WhatsApp', tipo: 'whatsapp', ajuda: 'Com DDD. É para onde vão todos os botões do site.' }, T('email', 'E-mail de contato', 120, { tipo: 'email' }),
        T('address', 'Endereço', 200, { classe: largo }), T('city', 'Cidade e estado', 80), T('mapsUrl', 'Link do mapa', 300, { tipo: 'url' }), T('openingHours', 'Horário de atendimento', 120, { classe: largo })] },
      { titulo: 'Redes sociais', campos: [T('instagram', 'Instagram', 200, { tipo: 'url' }), T('facebook', 'Facebook', 200, { tipo: 'url' }), T('tiktok', 'TikTok', 200, { tipo: 'url' })] },
      { titulo: 'Dados legais', texto: 'Quem vende pela internet precisa mostrar nome, documento e endereço no site (Decreto 7.962/2013). Ao preencher, eles aparecem no rodapé.', campos: [T('legalName', 'Razão social ou nome completo', 120), T('legalDocument', 'CNPJ ou CPF', 20, { tipo: 'documento' })] },
    ],
  },
  recursos: {
    titulo: 'Preços, assistente e provador', acao: 'Alterou preços, assistente ou provador', botao: 'Salvar',
    partes: [
      { titulo: 'Preços', campos: [{ nome: 'showPrices', rotulo: 'Mostrar preços no site', tipo: 'sim', ajuda: 'Desligado, todas as peças aparecem como “Sob consulta” e as promoções somem.' }] },
      { titulo: 'Assistente', texto: 'Responde com a busca, as perguntas frequentes e os dados de contato, sem custo.', campos: [{ nome: 'assistantActive', rotulo: 'Assistente ligado', tipo: 'sim' }, T('assistantName', 'Nome do assistente', 30, { obrigatorio: true }), T('assistantGreeting', 'Mensagem de boas-vindas', 200, { obrigatorio: true })] },
      { titulo: 'Provador virtual', campos: [{ nome: 'tryOnActive', rotulo: 'Provador ligado', tipo: 'sim' }] },
    ],
  },
};
export const PALETA: Campo = { nome: 'palette', rotulo: 'Paleta', tipo: 'opcoes', obrigatorio: true };
export const COR: Campo[] = [{ nome: 'usarCor', rotulo: 'Usar uma cor de destaque própria', tipo: 'sim' }, { nome: 'accentColor', rotulo: 'Cor de destaque', tipo: 'cor' }];
