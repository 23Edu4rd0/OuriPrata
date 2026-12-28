/* Páginas públicas. Toda consulta vai num batch: uma ida só ao banco. */
import { and, asc, desc, eq, ne, sql, type SQL } from 'drizzle-orm';
import { Hono } from 'hono';
import type { Ambiente, Ctx } from '../ambiente';
import {
  benefits, categories, collectionProducts, collections, faqs, homeSections, materials, messages, occasions, pages,
  productImages, products, productVariants, testimonials, type Banco,
} from '../db';
import {
  disponivel, e, emPromocao, GENEROS, naOrdem, nosIds, ordemPadrao, precoAtual, preco, procurar, publicada, quantidade, selecionarCartoes, urlPeca,
} from '../comum/catalogo';
import { lerCorpo, um, validar, type Campo, type Entrada } from '../comum/formulario';
import { urlFoto, urlMiniatura } from '../comum/fotos';
import { ip, leve, permitido } from '../comum/limites';
import { MAX_PECAS, ORIGENS, registrar, TIPOS } from '../comum/metricas';
import { brl, cortar, decimal, escapar, lerCentavos } from '../comum/texto';
import { responder } from '../comum/assistente';
import { Inicio } from '../views/inicio';
import { Listagem, type DadosListagem, type Filtros } from '../views/listagem';
import { PaginaPeca } from '../views/peca';
import {
  PaginaColecoes, PaginaConsulta, PaginaContato, PaginaFavoritos, PaginaLista, PaginaPerguntas, PaginaProvador, PaginaSobre, PaginaTexto, type EstadoForm,
} from '../views/paginas';
import { Cartoes, paginar } from '../views/pecas';
import { fragmento, naoEncontrada, tela } from './tela';

const POR_PAGINA = 24;
export const vitrine = new Hono<Ambiente>();

const totalPecas = sql<number>`(select count(*) from ${products} where ${products.categoryId} = "categories"."id" and ${products.isActive})`;
const totalColecao = sql<number>`(select count(*) from ${collectionProducts} join ${products} on ${products.id} = ${collectionProducts.productId} where ${collectionProducts.collectionId} = "collections"."id" and ${products.isActive})`;
const cartaoColecao = { name: collections.name, slug: collections.slug, image: collections.image, total: totalColecao };
const daColecao = (id: SQL | number) => sql`${products.id} in (select ${collectionProducts.productId} from ${collectionProducts} where ${collectionProducts.collectionId} = ${id})`;

vitrine.get('/', async (c) => {
  const db = c.get('db');
  const { site } = c.var;
  const cartoes = (cond: SQL | undefined, n = 12) => selecionarCartoes(db).where(e(cond)).limit(n);
  const ativo = (t: typeof faqs | typeof testimonials) => eq(t.isActive, true);
  const estacaoId = sql`(select id from collections where is_season order by name limit 1)`;
  const [secoes, vantagens, categorias, lancamentos, destaques, promocoes, estacao, pecasEstacao, colecoes, depoimentos, perguntas, provador] = await db.batch([
    db.select().from(homeSections).where(eq(homeSections.isActive, true)).orderBy(asc(homeSections.order)),
    db.select().from(benefits).where(and(eq(benefits.place, 'home'), eq(benefits.isActive, true))).orderBy(asc(benefits.order), asc(benefits.id)),
    db.select({ name: categories.name, slug: categories.slug, image: categories.image, total: totalPecas }).from(categories).orderBy(asc(categories.name)),
    cartoes(undefined).orderBy(desc(products.createdAt)),
    cartoes(eq(products.featured, true)).orderBy(asc(products.name)),
    cartoes(site.showPrices ? emPromocao() : sql`0`).orderBy(desc(products.createdAt)),
    db.select().from(collections).where(eq(collections.isSeason, true)).orderBy(asc(collections.name)).limit(1),
    cartoes(daColecao(estacaoId)).orderBy(...ordemPadrao),
    db.select(cartaoColecao).from(collections).where(eq(collections.featured, true)).orderBy(asc(collections.name)).limit(3),
    db.select().from(testimonials).where(ativo(testimonials)).orderBy(asc(testimonials.order), asc(testimonials.id)).limit(6),
    db.select().from(faqs).where(ativo(faqs)).orderBy(asc(faqs.order), asc(faqs.id)).limit(6),
    db.select({ id: products.id }).from(products).where(e(ne(products.tryOnType, ''), ne(products.image, ''))).limit(1),
  ]);
  return tela(c, <Inicio d={{ secoes, vantagens, categorias, lancamentos, destaques, promocoes, estacao: estacao[0], pecasEstacao, colecoes, depoimentos, perguntas, temProvador: provador.length > 0 }} />);
});

