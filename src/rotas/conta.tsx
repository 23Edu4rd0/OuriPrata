/* Entrada da equipe. Não há conta de cliente nesta versão. */
import { and, eq, gt } from 'drizzle-orm';
import { Hono } from 'hono';
import type { Ambiente, Ctx } from '../ambiente';
import { invites, recoveryCodes, sessions, users } from '../db';
import { sha256 } from '../comum/cripto';
import { lerCorpo, um } from '../comum/formulario';
import { anotar } from '../comum/historico';
import { ip, permitido } from '../comum/limites';
import { abrirSessao, chaveValida, codigoCerto, fecharSessao, guardarSenha, senhaCerta } from '../comum/sessao';
import { agora } from '../comum/texto';
import { PaginaConvite, PaginaEntrar, PaginaVerificar } from '../views/conta';
import { avisar, naoEncontrada, tela } from './tela';

export const conta = new Hono<Ambiente>();
conta.use(async (c, next) => { await next(); c.header('Cache-Control', 'no-store'); c.header('Referrer-Policy', 'same-origin'); });

/** Só volta para dentro do painel: nunca para um endereço de fora. */
const destino = (v: string) => (/^\/painel\/[\w/-]*(\?[\w=&%-]*)?$/.test(v) ? v : '/painel/');

conta.get('/entrar/', (c) => (c.var.usuario ? c.redirect('/painel/') : tela(c, <PaginaEntrar email="" next={c.req.query('next') ?? ''} />)));
conta.post('/entrar/', async (c) => {
  const db = c.get('db');
  const f = await lerCorpo(c.req);
  const email = um(f, 'email').trim().toLowerCase().slice(0, 120);
  const next = um(f, 'next');
  const recusar = (erro: string) => tela(c, <PaginaEntrar erro={erro} email={email} next={next} />);
  // Os dois limites: um IP tentando várias contas, e vários IPs na mesma conta.
  if (!(await permitido(db, 'entrar-ip', ip(c), 20, 900)) || !(await permitido(db, 'entrar-conta', email, 30, 900))) return recusar('Muitas tentativas. Aguarde 15 minutos.');
  const [u] = await db.select().from(users).where(eq(users.email, email));
  if (!(await senhaCerta(c, u, um(f, 'chave'))) || !u) return recusar('E-mail ou senha incorretos.');
  await abrirSessao(c, u, !u.totpSecret);
  if (u.totpSecret) return c.redirect(`/conta/verificar/?next=${encodeURIComponent(destino(next))}`, 303);
  c.set('usuario', u);
  await anotar(c, 'Entrou no painel');
  return c.redirect(destino(next), 303);
});

conta.get('/verificar/', (c) => (c.var.pendente ? tela(c, <PaginaVerificar />) : c.redirect('/painel/')));
conta.post('/verificar/', async (c) => {
  const u = c.var.pendente;
  if (!u) return c.redirect('/conta/entrar/', 303);
  if (!(await permitido(c.get('db'), 'codigo', u.id, 10, 900))) return tela(c, <PaginaVerificar erro="Muitas tentativas. Aguarde 15 minutos." />);
  if (!(await codigoCerto(c, u, um(await lerCorpo(c.req), 'codigo')))) return tela(c, <PaginaVerificar erro="Código incorreto ou já usado. Espere o próximo." />);
  await abrirSessao(c, u, true);
  c.set('usuario', u);
  await anotar(c, 'Entrou no painel');
  return c.redirect(destino(c.req.query('next') ?? ''), 303);
});
conta.post('/sair/', async (c) => { await fecharSessao(c); return c.redirect('/', 303); });

// --- Link de convite ou de senha nova ----------------------------------------------

async function convite(c: Ctx) {
  const tokenHash = await sha256(c.req.param('token') ?? '');
  const [r] = await c.get('db').select({ convite: invites, email: users.email }).from(invites).leftJoin(users, eq(users.id, invites.userId))
    .where(and(eq(invites.tokenHash, tokenHash), gt(invites.expiresAt, agora())));
  return r;
}
conta.get('/convite/:token/', async (c) => {
  const r = await convite(c);
  return r ? tela(c, <PaginaConvite nome="" email="" conta={r.email ?? undefined} />) : naoEncontrada(c);
});
conta.post('/convite/:token/', async (c) => {
  const db = c.get('db');
  const r = await convite(c);
  if (!r) return naoEncontrada(c);
  const f = await lerCorpo(c.req);
  const nome = um(f, 'name').trim().slice(0, 60);
  const email = (r.email ?? um(f, 'email')).trim().toLowerCase();
  const recusar = (erro: string) => tela(c, <PaginaConvite erro={erro} nome={nome} email={email} conta={r.email ?? undefined} />);
  const chave = um(f, 'nova_chave');
  if (!chaveValida(chave)) return recusar('Escolha uma senha.');
  if (!r.email && (!nome || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120)) return recusar('Preencha nome e e-mail.');
  if (!r.email && (await db.select({ id: users.id }).from(users).where(eq(users.email, email))).length) return recusar('Já existe uma conta com este e-mail.');
  // Apagar primeiro e conferir: dois envios ao mesmo tempo não usam o link duas vezes.
  if (!(await db.delete(invites).where(eq(invites.tokenHash, r.convite.tokenHash)).returning({ t: invites.tokenHash })).length) return naoEncontrada(c);
  const passwordHash = await guardarSenha(c, email, chave);
  let u;
  if (r.convite.userId) {
    const id = r.convite.userId;
    // O link também serve para quem perdeu o celular: a verificação recomeça do zero.
    const [linhas] = await db.batch([
      db.update(users).set({ passwordHash, totpSecret: '', totpLastStep: 0 }).where(eq(users.id, id)).returning(),
      db.delete(recoveryCodes).where(eq(recoveryCodes.userId, id)),
      db.delete(sessions).where(eq(sessions.userId, id)),
    ]);
    u = linhas[0]!;
  } else [u] = await db.insert(users).values({ name: nome, email, role: r.convite.role, passwordHash }).returning();
  await abrirSessao(c, u!, true);
  c.set('usuario', u!);
  await anotar(c, r.email ? 'Criou senha nova pelo link' : 'Criou o acesso ao painel', '', true);
  avisar(c, 'Pronto. Agora ligue a verificação em duas etapas para proteger a loja.');
  return c.redirect('/painel/seguranca/', 303);
});
