/* Painel da loja. O acesso é conferido uma vez, no começo; o que é só de dono
   passa também por `soDono`. */
import { and, asc, count, desc, eq, lt, ne, or, sql, type SQL } from 'drizzle-orm';
import { Hono, type MiddlewareHandler } from 'hono';
import type { Ambiente, Ctx } from '../ambiente';
import {
  auditLogs, categories, collectionProducts, collections, homeSections, invites, materials, messages, occasions, pages,
  productImages, products, productVariants, recoveryCodes, sessions, siteConfig, users, type Banco,
} from '../db';
import { indexar, termosDe } from '../comum/busca';
import { emPromocao, selecionarCartoes } from '../comum/catalogo';
import { aleatorio, assinar, cifrar, conferirTotp, decifrar, novoSegredoTotp, sha256 } from '../comum/cripto';
import { lerCorpo, um, validar, varios, type Campo, type Entrada, type Erros, type Valores } from '../comum/formulario';
import { receberFoto } from '../comum/fotos';
import { anotar } from '../comum/historico';
import { resumo } from '../comum/metricas';
import { abrirSessao, chaveValida, confirmarIdentidade, guardarSenha, limparCodigo } from '../comum/sessao';
import { PALETAS } from '../comum/tema';
import { agora, slugificar } from '../comum/texto';
import { avisar, naoEncontrada, tela } from '../rotas/tela';
import { paginar } from '../views/pecas';
import { CADASTROS, CAMPOS_FOTO, CAMPOS_PAGINA, CAMPOS_SECAO, CAMPOS_TAMANHO, camposDaPeca, CONFIGURACOES, COR, PALETA } from './campos';
import {
  TelaBackup, TelaCadastro, TelaCodigos, TelaConfig, TelaEquipe, TelaHistorico, TelaInicio, TelaLista, TelaMensagens, TelaPagina,
  TelaPaginas, TelaPeca, TelaPecas, TelaResultados, TelaSecoes, TelaSeguranca,
} from './telas';

export const painel = new Hono<Ambiente>();
painel.use('/painel/*', async (c, next) => {
  if (!c.var.usuario) {
    const url = new URL(c.req.url);
    const next = `?next=${encodeURIComponent(url.pathname + url.search)}`;
    return c.redirect(c.var.pendente ? `/conta/verificar/${next}` : `/conta/entrar/${next}`, 303);
  }
  await next();
  c.header('Cache-Control', 'private, no-store');
});
const soDono: MiddlewareHandler<Ambiente> = async (c, next) => {
  if (c.var.usuario!.role === 'dono') return next();
  avisar(c, 'Só quem tem acesso de dono pode abrir esta tela.', 'erro');
  return c.redirect('/painel/', 303);
};
const eu = (c: Ctx) => c.var.usuario!;
const temErro = (e: Erros) => Object.keys(e).length > 0;
const n = sql<number>`count(*)`;
/** Só o que mudou de verdade, para o histórico dizer algo útil. */
const mudou = (campos: Campo[], antes: Valores, depois: Valores) => campos.filter((k) => (antes[k.nome] ?? '') !== (depois[k.nome] ?? '')).map((k) => k.rotulo).join(', ');

// --- Início, resultados e mensagens ------------------------------------------------