// --- Listas de peças ------------------------------------------------------------

type Extras = Partial<Omit<DadosListagem, 'pecas' | 'total' | 'filtros'>> & { titulo: string; relevancia?: number[] };
const numerico = (v: string) => (/^\d{1,9}$/.test(v) ? v : '');

/** Filtros, ordem e paginação de qualquer lista. `relevancia` é a ordem da busca. */
async function listar(c: Ctx, condicao: SQL | undefined, { relevancia, ...extras }: Extras) {
  const db = c.get('db');
  const { showPrices } = c.var.site;
  const url = new URL(c.req.url);
  const q = (n: string) => url.searchParams.get(n)?.trim() ?? '';
  const min = showPrices ? lerCentavos(q('preco_min')) : null;
  const max = showPrices ? lerCentavos(q('preco_max')) : null;
  const f: Filtros = {
    materiais: url.searchParams.getAll('material').filter(numerico).slice(0, 30),
    ocasiao: numerico(q('ocasiao')),
    genero: GENEROS.some(([g]) => g === q('genero')) ? q('genero') : '',
    ordenar: (showPrices ? ['recentes', 'preco_asc', 'preco_desc'] : ['recentes']).includes(q('ordenar')) ? q('ordenar') : '',
    min: min === null ? '' : q('preco_min'), max: max === null ? '' : q('preco_max'),
    promocao: showPrices && q('promocao') === '1', disponivel: q('disponivel') === '1', ativos: 0,
  };
  f.ativos = [f.materiais.length, f.ocasiao, f.genero, f.min, f.max, f.promocao, f.disponivel].filter(Boolean).length;
  const valor = precoAtual();
  const onde = e(
    condicao,
    min === null ? undefined : sql`${valor} >= ${min}`,
    max === null ? undefined : sql`${valor} <= ${max}`,
    f.materiais.length ? sql`${products.materialId} in (select value from json_each(${JSON.stringify(f.materiais.map(Number))}))` : undefined,
    f.ocasiao ? eq(products.occasionId, Number(f.ocasiao)) : undefined,
    // Quem procura "feminino" também quer ver as unissex.
    f.genero ? sql`${products.gender} in (${f.genero}, 'unissex')` : undefined,
    f.promocao ? emPromocao() : undefined,
    f.disponivel ? disponivel : undefined,
  );
  // Sem preço, a peça fica no fim nos dois sentidos.
  const ordem = f.ordenar === 'recentes' ? [desc(products.createdAt)]
    : f.ordenar === 'preco_asc' ? [sql`${valor} is null`, asc(valor), asc(products.name)]
      : f.ordenar === 'preco_desc' ? [sql`${valor} is null`, desc(valor), asc(products.name)]
        : relevancia ? [naOrdem(relevancia)] : ordemPadrao;
  const pagina = Math.max(Number(numerico(q('pagina'))) || 1, 1);
  const usado = (coluna: typeof products.materialId | typeof products.occasionId) => sql`id in (select ${coluna} from ${products} where ${publicada})`;
  const consulta = (n: number) => selecionarCartoes(db).where(onde).orderBy(...ordem).limit(POR_PAGINA).offset((n - 1) * POR_PAGINA);
  let [pecas, contagem, materiais, ocasioes, categorias] = await db.batch([
    consulta(pagina),
    // Junta como a lista: `disponivel` e os nomes das colunas valem nas duas.
    db.select({ n: sql<number>`count(*)` }).from(products).innerJoin(materials, eq(materials.id, products.materialId)).where(onde),
    db.select().from(materials).where(usado(products.materialId)).orderBy(asc(materials.name)),
    db.select().from(occasions).where(usado(products.occasionId)).orderBy(asc(occasions.name)),
    db.select({ name: categories.name, slug: categories.slug }).from(categories).orderBy(asc(categories.name)),
  ]);
  const total = contagem[0]!.n;
  const paginas = paginar(url, total, POR_PAGINA);
  if (paginas.atual !== pagina) pecas = await consulta(paginas.atual);
  return tela(c, <Listagem d={{ pecas, total, paginas, filtros: f, materiais, ocasioes, categorias, ...extras }} />, { busca: extras.busca?.q });
}

