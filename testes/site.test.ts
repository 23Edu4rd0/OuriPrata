/* O site inteiro, com banco e fotos de verdade (os da Cloudflare, locais). */
import { env, exports } from 'cloudflare:workers';
import { applyD1Migrations } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';
import { conectar, invites, materials, messages, products, sessions, siteConfig, users } from '../src/db';
import { eq } from 'drizzle-orm';
import { sha256 } from '../src/comum/cripto';
import { indexar } from '../src/comum/busca';
import { agora } from '../src/comum/texto';

const O = 'https://loja.example';
const db = conectar(env.DB);
let ipAtual = 0;
const pedir = (url: string, init: RequestInit = {}) => (exports as unknown as { default: Fetcher }).default.fetch(O + url, { redirect: 'manual', ...init });
const postar = (url: string, corpo: Record<string, string> | string, cookie = '', mais: Record<string, string> = {}) =>
  pedir(url, { method: 'POST', body: typeof corpo === 'string' ? corpo : new URLSearchParams(corpo), headers: { origin: O, cookie, 'cf-connecting-ip': `10.0.0.${++ipAtual}`, ...mais } });
const json = (url: string, corpo: unknown, cookie = '') => postar(url, JSON.stringify(corpo), cookie, { 'content-type': 'application/json' });
const cookieDe = (r: Response) => /__Host-sessao=([0-9a-f]+)/.exec(r.headers.get('set-cookie') ?? '')?.[0] ?? '';
const CHAVE = 'a'.repeat(64);

async function convidar(role: 'dono' | 'equipe', userId: number | null = null, expiresAt = agora() + 60) {
  const token = crypto.randomUUID();
  await db.insert(invites).values({ tokenHash: await sha256(token), role, userId, expiresAt });
  return `/conta/convite/${token}/`;
}
async function criarConta(role: 'dono' | 'equipe', email: string) {
  return cookieDe(await postar(await convidar(role), { name: 'Pessoa', email, nova_chave: CHAVE }));
}
async function peca(name: string, mais: Partial<typeof products.$inferInsert> = {}) {
  const slug = name.toLowerCase().replaceAll(' ', '-');
  const [p] = await db.insert(products).values({ name, slug, materialId: 1, price: 10000, searchIndex: indexar({ name, material: 'Prata 925', category: '', occasion: '', description: '', searchTerms: '', sku: '', gender: '' }), ...mais }).returning();
  return p!;
}

beforeAll(async () => {
  await applyD1Migrations(env.DB, (env as unknown as { MIGRACOES: Parameters<typeof applyD1Migrations>[1] }).MIGRACOES);
  await db.insert(materials).values({ id: 1, name: 'Prata 925' });
  await peca('Anel Lua', { promoPrice: 8000 });
  await peca('Anel Rascunho', { isActive: false });
  await peca('Anel Vencido', { promoPrice: 5000, promoEndsAt: agora() - 10 });
});

