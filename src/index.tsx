import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import type { Ambiente } from './ambiente';
import { conectar, siteConfig } from './db';
import { aleatorio, sha256 } from './comum/cripto';
import { entregarFoto } from './comum/fotos';
import { consultaSessao, tokenDaSessao } from './comum/sessao';
import { painel } from './painel/rotas';
import { conta } from './rotas/conta';
import { naoEncontrada, tela } from './rotas/tela';
import { vitrine } from './rotas/vitrine';
import { PaginaErro } from './views/paginas';

const app = new Hono<Ambiente>();

app.use(async (c, next) => {
  const url = new URL(c.req.url);
  const escreve = !['GET', 'HEAD', 'OPTIONS'].includes(c.req.method);
  // Outro site não pode mandar formulário em nome de quem está no painel. Todo
  // navegador atual envia Origin em POST; sem ele, recusa.
  if (escreve && c.req.header('origin') !== url.origin) return c.text('Envie o formulário pelo próprio site.', 403);

  const nonce = aleatorio(16);
  c.set('nonce', nonce);
  await next();
  const h = c.res.headers;
  if (h.has('Content-Security-Policy')) return; // a foto já traz a dela
  h.set('Content-Security-Policy', [
    "default-src 'self'", `script-src 'self' 'nonce-${nonce}'`, `style-src 'self' 'nonce-${nonce}'`, "style-src-attr 'unsafe-inline'",
    "img-src 'self' data: blob:", "media-src 'self' blob:", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
  ].join('; '));
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  if (url.protocol === 'https:') h.set('Strict-Transport-Security', 'max-age=31536000');
  if (!h.has('Cache-Control')) h.set('Cache-Control', 'private, no-cache');
});

app.get('/media/*', entregarFoto);

// Endereço sem barra no fim leva ao certo, para o Google não ver duas páginas.
app.use(async (c, next) => {
  const url = new URL(c.req.url);
  if (c.req.method === 'GET' && !url.pathname.endsWith('/') && !url.pathname.includes('.')) return c.redirect(`${url.pathname}/${url.search}`.replace(/^\/+/, '/'), 301);
  return next();
});

app.use(async (c, next) => {
  const db = conectar(c.env.DB);
  c.set('db', db);
  c.set('usuario', null);
  c.set('pendente', null);
  const token = tokenDaSessao(c);
  const config = db.select().from(siteConfig).where(eq(siteConfig.id, 1));
  if (token) {
    const [[site], [sessao]] = await db.batch([config, consultaSessao(db, await sha256(token))]);
    c.set('site', site!);
    if (sessao) c.set(sessao.verificada ? 'usuario' : 'pendente', sessao.usuario);
  } else c.set('site', (await config)[0]!);
  return next();
});

app.route('/', vitrine);
app.route('/conta', conta);
app.route('/painel', painel);

app.notFound((c) => (c.var.site ? naoEncontrada(c) : c.text('Não encontrado', 404)));
app.onError((erro, c) => {
  console.error(c.req.method, new URL(c.req.url).pathname, erro);
  if (!c.var.site) return c.text('O site está indisponível. Tente de novo em instantes.', 500);
  return tela(c, <PaginaErro titulo="Algo deu errado" texto="Já registramos o problema. Tente de novo em instantes." />, { status: 500 });
});

export default app;