vitrine.get('/colecao/', (c) => listar(c, undefined, { titulo: 'Coleção completa', subtitulo: 'Todas as peças disponíveis, em ouro e prata.' }));
vitrine.get('/catalogo/', (c) => c.redirect('/colecao/', 301));
vitrine.get('/promocoes/', (c) => (c.var.site.showPrices
  ? listar(c, emPromocao(), { titulo: 'Promoções', promocoes: true, textoVazio: 'Nenhuma peça em promoção no momento.' })
  : naoEncontrada(c)));
vitrine.get('/categoria/:slug/', async (c) => {
  const [cat] = await c.get('db').select().from(categories).where(eq(categories.slug, c.req.param('slug')));
  return cat ? listar(c, eq(products.categoryId, cat.id), { titulo: cat.name, categoria: cat.slug }) : naoEncontrada(c);
});
vitrine.get('/colecoes/', async (c) => tela(c, <PaginaColecoes colecoes={await c.get('db').select(cartaoColecao).from(collections).orderBy(asc(collections.name))} />));
vitrine.get('/colecoes/:slug/', async (c) => {
  const [col] = await c.get('db').select().from(collections).where(eq(collections.slug, c.req.param('slug')));
  return col ? listar(c, daColecao(col.id), { titulo: col.name, subtitulo: col.description, colecao: col, textoVazio: 'Nenhuma peça nesta coleção por enquanto.' }) : naoEncontrada(c);
});

// --- Busca -----------------------------------------------------------------------

vitrine.get('/buscar/', async (c) => {
  const db = c.get('db');
  const q = (c.req.query('q') ?? '').trim().slice(0, 120);
  const categoria = (c.req.query('categoria') ?? '').trim();
  const base = categoria ? sql`${products.categoryId} = (select id from categories where slug = ${categoria})` : undefined;
  if (!q) return listar(c, base, { titulo: 'Buscar', busca: { q: '', corrigido: '', categoria, sugestoes: [] } });
  const { ids, consulta } = await procurar(db, q, c.var.site.showPrices, base);
  const sugestoes = ids.length ? [] : await selecionarCartoes(db).where(e(base, eq(products.featured, true))).orderBy(...ordemPadrao).limit(4);
  return listar(c, nosIds(ids), { titulo: `Resultados para “${q}”`, relevancia: ids, busca: { q, corrigido: consulta.corrigido, categoria, sugestoes } });
});

vitrine.get('/buscar/sugestoes/', async (c) => {
  const db = c.get('db');
  const query = (c.req.query('q') ?? '').trim().slice(0, 120);
  const vazio = { suggestions: [], categories: [], query };
  if (query.length < 2) return c.json(vazio);
  if (!(await leve(c.env.LIMITE_LEVE, c, 'sugestoes'))) return c.json(vazio, 429);
  const { showPrices } = c.var.site;
  const { ids, consulta } = await procurar(db, query, showPrices);
  const seis = ids.slice(0, 6);
  const [pecas, cats] = await db.batch([
    selecionarCartoes(db).where(e(nosIds(seis))).orderBy(naOrdem(seis)),
    db.select({ name: categories.name, slug: categories.slug }).from(categories),
  ]);
  const termos = consulta.corrigido ? consulta.corrigido.split(' ') : consulta.termos;
  return c.json({
    query, corrected: consulta.corrigido, total: ids.length,
    categories: cats.filter((k) => termos.some((t) => k.slug.startsWith(t) || t.startsWith(k.slug.replace(/s$/, '')))).slice(0, 3).map((k) => ({ name: k.name, url: `/categoria/${k.slug}/` })),
    suggestions: pecas.map((p) => ({ name: p.name, url: urlPeca(p.slug), image: urlMiniatura(p.image) || null, price: showPrices ? brl(preco(p)) || 'Consulte' : '' })),
  });
});

// --- Peça --------------------------------------------------------------------------