describe('vitrine', () => {
  it('todas as páginas abrem com as proteções ligadas', async () => {
    for (const u of ['/', '/colecao/', '/promocoes/', '/colecoes/', '/product/anel-lua/', '/provador/', '/carrinho/', '/favoritos/', '/sobre/', '/perguntas-frequentes/', '/politica-de-privacidade/', '/termos-de-uso/', '/trocas-e-devolucoes/', '/contato/', '/consulta-personalizada/', '/conta/entrar/']) {
      const r = await pedir(u);
      expect([u, r.status]).toEqual([u, 200]);
      expect(r.headers.get('content-security-policy')).toMatch(/script-src 'self' 'nonce-[0-9a-f]{32}'/);
    }
    expect((await pedir('/nada/')).status).toBe(404);
  });
  it('o nome da peça não é trocado pelo da categoria ou do material', async () => {
    const r = await (await pedir('/buscar/sugestoes/?q=lua')).json<{ suggestions: { name: string; price: string }[] }>();
    expect(r.suggestions).toMatchObject([{ name: 'Anel Lua', price: 'R$ 80,00' }]);
  });
  it('rascunho não vaza', async () => {
    expect((await pedir('/product/anel-rascunho/')).status).toBe(404);
    for (const u of ['/colecao/', '/buscar/?q=anel', '/pecas/cards/?slugs=anel-rascunho', '/sitemap.xml']) expect(await (await pedir(u)).text()).not.toContain('rascunho/');
  });
  it('filtra pelo preço que o cliente paga', async () => {
    const t = await (await pedir('/colecao/?preco_max=90')).text();
    expect(t).toContain('/product/anel-lua/');
    expect(t).not.toContain('/product/anel-vencido/');
  });
  it('a lista usa o preço do banco, não o do navegador', async () => {
    const r = await (await json('/carrinho/cotar/', { items: [{ slug: 'anel-lua', variant: '', quantity: 999, price: 1 }, { slug: 'x', quantity: 1 }] })).json();
    expect(r).toMatchObject({ total: '1600.00', removed: ['x'], lines: [{ quantity: 20 }] });
    expect((await postar('/carrinho/cotar/', 'lixo')).status).toBe(400);
  });
  it('com preços escondidos, nenhum caminho revela valor', async () => {
    await db.update(siteConfig).set({ showPrices: false }).where(eq(siteConfig.id, 1));
    try {
      for (const u of ['/colecao/', '/product/anel-lua/', '/provador/', '/buscar/sugestoes/?q=anel']) expect(await (await pedir(u)).text()).not.toMatch(/R\$ ?80|80\.00/);
      expect((await pedir('/promocoes/')).status).toBe(404);
      expect(await (await pedir('/colecao/?preco_max=1')).text()).toContain('/product/anel-lua/');
      expect(await (await json('/carrinho/cotar/', { items: [{ slug: 'anel-lua', quantity: 1 }] })).json()).toMatchObject({ total: null, lines: [{ total: null }] });
    } finally { await db.update(siteConfig).set({ showPrices: true }).where(eq(siteConfig.id, 1)); }
  });
  it('recebe mensagem, exige contato e ignora robô', async () => {
    await postar('/contato/', { name: 'Ana', text: 'Oi' });
    await postar('/contato/', { name: 'Robô', phone: '1', text: 'spam', site_url: 'x' });
    expect(await db.select().from(messages)).toHaveLength(0);
    await postar('/contato/', { name: 'Ana', phone: '37 99999-0000', text: '<b>Oi' });
    expect(await db.select().from(messages)).toMatchObject([{ name: 'Ana', isDone: false }]);
  });
  it('conta visitas só com dados válidos', async () => {
    expect((await json('/medir/', { tipo: 'visita', origem: 'instagram', pecas: ['anel-lua'] })).status).toBe(204);
    expect((await json('/medir/', { tipo: 'visita', origem: 'toString', pecas: [] })).status).toBe(400);
    expect((await json('/medir/', { tipo: 'x', origem: 'google' })).status).toBe(400);
  });
  it('o assistente responde sem inventar', async () => {
    const r = await (await json('/assistente/', { message: 'anel de prata' })).json<{ products: { name: string }[] }>();
    expect(r.products.map((p) => p.name)).toContain('Anel Lua');
  });
});

