import { lt, sql } from 'drizzle-orm';
import { rateLimits, type Banco } from '../db';
import type { Ctx } from '../ambiente';
import { sha256 } from './cripto';
import { agora } from './texto';

/** IP visto pela Cloudflare; o visitante não consegue forjar este cabeçalho. */
export const ip = (c: Ctx) => c.req.header('cf-connecting-ip') ?? 'local';

/** Conta exata, para senha, código e formulários. Grava no banco. */
export async function permitido(db: Banco, acao: string, quem: string | number, maximo: number, segundos: number) {
  const t = agora();
  // Com hash, a tabela não guarda IP nem e-mail de ninguém.
  const key = await sha256(`${acao}:${quem}:${Math.floor(t / segundos)}`);
  const [r] = await db.insert(rateLimits).values({ key, count: 1, expiresAt: t + segundos })
    .onConflictDoUpdate({ target: rateLimits.key, set: { count: sql`${rateLimits.count} + 1` } })
    .returning({ count: rateLimits.count });
  if (r!.count === 1) await db.delete(rateLimits).where(lt(rateLimits.expiresAt, t));
  return r!.count <= maximo;
}

/** Aproximada e sem custo no banco, para o que é frequente e inofensivo. */
export const leve = async (limite: RateLimit, c: Ctx, acao: string) => (await limite.limit({ key: `${acao}:${ip(c)}` })).success;