vitrine.get('/product/:slug/', async (c) => {
  const db = c.get('db');
  const slug = c.req.param('slug');
  const id = sql`(select id from products where slug = ${slug})`;
  const [achada, tamanhos, fotos, relacionadas, garantias] = await db.batch([
    selecionarCartoes(db).where(eq(products.slug, slug)),
    db.select({ size: productVariants.size, stock: productVariants.stock }).from(productVariants).where(eq(productVariants.productId, id)),
    db.select({ image: productImages.image }).from(productImages).where(eq(productImages.productId, id)).orderBy(asc(productImages.order), asc(productImages.id)),
    selecionarCartoes(db).where(e(ne(products.slug, slug), sql`${products.categoryId} = (select category_id from products where slug = ${slug})`)).orderBy(...ordemPadrao).limit(4),
    db.select().from(benefits).where(and(eq(benefits.place, 'peca'), eq(benefits.isActive, true))).orderBy(asc(benefits.order)).limit(3),
    ]);
  const peca = achada[0];
  // Rascunho só aparece para quem cuida da loja.
  if (!peca || (!peca.isActive && !c.var.usuario)) return naoEncontrada(c);
  const [extra] = await db.select({ description: products.description, occasion: occasions.name }).from(products).leftJoin(occasions, eq(occasions.id, products.occasionId)).where(eq(products.id, peca.id));
  // 9 antes de 10: a ordem do banco compararia como texto.
  tamanhos.sort((a, b) => Number(a.size.replace(',', '.')) - Number(b.size.replace(',', '.')) || a.size.localeCompare(b.size));
  return tela(c, <PaginaPeca d={{ p: { ...peca, ...extra! }, tamanhos, fotos: fotos.map((f) => f.image), relacionadas, garantias }} />);
});

vitrine.get('/favoritos/', (c) => tela(c, <PaginaFavoritos />));
vitrine.get('/carrinho/', (c) => tela(c, <PaginaLista />));
/** Cartões atuais para os favoritos guardados no aparelho. */
vitrine.get('/pecas/cards/', async (c) => {
  const slugs = (c.req.query('slugs') ?? '').split(',').slice(0, 60);
  const lista = JSON.stringify(slugs);
  const pecas = await selecionarCartoes(c.get('db')).where(e(sql`${products.slug} in (select value from json_each(${lista}))`)).orderBy(sql`(select key from json_each(${lista}) where value = ${products.slug})`);
  return fragmento(c, <Cartoes pecas={pecas} />);
});

/** Preço de verdade para a lista de interesse: nada que vem do navegador é confiável. */
vitrine.post('/carrinho/cotar/', async (c) => {
  if (!(await leve(c.env.LIMITE_LEVE, c, 'cotar'))) return c.json({ error: 'Muitas tentativas. Aguarde um minuto.' }, 429);
  const corpo = await c.req.json<{ items?: unknown }>().catch(() => null);
  if (!corpo || !Array.isArray(corpo.items)) return c.json({ error: 'Pedido inválido.' }, 400);
  const itens = new Map<string, { slug: string; tamanho: string; qtd: number }>();
  for (const i of corpo.items.slice(0, 50)) {
    const slug = String(i?.slug ?? '').slice(0, 60);
    const tamanho = String(i?.variant ?? '').slice(0, 30);
    const qtd = Math.trunc(Number(i?.quantity));
    if (!slug || !(qtd > 0)) continue;
    const chave = JSON.stringify([slug, tamanho]);
    itens.set(chave, { slug, tamanho, qtd: Math.min((itens.get(chave)?.qtd ?? 0) + qtd, 20) });
  }
  const lista = [...itens.values()];
  const pecas = await selecionarCartoes(c.get('db')).where(e(sql`${products.slug} in (select value from json_each(${JSON.stringify(lista.map((i) => i.slug))}))`));
  const porSlug = new Map(pecas.map((p) => [p.slug, p]));
  const { showPrices } = c.var.site;
  let soma = 0;
  const lines = lista.flatMap((i) => {
    const p = porSlug.get(i.slug);
    if (!p) return [];
    const unitario = showPrices ? preco(p) : null;
    soma += (unitario ?? 0) * i.qtd;
    return [{ slug: p.slug, variant: i.tamanho, name: p.name, url: urlPeca(p.slug), image: urlMiniatura(p.image), quantity: i.qtd, total: unitario === null ? null : decimal(unitario * i.qtd), problem: quantidade(p) === 0 ? 'esgotada no momento.' : '' }];
  });
  const total = showPrices ? decimal(soma) : null;
  return c.json({ lines, removed: lista.filter((i) => !porSlug.has(i.slug)).map((i) => i.slug), subtotal: total, total, discount: '0.00', coupon: null });
});

