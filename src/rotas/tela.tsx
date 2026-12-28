import type { Child } from 'hono/jsx';
import { getCookie, setCookie } from 'hono/cookie';
import type { Ctx } from '../ambiente';
import { Contexto, documento, type Aviso, type Visita } from '../views/base';
import { PaginaErro } from '../views/paginas';

const COOKIE = '__Host-aviso';
const TIPOS = ['ok', 'erro', 'atencao'];
/** Recado para a próxima tela, depois de um redirecionamento. */
export function avisar(c: Ctx, texto: string, tipo: Aviso['tipo'] = 'ok') {
  setCookie(c, COOKIE, JSON.stringify([tipo, texto]), { path: '/', secure: true, httpOnly: true, sameSite: 'Lax', maxAge: 60 });
}
function lerAviso(c: Ctx): Aviso | null {
  const v = getCookie(c, COOKIE);
  if (!v) return null;
  setCookie(c, COOKIE, '', { path: '/', secure: true, httpOnly: true, sameSite: 'Lax', maxAge: 0 });
  try {
    const [tipo, texto] = JSON.parse(v);
    return TIPOS.includes(tipo) && typeof texto === 'string' ? { tipo, texto: texto.slice(0, 300) } : null;
  } catch { return null; }
}

type Opcoes = { busca?: string; status?: 403 | 404 | 500; aviso?: Aviso };
function visita(c: Ctx, o: Opcoes): Visita {
  const url = new URL(c.req.url);
  return { site: c.var.site, nonce: c.var.nonce, caminho: url.pathname, origem: url.origin, daEquipe: Boolean(c.var.usuario), busca: o.busca ?? '', aviso: o.aviso ?? lerAviso(c) };
}
export function tela(c: Ctx, conteudo: Child, o: Opcoes = {}) {
  if (o.status) c.status(o.status);
  return documento(c, visita(c, o), conteudo);
}
export const fragmento = (c: Ctx, conteudo: Child) => c.html(String(<Contexto.Provider value={visita(c, {})}>{conteudo}</Contexto.Provider>));
export const naoEncontrada = (c: Ctx) => tela(c, <PaginaErro titulo="Página não encontrada" texto="O endereço mudou ou a peça saiu do catálogo." />, { status: 404 });