painel.get('/painel/', async (c) => {
  const db = c.get('db');
  const conta = (cond: SQL) => sql<number>`coalesce(sum(iif(${cond}, 1, 0)), 0)`;
  const [numeros, [[totais], [msgs], acabando]] = await Promise.all([resumo(db, 30), db.batch([
    db.select({ total: conta(sql`${products.isActive}`), rascunhos: conta(sql`not ${products.isActive}`), semFoto: conta(sql`${products.isActive} and ${products.image} = ''`) }).from(products),
    db.select({ n }).from(messages).where(eq(messages.isDone, false)),
    selecionarCartoes(db).where(sql`${products.isActive} and coalesce((select sum(stock) from product_variants v where v.product_id = ${products.id}), ${products.stock}) <= 3`).orderBy(asc(products.name)).limit(8),
  ])]);
  const { lastBackupAt } = c.var.site;
  const cobrarBackup = eu(c).role === 'dono' && totais!.total > 0 && (lastBackupAt ?? 0) < agora() - 7 * 86400;
  return tela(c, <TelaInicio u={eu(c)} d={{ numeros, ...totais!, mensagens: msgs!.n, acabando, cobrarBackup }} />);
});
painel.get('/painel/resultados/', async (c) => {
  const dias = { 7: 7, 90: 90 }[c.req.query('dias') ?? ''] ?? 30;
  return tela(c, <TelaResultados u={eu(c)} dias={dias} r={await resumo(c.get('db'), dias)} />);
});
painel.get('/painel/mensagens/', async (c) => {
  const db = c.get('db');
  const [t] = await db.select({ n }).from(messages);
  const p = paginar(new URL(c.req.url), t!.n, 30);
  return tela(c, <TelaMensagens u={eu(c)} p={p} lista={await db.select().from(messages).orderBy(asc(messages.isDone), desc(messages.createdAt)).limit(30).offset(p.inicio)} />);
});
painel.post('/painel/mensagens/', async (c) => {
  const db = c.get('db');
  const f = await lerCorpo(c.req);
  const id = eq(messages.id, Number(um(f, 'id')) || 0);
  if (um(f, 'excluir')) {
    const [m] = await db.delete(messages).where(id).returning();
    if (m) await anotar(c, `Excluiu mensagem de ${m.name}`);
  } else await db.update(messages).set({ isDone: sql`not ${messages.isDone}` }).where(id);
  return c.redirect(c.req.url, 303);
});
painel.post('/painel/fotos/', async (c) => { const r = await receberFoto(c); return c.json(r, 'erro' in r ? 400 : 200); });

// --- Peças -----------------------------------------------------------------------------

/** Refaz as palavras da busca. Um UPDATE só: o plano grátis limita consultas. */
async function reindexar(db: Banco, onde: SQL) {
  const linhas = await db.select({
    id: products.id, name: products.name, description: products.description, searchTerms: products.searchTerms, sku: products.sku, gender: products.gender,
    category: categories.name, material: materials.name, occasion: occasions.name,
  }).from(products).leftJoin(categories, eq(categories.id, products.categoryId)).leftJoin(materials, eq(materials.id, products.materialId)).leftJoin(occasions, eq(occasions.id, products.occasionId)).where(onde);
  if (!linhas.length) return;
  const novo = JSON.stringify(Object.fromEntries(linhas.map((p) => [p.id, indexar(p)])));
  await db.update(products).set({ searchIndex: sql`(select value from json_each(${novo}) where key = cast(${products.id} as text))` })
    .where(sql`${products.id} in (select cast(key as integer) from json_each(${novo}))`);
}
async function slugLivre(db: Banco, tabela: typeof products | typeof categories | typeof collections, nome: string) {
  const base = slugificar(nome);
  const t = tabela as typeof categories;
  const usados = new Set((await db.select({ slug: t.slug }).from(t).where(sql`${t.slug} = ${base} or ${t.slug} like ${`${base}-%`}`)).map((x) => x.slug));
  let slug = base;
  for (let i = 2; usados.has(slug); i++) slug = `${base}-${i}`;
  return slug;
}

painel.get('/painel/pecas/', async (c) => {
  const db = c.get('db');
  const busca = (c.req.query('q') ?? '').trim().slice(0, 80);
  const filtro = c.req.query('filtro') ?? '';
  const onde = and(
    filtro === 'promocao' ? emPromocao() : filtro === 'rascunho' ? eq(products.isActive, false) : /^\d{1,9}$/.test(filtro) ? eq(products.categoryId, Number(filtro)) : undefined,
    ...termosDe(busca).slice(0, 6).map((t) => sql`instr(${products.searchIndex}, ${t}) > 0`),
  );
  const [[t], categorias] = await db.batch([db.select({ n }).from(products).where(onde), db.select().from(categories).orderBy(asc(categories.name))]);
  const p = paginar(new URL(c.req.url), t!.n, 30);
  const pecas = await selecionarCartoes(db).where(onde).orderBy(desc(products.createdAt), desc(products.id)).limit(30).offset(p.inicio);
  return tela(c, <TelaPecas u={eu(c)} {...{ pecas, p, busca, filtro, categorias }} />);
});