vitrine.get('/provador/', async (c) => {
  if (!c.var.site.tryOnActive) return naoEncontrada(c);
  const pecas = await selecionarCartoes(c.get('db')).where(e(ne(products.tryOnType, ''), sql`${products.image} || ${products.tryOnImage} <> ''`)).orderBy(...ordemPadrao).limit(60);
  return tela(c, <PaginaProvador pecas={pecas} selecionada={c.req.query('peca') ?? ''} />);
});

// --- Textos e formulários -------------------------------------------------------------

const TEXTOS: Record<string, string> = { '/sobre/': 'sobre', '/politica-de-privacidade/': 'privacidade', '/termos-de-uso/': 'termos', '/trocas-e-devolucoes/': 'trocas' };
for (const [url, slug] of Object.entries(TEXTOS)) {
  vitrine.get(url, async (c) => {
    const [p] = await c.get('db').select().from(pages).where(eq(pages.slug, slug));
    return p ? tela(c, slug === 'sobre' ? <PaginaSobre p={p} /> : <PaginaTexto p={p} />) : naoEncontrada(c);
  });
}
vitrine.get('/perguntas-frequentes/', async (c) => tela(c, <PaginaPerguntas perguntas={await c.get('db').select().from(faqs).where(eq(faqs.isActive, true)).orderBy(asc(faqs.order), asc(faqs.id))} />));

const contatos = (rotulo: string): Campo[] => [
  { nome: 'name', rotulo: 'Seu nome', obrigatorio: true, max: 80, classe: 'sm:col-span-2', autocomplete: 'name' },
  { nome: 'phone', rotulo: 'WhatsApp', tipo: 'tel', max: 20, opcional: true, autocomplete: 'tel-national' },
  { nome: 'email', rotulo: 'E-mail', tipo: 'email', max: 120, opcional: true, autocomplete: 'email' },
  { nome: 'text', rotulo, tipo: 'area', obrigatorio: true, max: 3000, linhas: 5, classe: 'sm:col-span-2' },
];
const escolha = (nome: string, rotulo: string, vazio: string, valores: string[]): Campo => ({ nome, rotulo, tipo: 'opcoes', opcoes: [['', vazio], ...valores.map((v) => [v, v] as [string, string])] });

async function camposDaConsulta(db: Banco): Promise<Campo[]> {
  const [m, o] = await db.batch([db.select().from(materials).orderBy(asc(materials.name)), db.select().from(occasions).orderBy(asc(occasions.name))]);
  const [nome, fone, email, texto] = contatos('Conte o que você imagina') as [Campo, Campo, Campo, Campo];
  return [
    escolha('tipo', 'Tipo de joia', 'Ainda não sei', ['Anel', 'Aliança', 'Colar ou gargantilha', 'Brinco', 'Pulseira', 'Outro']),
    escolha('metal', 'Metal', 'Sem preferência', m.map((x) => x.name)),
    escolha('ocasiao', 'Ocasião', 'Sem ocasião definida', o.map((x) => x.name)),
    escolha('orcamento', 'Orçamento', 'Prefiro conversar', ['Até R$ 200', 'R$ 200 a R$ 500', 'R$ 500 a R$ 1.500', 'Acima de R$ 1.500']),
    texto, nome, fone, email,
  ];
}
async function receber(c: Ctx, kind: 'contato' | 'consulta', campos: Campo[]): Promise<EstadoForm> {
  const db = c.get('db');
  const corpo: Entrada = await lerCorpo(c.req);
  const { dados, erros } = validar(campos, corpo);
  const f: EstadoForm = { campos, valores: dados, erros };
  if (um(corpo, 'site_url')) return { ...f, enviado: '' }; // só robô preenche este campo
  if (Object.keys(erros).length) return f;
  if (!dados.phone && !dados.email) return { ...f, erro: 'Deixe um WhatsApp ou e-mail para podermos responder.' };
  if (!(await permitido(db, 'mensagem', ip(c), 5, 3600))) return { ...f, erro: 'Você já enviou várias mensagens. Tente mais tarde ou chame no WhatsApp.' };
  const extras = campos.filter((x) => x.tipo === 'opcoes' && dados[x.nome]).map((x) => `${x.rotulo}: ${dados[x.nome]}`).join('\n');
  const text = [extras, String(dados.text)].filter(Boolean).join('\n\n');
  await db.insert(messages).values({ kind, name: String(dados.name), phone: String(dados.phone), email: String(dados.email), text });
  return { ...f, enviado: cortar(`Olá! Sou ${dados.name} e acabei de escrever pelo site.\n\n${text}`, 1000) };
}
vitrine.get('/contato/', (c) => tela(c, <PaginaContato f={{ campos: contatos('Mensagem'), valores: {}, erros: {} }} />));
vitrine.post('/contato/', async (c) => tela(c, <PaginaContato f={await receber(c, 'contato', contatos('Mensagem'))} />));
vitrine.get('/consulta-personalizada/', async (c) => tela(c, <PaginaConsulta f={{ campos: await camposDaConsulta(c.get('db')), valores: {}, erros: {} }} />));
vitrine.post('/consulta-personalizada/', async (c) => tela(c, <PaginaConsulta f={await receber(c, 'consulta', await camposDaConsulta(c.get('db')))} />));

