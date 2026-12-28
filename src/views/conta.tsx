import type { Child } from 'hono/jsx';
import { Pagina } from './base';
import { Alerta } from './campos';

const Caixa = ({ titulo, children }: { titulo: string; children: Child }) => (
  <Pagina titulo={titulo} semFlutuantes scripts={['entrar']} cabeca={<meta name="robots" content="noindex" />}>
    <div class="op-container py-12 md:py-20"><div class="mx-auto max-w-md"><h1 class="op-h1">{titulo}</h1><div class="mt-6">{children}</div></div></div>
  </Pagina>
);
/** O campo não tem `name`: o navegador deriva a chave e só ela é enviada. */
export function CampoSenha({ nova, rotulo, s = '' }: { nova?: boolean; rotulo?: string; s?: string }) {
  const id = (nova ? 'nova_senha' : 'senha') + s;
  return (
    <div><label for={id} class="op-label">{rotulo ?? (nova ? 'Senha nova' : 'Senha')}</label>
      <input type="password" id={id} class="op-field op-field--block" autocomplete={nova ? 'new-password' : 'current-password'} data-senha={nova ? 'nova_chave' : 'chave'} minlength={nova ? 12 : undefined} required />
      {nova && <p class="op-help">Pelo menos 12 letras. Uma frase curta é fácil de lembrar e difícil de adivinhar.</p>}
      <input type="hidden" name={nova ? 'nova_chave' : 'chave'} /></div>
  );
}
export const CampoCodigo = ({ rotulo = 'Código do aplicativo', s = '' }: { rotulo?: string; s?: string }) => (
  <div><label for={`codigo${s}`} class="op-label">{rotulo}</label><input id={`codigo${s}`} name="codigo" class="op-field op-field--block" autocomplete="one-time-code" maxlength={20} required /></div>
);
export const AvisoSenha = () => <p data-aviso role="status" class="op-error empty:hidden"></p>;
export const SemJs = () => <noscript><p class="op-alert op-alert--warn">Ligue o JavaScript do navegador para continuar.</p></noscript>;

export const PaginaEntrar = ({ erro, email, next }: { erro?: string; email: string; next: string }) => (
  <Caixa titulo="Entrar no painel"><form method="post" class="op-panel space-y-5" data-senhas>
    <Alerta texto={erro} /><SemJs /><input type="hidden" name="next" value={next} />
    <div><label for="email" class="op-label">E-mail</label><input id="email" name="email" type="email" value={email} data-email class="op-field op-field--block" autocomplete="username" required /></div>
    <CampoSenha /><AvisoSenha /><button class="op-btn op-btn--primary w-full">Entrar</button></form>
    <p class="mt-6 text-sm">Esqueceu a senha? Peça a um dono da loja um link novo, em Equipe.</p></Caixa>
);
export const PaginaVerificar = ({ erro }: { erro?: string }) => (
  <Caixa titulo="Código de verificação"><p class="mb-6">Abra o aplicativo autenticador no celular e digite o código da loja. Sem o celular? Use um código de reserva.</p>
    <form method="post" class="op-panel space-y-5"><Alerta texto={erro} /><CampoCodigo rotulo="Código" /><button class="op-btn op-btn--primary w-full">Continuar</button></form>
    <form method="post" action="/conta/sair/" class="mt-6 text-center"><button class="op-link">Sair</button></form></Caixa>
);
export const PaginaConvite = ({ erro, nome, email, conta }: { erro?: string; nome: string; email: string; conta?: string }) => (
  <Caixa titulo={conta ? 'Criar senha nova' : 'Criar seu acesso'}><form method="post" class="op-panel space-y-5" data-senhas data-email-fixo={conta}>
    <Alerta texto={erro} /><SemJs />
    {conta ? <p>Conta: <strong class="text-ink">{conta}</strong></p> : <>
      <div><label for="name" class="op-label">Seu nome</label><input id="name" name="name" value={nome} maxlength={60} class="op-field op-field--block" autocomplete="name" required /></div>
      <div><label for="email" class="op-label">E-mail</label><input id="email" name="email" type="email" value={email} data-email maxlength={120} class="op-field op-field--block" autocomplete="username" required /></div></>}
    <CampoSenha nova rotulo="Senha" /><AvisoSenha /><button class="op-btn op-btn--primary w-full">Salvar e entrar</button></form></Caixa>
);