/** Linhas repetidas do formulário (tamanhos-0-size…). Linha vazia é ignorada. */
function lerLinhas(nome: string, campos: Campo[], principal: string, f: Entrada, maximo: number) {
  const linhas: Valores[] = [];
  const erros: Erros = {};
  const total = Math.min(Number(um(f, `${nome}-TOTAL_FORMS`)) || 0, 200);
  for (let i = 0; i < total && linhas.length < maximo; i++) {
    if (!um(f, `${nome}-${i}-${principal}`).trim()) continue;
    // Renumera: a tela de erro mostra as linhas em sequência.
    const r = validar(campos, f, `${nome}-${i}-`);
    for (const [k, v] of Object.entries(r.erros)) erros[k.replace(`${nome}-${i}-`, `${nome}-${linhas.length}-`)] = v;
    linhas.push(r.dados);
  }
  return { linhas, erros };
}

async function editarPeca(c: Ctx) {
  const db = c.get('db');
  const id = Number(c.req.param('id') ?? 0);
  const nomes = (l: { id: number; name: string }[]): [string, string][] => l.map((x) => [String(x.id), x.name]);
  const [achada, cats, mats, ocas, variantes, imagens] = await db.batch([
    db.select().from(products).where(eq(products.id, id)),
    db.select().from(categories).orderBy(asc(categories.name)), db.select().from(materials).orderBy(asc(materials.name)), db.select().from(occasions).orderBy(asc(occasions.name)),
    db.select().from(productVariants).where(eq(productVariants.productId, id)).orderBy(asc(productVariants.id)),
    db.select().from(productImages).where(eq(productImages.productId, id)).orderBy(asc(productImages.order), asc(productImages.id)),
  ]);
  const peca = achada[0] ?? null;
  if (id && !peca) return naoEncontrada(c);
  const campos = camposDaPeca(nomes(cats), nomes(mats), nomes(ocas));
  const todos = Object.values(campos).flat();
  const mostrar = (valores: Valores, erros: Erros, tamanhos: Valores[], fotos: Valores[]) => tela(c, <TelaPeca u={eu(c)} d={{ peca, campos, valores, erros, tamanhos, fotos, semMaterial: !mats.length }} />);
  if (c.req.method !== 'POST') return mostrar(peca ?? { isActive: true }, {}, variantes, imagens);

  const f = await lerCorpo(c.req);
  const { dados, erros } = validar(todos, f);
  const tamanhos = lerLinhas('tamanhos', CAMPOS_TAMANHO, 'size', f, 40);
  const fotos = lerLinhas('fotos', CAMPOS_FOTO, 'image', f, 10);
  Object.assign(erros, tamanhos.erros, fotos.erros);
  const [cheio, promo, de, ate] = [dados.price, dados.promoPrice, dados.promoStartsAt, dados.promoEndsAt] as (number | null)[];
  if (!erros.promoPrice && !erros.price && promo != null && (cheio == null || promo >= cheio)) erros.promoPrice = 'Precisa ser menor que o preço normal.';
  if (!erros.promoEndsAt && !erros.promoStartsAt && de != null && ate != null && ate <= de) erros.promoEndsAt = 'Precisa ser depois do começo.';
  const vistos = new Set<unknown>();
  tamanhos.linhas.forEach((t, i) => { if (vistos.has(t.size)) erros[`tamanhos-${i}-size`] = 'Tamanho repetido.'; vistos.add(t.size); });
  if (temErro(erros)) return mostrar(dados, erros, tamanhos.linhas, fotos.linhas);

  let pecaId = id;
  const valores = dados as typeof products.$inferInsert;
  if (!id) [{ id: pecaId }] = (await db.insert(products).values({ ...valores, slug: await slugLivre(db, products, valores.name) }).returning({ id: products.id })) as [{ id: number }];
  // Tamanhos e fotos são regravados inteiros: nada aponta para o id deles.
  await db.batch([
    db.update(products).set(valores).where(eq(products.id, pecaId)),
    db.delete(productVariants).where(eq(productVariants.productId, pecaId)),
    db.delete(productImages).where(eq(productImages.productId, pecaId)),
    ...(tamanhos.linhas.length ? [db.insert(productVariants).values(tamanhos.linhas.map((t) => ({ productId: pecaId, size: String(t.size), stock: Number(t.stock ?? 0) })))] : []),
    ...fotos.linhas.map((x, i) => db.insert(productImages).values({ productId: pecaId, image: String(x.image), order: Number(x.order ?? (i + 1) * 10) })),
  ]);
  await reindexar(db, eq(products.id, pecaId));
  await anotar(c, `${id ? 'Editou' : 'Cadastrou'} a peça ${valores.name}`, id ? mudou(todos, peca as Valores, dados) : '');
  avisar(c, `“${valores.name}” foi salva.`);
  return c.redirect(um(f, 'mais_uma') ? '/painel/pecas/nova/' : '/painel/pecas/', 303);
}
painel.on(['GET', 'POST'], ['/painel/pecas/nova/', '/painel/pecas/:id{[0-9]+}/'], editarPeca);

