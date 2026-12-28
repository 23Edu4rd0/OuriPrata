import { and, eq, gt, lt } from 'drizzle-orm';
import { getCookie, setCookie } from 'hono/cookie';
import { recoveryCodes, sessions, users, type Banco, type Usuario } from '../db';
import type { Ctx } from '../ambiente';
import { aleatorio, assinar, conferirTotp, decifrar, iguais, sha256 } from './cripto';
import { permitido } from './limites';
import { agora } from './texto';

const COOKIE = '__Host-sessao';
const DURACAO = 7 * 86400;
const opcoes = { path: '/', httpOnly: true, secure: true, sameSite: 'Lax' } as const;

export const tokenDaSessao = (c: Ctx) => getCookie(c, COOKIE) ?? '';

export const consultaSessao = (db: Banco, tokenHash: string) =>
  db.select({ usuario: users, verificada: sessions.verified }).from(sessions).innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, agora())));

/** Sempre um token novo: o de antes de entrar não vale depois. */
export async function abrirSessao(c: Ctx, usuario: Usuario, verificada: boolean) {
  const db = c.get('db');
  const token = aleatorio();
  const velho = tokenDaSessao(c);
  await db.batch([
    db.delete(sessions).where(lt(sessions.expiresAt, agora())),
    db.delete(sessions).where(eq(sessions.tokenHash, await sha256(velho))),
    db.insert(sessions).values({ tokenHash: await sha256(token), userId: usuario.id, verified: verificada, expiresAt: agora() + DURACAO }),
  ]);
  setCookie(c, COOKIE, token, { ...opcoes, maxAge: DURACAO });
}
export async function fecharSessao(c: Ctx) {
  await c.get('db').delete(sessions).where(eq(sessions.tokenHash, await sha256(tokenDaSessao(c))));
  setCookie(c, COOKIE, '', { ...opcoes, maxAge: 0 });
}

/** `chave`: 64 letras que o navegador deriva da senha com 600 mil voltas. */
export const chaveValida = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
export const guardarSenha = (c: Ctx, email: string, chave: string) => assinar(c.env.SEGREDO, 'senha', `${email}\n${chave}`);
export async function senhaCerta(c: Ctx, usuario: Usuario | undefined, chave: unknown) {
  if (!chaveValida(chave)) return false;
  const h = await guardarSenha(c, usuario?.email ?? '', chave);
  return iguais(h, usuario?.passwordHash ?? '');
}

export const limparCodigo = (v: unknown) => String(v ?? '').replace(/[\s-]/g, '').toLowerCase();

/** Aplicativo ou código de reserva. Cada código vale uma vez. */
export async function codigoCerto(c: Ctx, u: Usuario, entrada: unknown): Promise<boolean> {
  const db = c.get('db');
  const codigo = limparCodigo(entrada);
  if (/^\d{6}$/.test(codigo)) {
    const passo = await conferirTotp(await decifrar(c.env.SEGREDO, u.totpSecret), codigo, u.totpLastStep);
    if (passo === null) return false;
    // A condição impede que dois pedidos ao mesmo tempo gastem o mesmo código.
    const r = await db.update(users).set({ totpLastStep: passo }).where(and(eq(users.id, u.id), lt(users.totpLastStep, passo))).returning({ id: users.id });
    return r.length > 0;
  }
  if (!codigo) return false;
  const r = await db.delete(recoveryCodes)
    .where(and(eq(recoveryCodes.userId, u.id), eq(recoveryCodes.codeHash, await assinar(c.env.SEGREDO, 'reserva', codigo)))).returning({ id: recoveryCodes.id });
  return r.length > 0;
}

/** Pede senha (e código) de novo antes do que é sensível: protege contra
 *  computador destravado e sessão roubada. Devolve o erro ou null. */
export async function confirmarIdentidade(c: Ctx, form: Record<string, unknown>): Promise<string | null> {
  const u = c.get('usuario')!;
  if (!(await permitido(c.get('db'), 'confirmar', u.id, 8, 900))) return 'Muitas tentativas. Aguarde 15 minutos.';
  if (!(await senhaCerta(c, u, form.chave))) return 'Senha incorreta.';
  if (u.totpSecret && !(await codigoCerto(c, u, form.codigo))) return 'Código incorreto ou já usado. Espere o próximo.';
  return null;
}
