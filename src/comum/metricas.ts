/* Contagem de visitas e de cliques no WhatsApp: só somas por dia. Quem conta é
   o navegador (medir.js), porque robôs e prévias de link abrem a página sem
   rodar JavaScript e inflariam as visitas. */
import { and, desc, eq, gte, inArray, ne, sql } from 'drizzle-orm';
import { dailyCounts, products, type Banco } from '../db';
import { agora, diaDeHoje } from './texto';

export const ORIGENS: Record<string, string> = {
  instagram: 'Instagram', whatsapp: 'WhatsApp', facebook: 'Facebook', google: 'Google', outro: 'Outro site', direto: 'Endereço direto',
};
export const TIPOS = ['visita', 'whatsapp'];
export const MAX_PECAS = 20;

export async function registrar(db: Banco, kind: string, source: string, slugs: string[]) {
  const ids = slugs.length
    ? await db.select({ id: products.id }).from(products).where(and(eq(products.isActive, true), inArray(products.slug, slugs)))
    : [];
  const linhas = ids.map((p) => p.id);
  // O clique soma também no total do site, uma vez: a lista de interesse pode
  // levar várias peças na mesma conversa.
  if (kind === 'whatsapp' || !slugs.length) linhas.push(0);
  if (!linhas.length) return;
  const day = diaDeHoje();
  await db.insert(dailyCounts).values(linhas.map((productId) => ({ day, kind, source, productId, total: 1 })))
    .onConflictDoUpdate({ target: [dailyCounts.day, dailyCounts.kind, dailyCounts.source, dailyCounts.productId], set: { total: sql`${dailyCounts.total} + 1` } });
}

const porCem = (cliques: number, visitas: number) => (visitas ? Math.round((1000 * cliques) / visitas) / 10 : null);

export async function resumo(db: Banco, dias: number) {
  const inicio = diaDeHoje(agora() - (dias - 1) * 86400);
  const v = sql<number>`sum(iif(${dailyCounts.kind} = 'visita', ${dailyCounts.total}, 0))`.mapWith(Number);
  const c = sql<number>`sum(iif(${dailyCounts.kind} = 'whatsapp', ${dailyCounts.total}, 0))`.mapWith(Number);
  const desde = gte(dailyCounts.day, inicio);
  const [origens, soma, pecas] = await db.batch([
    db.select({ source: dailyCounts.source, v, c }).from(dailyCounts).where(and(desde, eq(dailyCounts.productId, 0))).groupBy(dailyCounts.source).orderBy(desc(v), desc(c)),
    db.select({ v, c }).from(dailyCounts).where(and(desde, ne(dailyCounts.productId, 0))),
    db.select({ id: products.id, nome: products.name, v, c }).from(dailyCounts).innerJoin(products, eq(products.id, dailyCounts.productId))
      .where(desde).groupBy(products.id).orderBy(desc(c), desc(v), products.name).limit(50),
  ]);
  const p = soma[0] ?? { v: 0, c: 0 };
  return {
    visitas: origens.reduce((s, o) => s + o.v, 0),
    cliques: origens.reduce((s, o) => s + o.c, 0),
    visitasPecas: p.v ?? 0,
    taxa: porCem(p.c ?? 0, p.v ?? 0),
    origens: origens.map((o) => ({ ...o, nome: ORIGENS[o.source] ?? o.source })),
    pecas: pecas.map((x) => ({ ...x, taxa: porCem(x.c, x.v) })),
  };
}