painel.post('/painel/pecas/:id{[0-9]+}/duplicar/', async (c) => {
  const db = c.get('db');
  const id = Number(c.req.param('id'));
  const [[p], tams, fotos] = await db.batch([
    db.select().from(products).where(eq(products.id, id)), db.select().from(productVariants).where(eq(productVariants.productId, id)), db.select().from(productImages).where(eq(productImages.productId, id)),
  ]);
  if (!p) return naoEncontrada(c);
  const { id: _, createdAt: __, ...resto } = p;
  const name = `${p.name.slice(0, 90)} (cópia)`;
  const [nova] = await db.insert(products).values({ ...resto, name, slug: await slugLivre(db, products, name), isActive: false }).returning({ id: products.id });
  const productId = nova!.id;
  if (tams.length) await db.insert(productVariants).values(tams.map((t) => ({ productId, size: t.size, stock: 0 })));
  if (fotos.length) await db.insert(productImages).values(fotos.map((x) => ({ productId, image: x.image, order: x.order })));
  await reindexar(db, eq(products.id, productId));
  await anotar(c, `Duplicou a peça ${p.name}`);
  avisar(c, 'Cópia criada como rascunho, com o estoque dos tamanhos zerado.');
  return c.redirect(`/painel/pecas/${productId}/`, 303);
});
painel.post('/painel/pecas/:id{[0-9]+}/excluir/', async (c) => {
  const [p] = await c.get('db').delete(products).where(eq(products.id, Number(c.req.param('id')))).returning({ name: products.name });
  if (!p) return naoEncontrada(c);
  await anotar(c, `Excluiu a peça ${p.name}`);
  avisar(c, `“${p.name}” foi excluída.`);
  return c.redirect('/painel/pecas/', 303);
});

// --- Cadastros simples --------------------------------------------------------------------

const cadastro = (c: Ctx) => { const nome = c.req.param('nome') ?? ''; return Object.hasOwn(CADASTROS, nome) ? { nome, def: CADASTROS[nome]! } : null; };

painel.get('/painel/cadastros/:nome/', async (c) => {
  const k = cadastro(c);
  if (!k) return naoEncontrada(c);
  const { tabela: t, campos } = k.def;
  const ordenavel = campos.some((x) => x.nome === 'order');
  const linhas = await c.get('db').select().from(t).orderBy(ordenavel ? asc(t.order) : sql`name`, asc(t.id)).limit(300);
  return tela(c, <TelaLista u={eu(c)} nome={k.nome} linhas={linhas} />);
});