// --- Medição e assistente ----------------------------------------------------------------

vitrine.post('/medir/', async (c) => {
  if (c.var.usuario) return c.body(null, 204); // quem é da equipe não conta
  if (!(await leve(c.env.LIMITE_MEDIR, c, 'medir'))) return c.body(null, 429);
  const d = await c.req.json<{ tipo?: string; origem?: string; pecas?: unknown }>().catch(() => null);
  const pecas = d?.pecas ?? [];
  if (!d || !TIPOS.includes(d.tipo ?? '') || !Object.hasOwn(ORIGENS, d.origem ?? '') || !Array.isArray(pecas) || pecas.length > MAX_PECAS || !pecas.every((s) => typeof s === 'string' && s.length <= 60)) return c.body(null, 400);
  await registrar(c.get('db'), d.tipo!, d.origem!, pecas);
  return c.body(null, 204);
});
vitrine.post('/assistente/', async (c) => {
  const { site } = c.var;
  if (!site.assistantActive) return c.json({ error: 'O assistente está desligado.' }, 404);
  const d = await c.req.json<{ message?: unknown }>().catch(() => null);
  const pergunta = typeof d?.message === 'string' ? d.message.trim().slice(0, 500) : '';
  if (!pergunta) return c.json({ error: 'Escreva sua pergunta.' }, 400);
  if (!(await leve(c.env.LIMITE_ASSISTENTE, c, 'assistente'))) return c.json({ error: 'Muitas perguntas seguidas. Aguarde um instante.' }, 429);
  const r = await responder(c.get('db'), site, pergunta);
  return c.json({ text: r.texto, products: r.pecas.map((p) => ({ name: p.name, url: urlPeca(p.slug), image: urlMiniatura(p.image), price: site.showPrices ? brl(preco(p)) || 'Consulte' : '' })) });
});

// --- Robôs ------------------------------------------------------------------------------------

vitrine.get('/robots.txt', (c) => c.text(['User-agent: *', 'Disallow: /painel/', 'Disallow: /conta/', 'Disallow: /carrinho/', `Sitemap: ${new URL(c.req.url).origin}/sitemap.xml`].join('\n')));
vitrine.get('/sitemap.xml', async (c) => {
  const db = c.get('db');
  const [cats, cols, pecas] = await db.batch([
    db.select({ slug: categories.slug }).from(categories), db.select({ slug: collections.slug }).from(collections),
    db.select({ slug: products.slug, image: products.image }).from(products).where(publicada).limit(5000),
  ]);
  const { origin } = new URL(c.req.url);
  const fixas = ['/', '/colecao/', '/colecoes/', ...(c.var.site.showPrices ? ['/promocoes/'] : []), ...(c.var.site.tryOnActive ? ['/provador/'] : []), '/consulta-personalizada/', '/contato/', '/perguntas-frequentes/', ...Object.keys(TEXTOS)];
  const loc = (u: string, img = '') => `<url><loc>${escapar(origin + u)}</loc>${img && `<image:image><image:loc>${escapar(origin + urlFoto(img))}</image:loc></image:image>`}</url>`;
  const corpo = [...fixas.map((u) => loc(u)), ...cats.map((k) => loc(`/categoria/${k.slug}/`)), ...cols.map((k) => loc(`/colecoes/${k.slug}/`)), ...pecas.map((p) => loc(urlPeca(p.slug), p.image))];
  return c.body(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">${corpo.join('')}</urlset>`, 200, { 'Content-Type': 'application/xml' });
});
