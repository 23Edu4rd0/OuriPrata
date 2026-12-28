/* Consultas da vitrine. O D1 aceita no máximo 100 parâmetros por consulta, então
   lista de ids vai como um JSON só (json_each). */
import { and, asc, desc, eq, getTableColumns, sql, type SQL } from 'drizzle-orm';
import { categories, materials, products, productVariants, type Banco } from '../db';
import { buscar, interpretar, type Consulta } from './busca';
import { agora } from './texto';

const { searchIndex: _, description: __, searchTerms: ___, ...colunas } = getTableColumns(products);

/** Tudo que o cartão usa, sem uma consulta por peça. */
const cartao = {
  ...colunas,
  // Com apelido: num batch o D1 devolve objetos, e duas colunas "name" viram uma só.
  material: sql<string>`${materials.name}`.as('material'),
  category: sql<string | null>`${categories.name}`.as('category'),
  categorySlug: sql<string | null>`${categories.slug}`.as('category_slug'),
  /** Nulo quando a peça não tem tamanhos. */
  estoqueTamanhos: sql<number | null>`(select sum(${productVariants.stock}) from ${productVariants} where ${productVariants.productId} = ${products.id})`,
};
export const selecionarCartoes = (db: Banco) =>
  db.select(cartao).from(products).innerJoin(materials, eq(materials.id, products.materialId)).leftJoin(categories, eq(categories.id, products.categoryId)).$dynamic();
export type Cartao = Awaited<ReturnType<typeof selecionarCartoes>>[number];

export const publicada = eq(products.isActive, true);
export const ordemPadrao = [desc(products.featured), asc(products.name)];
export const nosIds = (ids: number[]) => sql`${products.id} in (select value from json_each(${JSON.stringify(ids)}))`;
export const naOrdem = (ids: number[]) => sql`(select key from json_each(${JSON.stringify(ids)}) where value = ${products.id})`;

export const emPromocao = (t = agora()) => sql`(${products.promoPrice} < ${products.price}
  and coalesce(${products.promoStartsAt}, 0) <= ${t} and coalesce(${products.promoEndsAt}, 1e12) > ${t})`;
/** O preço que o cliente paga, para filtrar e ordenar por ele. */
export const precoAtual = (t = agora()) => sql<number | null>`iif(${emPromocao(t)}, ${products.promoPrice}, ${products.price})`;
export const disponivel: SQL = sql`coalesce(${cartao.estoqueTamanhos}, ${products.stock}, 1) > 0`;
export const e = (...condicoes: (SQL | undefined)[]) => and(publicada, ...condicoes);

type Precos = Pick<Cartao, 'price' | 'promoPrice' | 'promoStartsAt' | 'promoEndsAt'>;
type Estoque = Pick<Cartao, 'stock' | 'estoqueTamanhos'>;

export const promocaoValida = (p: Precos, t = agora()) =>
  p.promoPrice != null && p.price != null && p.promoPrice < p.price && (p.promoStartsAt ?? 0) <= t && (p.promoEndsAt ?? Infinity) > t;
export const preco = (p: Precos) => (promocaoValida(p) ? p.promoPrice : p.price);
export const desconto = (p: Precos) => Math.round((1 - p.promoPrice! / p.price!) * 100);
/** Unidades disponíveis; null quando não há controle. */
export const quantidade = (p: Estoque) => p.estoqueTamanhos ?? p.stock;
export const esgotada = (p: Estoque) => quantidade(p) === 0;
export const novidade = (p: Pick<Cartao, 'createdAt'>) => p.createdAt >= agora() - 14 * 86400;
export const urlPeca = (slug: string) => `/product/${slug}/`;
export const provavel = (p: Pick<Cartao, 'tryOnType' | 'tryOnImage' | 'image'>) => Boolean(p.tryOnType && (p.tryOnImage || p.image));

export const GENEROS: [string, string][] = [['feminino', 'Feminino'], ['masculino', 'Masculino'], ['unissex', 'Unissex']];

/** Ids por relevância. Com preços escondidos, a faixa é ignorada para não revelá-los. */
export async function procurar(db: Banco, texto: string, comPreco: boolean, condicao?: SQL): Promise<{ ids: number[]; consulta: Consulta }> {
  const consulta = interpretar(texto);
  if (!comPreco) consulta.min = consulta.max = null;
  const { min, max } = consulta;
  if (!consulta.termos.length && min === null && max === null) return { ids: [], consulta };
  const valor = precoAtual();
  const itens = await db.select({ id: products.id, name: products.name, featured: products.featured, searchIndex: products.searchIndex }).from(products)
    .where(e(condicao, min === null ? undefined : sql`${valor} >= ${min}`, max === null ? undefined : sql`${valor} <= ${max}`)).orderBy(...ordemPadrao);
  return { ids: buscar(consulta, itens).slice(0, 500), consulta };
}