async function editarCadastro(c: Ctx) {
  const k = cadastro(c);
  const id = Number(c.req.param('id') ?? 0);
  if (!k) return naoEncontrada(c);
  const db = c.get('db');
  const { def: d, nome } = k;
  const t = d.tabela;
  const obj = id ? ((await db.select().from(t).where(eq(t.id, id)))[0] as Valores | undefined) : undefined;
  if (id && !obj) return naoEncontrada(c);
  const f = c.req.method === 'POST' ? await lerCorpo(c.req) : null;
  const pecas = nome === 'colecoes'
    ? await db.select({ id: products.id, name: products.name, marcada: sql<boolean>`exists(select 1 from ${collectionProducts} where ${collectionProducts.collectionId} = ${id} and ${collectionProducts.productId} = ${products.id})`.mapWith(Boolean) }).from(products).orderBy(asc(products.name))
    : undefined;
  const chave = d.chave ?? 'name';
  const mostrar = (valores: Valores, erros: Erros) => tela(c, <TelaCadastro u={eu(c)} nome={nome} c={d} id={id || null} titulo={obj ? String(obj[chave]) : d.novo} valores={valores} erros={erros} pecas={pecas} />);
  if (!f) return mostrar(obj ?? { isActive: true, place: 'home', icon: 'gem', rating: 5 }, {});

  const { dados, erros } = validar(d.campos, f);
  const marcadas = varios(f, 'pecas').filter((x) => /^\d{1,9}$/.test(x)).map(Number);
  pecas?.forEach((p) => { p.marcada = marcadas.includes(p.id); });
  if (temErro(erros)) return mostrar(dados, erros);
  if ('order' in dados) dados.order ??= 0;
  let novoId = id;
  if (id) await db.update(t).set(dados).where(eq(t.id, id));
  else {
    if (d.slug) dados.slug = await slugLivre(db, t as never, String(dados.name));
    [{ id: novoId }] = (await db.insert(t).values(dados as never).returning({ id: t.id })) as [{ id: number }];
  }
  if (pecas) {
    await db.batch([
      db.delete(collectionProducts).where(eq(collectionProducts.collectionId, novoId)),
      db.insert(collectionProducts).select(db.select({ collectionId: sql<number>`${novoId}`.as('collection_id'), productId: products.id }).from(products).where(sql`${products.id} in (select value from json_each(${JSON.stringify(marcadas)}))`)),
    ]);
  }
  if (id && d.indexa && obj!.name !== dados.name) await reindexar(db, eq(products[d.indexa], id));
  await anotar(c, `${d.titulo}: ${id ? 'editou' : 'criou'} “${dados[chave]}”`, obj ? mudou(d.campos, obj, dados) : '');
  avisar(c, 'Salvo.');
  return c.redirect(`/painel/cadastros/${nome}/`, 303);
}
painel.on(['GET', 'POST'], ['/painel/cadastros/:nome/novo/', '/painel/cadastros/:nome/:id{[0-9]+}/'], editarCadastro);
painel.post('/painel/cadastros/:nome/:id{[0-9]+}/excluir/', async (c) => {
  const k = cadastro(c);
  if (!k) return naoEncontrada(c);
  const db = c.get('db');
  const id = Number(c.req.param('id'));
  const { tabela: t, indexa, chave = 'name', titulo } = k.def;
  const usam = indexa ? await db.select({ id: products.id }).from(products).where(eq(products[indexa], id)) : [];
  if (indexa === 'materialId' && usam.length) {
    avisar(c, `Este material está em ${usam.length} peça(s). Troque nas peças antes de excluir.`, 'erro');
    return c.redirect(`/painel/cadastros/${k.nome}/`, 303);
  }
  const [obj] = (await db.delete(t).where(eq(t.id, id)).returning()) as Valores[];
  if (!obj) return naoEncontrada(c);
  if (usam.length) await reindexar(db, sql`${products.id} in (select value from json_each(${JSON.stringify(usam.map((p) => p.id))}))`);
  await anotar(c, `${titulo}: excluiu “${obj[chave]}”`);
  avisar(c, `“${obj[chave]}” foi excluído.`);
  return c.redirect(`/painel/cadastros/${k.nome}/`, 303);
});

// --- Textos e configurações -----------------------------------------------------------------

painel.get('/painel/paginas/', async (c) => tela(c, <TelaPaginas u={eu(c)} lista={await c.get('db').select().from(pages).orderBy(asc(pages.title))} />));
painel.on(['GET', 'POST'], '/painel/paginas/:id{[0-9]+}/', async (c) => {
  const db = c.get('db');
  const [p] = await db.select().from(pages).where(eq(pages.id, Number(c.req.param('id'))));
  if (!p) return naoEncontrada(c);
  const mostrar = (valores: Valores, erros: Erros) => tela(c, <TelaPagina u={eu(c)} titulo={p.title} campos={CAMPOS_PAGINA} valores={valores} erros={erros} />);
  if (c.req.method !== 'POST') return mostrar(p, {});
  const { dados, erros } = validar(CAMPOS_PAGINA, await lerCorpo(c.req));
  if (temErro(erros)) return mostrar(dados, erros);
  await db.update(pages).set({ ...dados, updatedAt: agora() }).where(eq(pages.id, p.id));
  await anotar(c, `Editou a página ${p.title}`, mudou(CAMPOS_PAGINA, p, dados));
  avisar(c, 'Página salva.');
  return c.redirect('/painel/paginas/', 303);
});