describe('acesso', () => {
  it('outro site não consegue enviar formulário', async () => {
    for (const origin of ['https://mal.example', 'null']) expect((await postar('/contato/', { name: 'x' }, '', { origin })).status).toBe(403);
    expect((await pedir('/contato/', { method: 'POST' })).status).toBe(403);
  });
  it('sem entrar, todo o painel leva ao login', async () => {
    for (const u of ['/painel/', '/painel/pecas/', '/painel/backup/', '/painel/equipe/', '/painel/historico/']) expect((await pedir(u)).headers.get('location')).toMatch(/^\/conta\/entrar\//);
    for (const u of ['/painel/fotos/', '/painel/backup/', '/painel/pecas/1/excluir/']) expect((await postar(u, {})).status).toBe(303);
    expect(await db.select().from(products)).toHaveLength(3);
  });
  it('convite vale uma vez e tem prazo', async () => {
    const link = await convidar('equipe');
    const dados = { name: 'Bia', email: 'bia@example.com', nova_chave: CHAVE };
    expect((await postar(link, { ...dados, nova_chave: 'senha pura' })).status).toBe(200);
    expect((await postar(link, dados)).status).toBe(303);
    expect((await postar(link, { ...dados, email: 'outra@example.com' })).status).toBe(404);
    expect((await pedir(await convidar('dono', null, agora() - 1))).status).toBe(404);
  });
  it('senha errada não entra, e as tentativas têm limite', async () => {
    await criarConta('equipe', 'lia@example.com');
    const tentar = (chave: string, email = 'lia@example.com') => postar('/conta/entrar/', { email, chave, next: 'https://mal.example/' });
    const certo = await tentar(CHAVE);
    expect(certo.headers.get('location')).toBe('/painel/');
    expect((await tentar('b'.repeat(64))).status).toBe(200);
    for (let i = 0; i < 30; i++) await tentar('b'.repeat(64));
    expect(cookieDe(await tentar(CHAVE))).toBe('');
  });
  it('com duas etapas, só a senha não abre o painel', async () => {
    const cookie = await criarConta('dono', 'duas@example.com');
    const [u] = await db.select().from(users).where(eq(users.email, 'duas@example.com'));
    await db.update(sessions).set({ verified: false }).where(eq(sessions.userId, u!.id));
    expect((await pedir('/painel/', { headers: { cookie } })).headers.get('location')).toMatch(/^\/conta\/verificar\//);
    expect((await postar('/painel/fotos/', 'x', cookie)).status).toBe(303);
  });
  it('equipe cuida das peças, mas não do que é de dono', async () => {
    const cookie = await criarConta('equipe', 'eva@example.com');
    expect((await pedir('/painel/pecas/', { headers: { cookie } })).status).toBe(200);
    for (const u of ['/painel/equipe/', '/painel/historico/', '/painel/backup/']) expect((await pedir(u, { headers: { cookie } })).headers.get('location')).toBe('/painel/');
    for (const u of ['/painel/equipe/', '/painel/equipe/1/remover/', '/painel/backup/', '/painel/backup/pronto/']) expect((await postar(u, { chave: CHAVE, para: 'dono' }, cookie)).headers.get('location')).toBe('/painel/');
    expect(await db.select().from(invites).where(eq(invites.role, 'dono')).then((l) => l.filter((i) => i.expiresAt > agora()))).toHaveLength(0);
  });
  it('dono: ações sensíveis pedem senha, e o backup sai sem segredo', async () => {
    const cookie = await criarConta('dono', 'dona@example.com');
    expect((await postar('/painel/backup/', { chave: 'b'.repeat(64) }, cookie)).status).toBe(403);
    const texto = await (await postar('/painel/backup/', { chave: CHAVE }, cookie)).text();
    expect(texto).toContain('Anel Lua');
    expect(texto).not.toMatch(/password|totp|token_hash|dona@example/);
    expect(await (await postar('/painel/equipe/', { chave: CHAVE, para: 'equipe' }, cookie)).text()).toContain(`${O}/conta/convite/`);
    const [eu] = await db.select().from(users).where(eq(users.email, 'dona@example.com'));
    await postar(`/painel/equipe/${eu!.id}/remover/`, {}, cookie);
    expect(await db.select().from(users).where(eq(users.id, eu!.id))).toHaveLength(1);
  });
});

describe('painel', () => {
  it('cadastra, encontra, recusa promoção errada e guarda foto só se for foto', async () => {
    const cookie = await criarConta('equipe', 'nina@example.com');
    const base = { name: 'Colar <i>', materialId: '1', price: '200', isActive: '1', 'tamanhos-TOTAL_FORMS': '2', 'tamanhos-0-size': '', 'tamanhos-1-size': '45', 'tamanhos-1-stock': '1' };
    expect(await (await postar('/painel/pecas/nova/', { ...base, promoPrice: '300' }, cookie)).text()).toContain('Precisa ser menor');
    expect((await postar('/painel/pecas/nova/', base, cookie)).status).toBe(303);
    const t = await (await pedir('/buscar/?q=colar')).text();
    expect(t).toContain('Colar &lt;i&gt;');
    expect(t).not.toContain('Colar <i>');
    expect((await postar('/painel/fotos/', '<svg onload=alert(1)>', cookie)).status).toBe(400);
    const foto = new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]);
    const r = await pedir('/painel/fotos/', { method: 'POST', body: foto, headers: { origin: O, cookie } });
    const { chave } = await r.json<{ chave: string }>();
    const servida = await pedir(`/media/p/${chave}`);
    expect(servida.headers.get('content-type')).toBe('image/jpeg');
    expect(servida.headers.get('content-security-policy')).toContain('sandbox');
    await servida.arrayBuffer();
    expect((await postar('/painel/cadastros/materiais/1/excluir/', {}, cookie)).status).toBe(303);
    expect(await db.select().from(materials)).toHaveLength(1);
  });
});