painel.on(['GET', 'POST'], '/painel/pagina-inicial/', async (c) => {
  const db = c.get('db');
  const secoes = await db.select().from(homeSections).orderBy(asc(homeSections.order));
  if (c.req.method !== 'POST') return tela(c, <TelaSecoes u={eu(c)} secoes={secoes} erros={{}} />);
  const f = await lerCorpo(c.req);
  const erros: Erros = {};
  const novas = secoes.map((s) => {
    const r = validar(CAMPOS_SECAO, f, `${s.id}-`);
    Object.assign(erros, r.erros);
    return { ...s, ...r.dados, isActive: um(f, `${s.id}-isActive`) === '1', order: Math.min(Number(um(f, `${s.id}-order`)) || 0, 9999) };
  }).sort((a, b) => a.order - b.order);
  if (temErro(erros)) return tela(c, <TelaSecoes u={eu(c)} secoes={novas} erros={erros} />);
  const [primeira, ...resto] = novas.map(({ id, title, subtitle, isActive, order }) => db.update(homeSections).set({ title, subtitle, isActive, order }).where(eq(homeSections.id, id)));
  if (primeira) await db.batch([primeira, ...resto]);
  await anotar(c, 'Reorganizou a página inicial');
  avisar(c, 'Página inicial atualizada.');
  return c.redirect('/painel/pagina-inicial/', 303);
});

for (const [nome, def] of Object.entries(CONFIGURACOES)) {
  const comPaleta = nome === 'aparencia';
  const campos = [...def.partes.flatMap((p) => p.campos), ...(comPaleta ? [{ ...PALETA, opcoes: Object.keys(PALETAS).map((k) => [k, k] as [string, string]) }, ...COR] : [])];
  painel.on(['GET', 'POST'], `/painel/${nome}/`, async (c) => {
    const { site } = c.var;
    const mostrar = (valores: Valores, erros: Erros) => tela(c, <TelaConfig u={eu(c)} tela={def} comPaleta={comPaleta} valores={valores} erros={erros} />);
    if (c.req.method !== 'POST') return mostrar({ ...site, usarCor: Boolean(site.accentColor) }, {});
    const { dados, erros } = validar(campos, await lerCorpo(c.req));
    if (temErro(erros)) return mostrar(dados, erros);
    const { usarCor, ...novos } = dados;
    // O seletor de cor do navegador nunca manda vazio; quem decide é a caixa.
    if (comPaleta && !usarCor) novos.accentColor = '';
    await c.get('db').update(siteConfig).set(novos).where(eq(siteConfig.id, 1));
    await anotar(c, def.acao, mudou(campos.filter((k) => k.nome !== 'usarCor'), site, novos));
    avisar(c, 'Alterações salvas.');
    return c.redirect(`/painel/${nome}/`, 303);
  });
}

// --- Segurança ----------------------------------------------------------------------------------

const TAMANHO_CODIGO = 5; // bytes
async function telaSeguranca(c: Ctx, erro?: { acao: string; texto: string }, cifradoAtual?: string) {
  const u = eu(c);
  if (u.totpSecret) {
    const [r] = await c.get('db').select({ n: count() }).from(recoveryCodes).where(eq(recoveryCodes.userId, u.id));
    return tela(c, <TelaSeguranca u={u} restantes={r!.n} erro={erro} />);
  }
  // Depois de um erro, o mesmo segredo: a pessoa já leu o QR Code.
  const segredo = (cifradoAtual && await lerSegredo(c, cifradoAtual)) || novoSegredoTotp();
  return tela(c, <TelaSeguranca u={u} segredo={segredo} cifrado={await cifrar(c.env.SEGREDO, `${u.id}:${segredo}`)} restantes={0} erro={erro} />);
}
/** O segredo vai e volta cifrado no formulário, preso a esta conta. */
async function lerSegredo(c: Ctx, cifrado: string) {
  const texto = await decifrar(c.env.SEGREDO, cifrado).catch(() => '');
  const [id, segredo] = texto.split(':');
  return Number(id) === eu(c).id && segredo ? segredo : null;
}
async function mostrarCodigos(c: Ctx) {
  const db = c.get('db');
  const userId = eu(c).id;
  const codigos = Array.from({ length: 10 }, () => aleatorio(TAMANHO_CODIGO).replace(/(.{5})/, '$1-'));
  const linhas = await Promise.all(codigos.map(async (k) => ({ userId, codeHash: await assinar(c.env.SEGREDO, 'reserva', limparCodigo(k)) })));
  await db.batch([db.delete(recoveryCodes).where(eq(recoveryCodes.userId, userId)), db.insert(recoveryCodes).values(linhas)]);
  return tela(c, <TelaCodigos u={eu(c)} codigos={codigos} />);
}
painel.get('/painel/seguranca/', (c) => telaSeguranca(c));
painel.post('/painel/seguranca/', async (c) => {
  const db = c.get('db');
  const u = eu(c);
  const f = await lerCorpo(c.req);
  const acao = um(f, 'acao');
  const sessao = eq(sessions.userId, u.id);
  if (acao === 'senha') {
    const nova = um(f, 'nova_chave');
    const erro = chaveValida(nova) ? await confirmarIdentidade(c, f) : 'Escolha uma senha nova.';
    if (erro) return telaSeguranca(c, { acao, texto: erro });
    await db.batch([db.update(users).set({ passwordHash: await guardarSenha(c, u.email, nova) }).where(eq(users.id, u.id)), db.delete(sessions).where(sessao)]);
    await abrirSessao(c, u, true);
    await anotar(c, 'Trocou a própria senha', '', true);
    avisar(c, 'Senha alterada.');
    return c.redirect('/painel/seguranca/', 303);
  }
  if (acao === 'ativar' && !u.totpSecret) {
    const cifrado = um(f, 'segredo');
    const erro = await confirmarIdentidade(c, f);
    if (erro) return telaSeguranca(c, { acao, texto: erro }, cifrado);
    const segredo = await lerSegredo(c, cifrado);
    const passo = segredo && await conferirTotp(segredo, limparCodigo(um(f, 'codigo')), 0);
    if (!segredo || !passo) return telaSeguranca(c, { acao, texto: 'Código incorreto. Confira a hora do celular e tente o próximo.' }, cifrado);
    await db.batch([
      db.update(users).set({ totpSecret: await cifrar(c.env.SEGREDO, segredo), totpLastStep: passo }).where(eq(users.id, u.id)),
      // Quem já estava dentro só com a senha precisa entrar de novo.
      db.delete(sessions).where(sessao),
    ]);
    await abrirSessao(c, u, true);
    await anotar(c, 'Ativou a verificação em duas etapas', '', true);
    return mostrarCodigos(c);
  }
  if ((acao === 'desativar' || acao === 'codigos') && u.totpSecret) {
    const erro = await confirmarIdentidade(c, f);
    if (erro) return telaSeguranca(c, { acao: 'totp', texto: erro });
    if (acao === 'codigos') { await anotar(c, 'Gerou novos códigos de reserva', '', true); return mostrarCodigos(c); }
    await db.batch([db.update(users).set({ totpSecret: '', totpLastStep: 0 }).where(eq(users.id, u.id)), db.delete(recoveryCodes).where(eq(recoveryCodes.userId, u.id))]);
    await anotar(c, 'Desativou a verificação em duas etapas', '', true);
    avisar(c, 'Verificação em duas etapas desativada.');
  }
  return c.redirect('/painel/seguranca/', 303);
});

// --- Só donos -------------------------------------------------------------------------------------

painel.use('/painel/equipe/*', soDono);
painel.use('/painel/historico/', soDono);
painel.use('/painel/backup/', soDono);

async function telaEquipe(c: Ctx, extra: { link?: { url: string; para: string }; erro?: string } = {}) {
  const lista = await c.get('db').select().from(users).orderBy(asc(users.role), asc(users.name));
  return tela(c, <TelaEquipe u={eu(c)} pessoas={lista.map((p) => ({ id: p.id, name: p.name, email: p.email, role: p.role, dois: Boolean(p.totpSecret) }))} {...extra} />);
}
painel.get('/painel/equipe/', (c) => telaEquipe(c));
painel.post('/painel/equipe/', async (c) => {
  const db = c.get('db');
  const f = await lerCorpo(c.req);
  const para = um(f, 'para');
  const nova = para === 'equipe' || para === 'dono';
  const [pessoa] = nova ? [] : await db.select().from(users).where(and(eq(users.id, Number(para) || 0), ne(users.id, eu(c).id)));
  if (!nova && !pessoa) return telaEquipe(c, { erro: 'Escolha para quem é o link.' });
  const erro = await confirmarIdentidade(c, f);
  if (erro) return telaEquipe(c, { erro });
  const token = aleatorio();
  await db.batch([
    db.delete(invites).where(or(lt(invites.expiresAt, agora()), pessoa ? eq(invites.userId, pessoa.id) : undefined)),
    db.insert(invites).values({ tokenHash: await sha256(token), role: nova ? para : pessoa!.role, userId: pessoa?.id ?? null, expiresAt: agora() + 7 * 86400 }),
  ]);
  await anotar(c, pessoa ? `Criou link de senha nova para ${pessoa.name}` : `Criou convite de ${para}`, '', true);
  return telaEquipe(c, { link: { url: `${new URL(c.req.url).origin}/conta/convite/${token}/`, para: pessoa?.name ?? 'a pessoa' } });
});
painel.post('/painel/equipe/:id{[0-9]+}/remover/', async (c) => {
  // Ninguém remove a si mesmo, então sempre sobra um dono.
  const [p] = await c.get('db').delete(users).where(and(eq(users.id, Number(c.req.param('id'))), ne(users.id, eu(c).id))).returning({ name: users.name });
  if (p) { await anotar(c, `Removeu o acesso de ${p.name}`, '', true); avisar(c, 'Acesso removido.'); }
  return c.redirect('/painel/equipe/', 303);
});
painel.get('/painel/historico/', async (c) => {
  const db = c.get('db');
  const [t] = await db.select({ n }).from(auditLogs);
  const p = paginar(new URL(c.req.url), t!.n, 50);
  return tela(c, <TelaHistorico u={eu(c)} p={p} lista={await db.select().from(auditLogs).orderBy(desc(auditLogs.id)).limit(50).offset(p.inicio)} />);
});

/** Contas, sessões e histórico ficam de fora de propósito. A ordem importa:
 *  a restauração insere nela, e uma tabela só aponta para as anteriores. */
export const TABELAS_BACKUP = ['site_config', 'categories', 'materials', 'occasions', 'products', 'product_images', 'product_variants', 'collections', 'collection_products', 'home_sections', 'benefits', 'testimonials', 'faqs', 'pages', 'messages', 'daily_counts'];
const COLUNAS_FOTO = ['logo', 'hero_image', 'hero_image_mobile', 'image', 'try_on_image'];
painel.get('/painel/backup/', (c) => tela(c, <TelaBackup u={eu(c)} ultimo={c.var.site.lastBackupAt} />));
painel.post('/painel/backup/', async (c) => {
  const erro = await confirmarIdentidade(c, await lerCorpo(c.req));
  if (erro) return c.json({ error: erro }, 403);
  const r = await c.env.DB.batch<Record<string, unknown>>(TABELAS_BACKUP.map((t) => c.env.DB.prepare(`SELECT * FROM ${t}`)));
  const tabelas = Object.fromEntries(TABELAS_BACKUP.map((t, i) => [t, r[i]!.results]));
  const fotos = [...new Set(r.flatMap((x) => x.results).flatMap((l) => COLUNAS_FOTO.map((k) => l[k])).filter((v): v is string => typeof v === 'string' && v !== ''))];
  await anotar(c, 'Baixou um backup', '', true);
  return c.json({ versao: 1, feitoEm: agora(), tabelas, fotos });
});
/** O navegador avisa quando o arquivo ficou pronto: só aí o backup existe. */
painel.post('/painel/backup/pronto/', soDono, async (c) => {
  await c.get('db').update(siteConfig).set({ lastBackupAt: agora() }).where(eq(siteConfig.id, 1));
  return c.body(null, 204);
});
