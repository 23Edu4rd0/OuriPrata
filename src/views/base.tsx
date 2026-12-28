/* Moldura das páginas públicas: cabeçalho, rodapé, menu e botões flutuantes. */
import { createContext, useContext, type Child } from 'hono/jsx';
import { raw } from 'hono/html';
import type { Site } from '../db';
import type { Ctx } from '../ambiente';
import { urlFoto } from '../comum/fotos';
import { variaveisCss } from '../comum/tema';
import { diaDeHoje, linkWhatsapp, mostrarWhatsapp } from '../comum/texto';

export type Aviso = { tipo: 'ok' | 'erro' | 'atencao'; texto: string };
export type Visita = { site: Site; nonce: string; caminho: string; origem: string; daEquipe: boolean; busca: string; aviso: Aviso | null };
export const Contexto = createContext<Visita>(null as unknown as Visita);
export const useVisita = () => useContext(Contexto);

export const arquivo = (caminho: string) => `/static/assets/${caminho}`;
export const Icone = ({ i, classe = '' }: { i: string; classe?: string }) => <i class={`bi bi-${i} ${classe}`} aria-hidden="true"></i>;

export function Cabeca({ titulo, children }: { titulo: string; children?: Child }) {
  const { site, nonce } = useVisita();
  return (
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>{titulo}</title>
      {children}
      <link rel="icon" href={site.logo ? urlFoto(site.logo) : arquivo('landing_page/favicon.svg')} />
      <link rel="stylesheet" href="/static/vendor/fonts/fonts.css" />
      <link rel="stylesheet" href="/static/vendor/bootstrap-icons/bootstrap-icons.min.css" />
      <link rel="stylesheet" href="/static/css/site.css" />
      <style nonce={nonce}>{raw(`:root{${variaveisCss(site.palette, site.accentColor, site.headingFont)}}`)}</style>
    </head>
  );
}

export function documento(c: Ctx, visita: Visita, conteudo: Child) {
  return c.html(raw(`<!DOCTYPE html>${String(<Contexto.Provider value={visita}>{conteudo}</Contexto.Provider>)}`));
}

export function Avisos() {
  const { aviso } = useVisita();
  if (!aviso) return null;
  const classe = { ok: 'op-alert--ok', erro: 'op-alert--bad', atencao: 'op-alert--warn' }[aviso.tipo];
  return (
    <div class="fixed inset-x-4 top-24 z-[90] mx-auto flex max-w-md flex-col gap-2 md:left-auto md:right-6 md:mx-0" role="status">
      <div data-toast class={`op-alert animate-surge items-start shadow-soft ${classe}`}>
        <Icone i={aviso.tipo === 'ok' ? 'check-circle' : 'exclamation-circle'} classe="text-lg leading-none" />
        <span class="flex-1">{aviso.texto}</span>
        <button type="button" data-toast-close class="-m-2 p-2 leading-none" aria-label="Fechar aviso"><Icone i="x-lg" /></button>
      </div>
    </div>
  );
}
export const PularParaConteudo = () => (
  <a href="#conteudo" class="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-controle focus:bg-ink focus:px-5 focus:py-3 focus:text-white">Ir para o conteúdo</a>
);

export function Busca({ id, classe = '' }: { id: string; classe?: string }) {
  return (
    <form method="get" action="/buscar/" role="search" data-busca class={`relative ${classe}`}>
      <label for={id} class="sr-only">Buscar joias</label>
      <input type="search" name="q" id={id} value={useVisita().busca} maxlength={120} placeholder="Busque: anel de prata até 200" autocomplete="off"
        role="combobox" aria-expanded="false" aria-controls={`${id}-lista`} aria-autocomplete="list" class="op-field op-field--block rounded-controle pr-12" />
      <button type="submit" class="absolute right-1 top-1 flex h-10 w-10 items-center justify-center rounded-full text-ink hover:bg-ink/5" aria-label="Buscar"><Icone i="search" /></button>
      <div id={`${id}-lista`} role="listbox" aria-label="Sugestões" hidden class="absolute inset-x-0 top-full z-50 mt-2 max-h-[70vh] overflow-y-auto rounded-painel border border-ink/10 bg-white p-2 text-left shadow-soft"></div>
    </form>
  );
}

function Marca() {
  const { site } = useVisita();
  if (site.logo) return <img src={urlFoto(site.logo)} alt={site.brandName} class="h-9 w-auto max-w-[180px] object-contain md:h-11" />;
  return (
    <>
      <span class="block font-serif text-t3 font-semibold leading-none text-ink">{site.brandName}</span>
      {site.brandTagline && <span class="mt-1 block text-xs leading-none text-gold-700">{site.brandTagline}</span>}
    </>
  );
}

function Links({ classe }: { classe: string }) {
  const { site, caminho } = useVisita();
  const itens: [string, string, boolean][] = [
    ['/colecao/', 'Joias', true], ['/colecoes/', 'Coleções', true], ['/promocoes/', 'Promoções', site.showPrices],
    ['/provador/', 'Provador', site.tryOnActive], ['/consulta-personalizada/', 'Sob medida', true], ['/sobre/', 'Sobre', true],
  ];
  return <>{itens.filter((i) => i[2]).map(([url, nome]) => <a href={url} class={classe} aria-current={caminho === url ? 'page' : undefined}>{nome}</a>)}</>;
}

function Topo() {
  const { site, daEquipe } = useVisita();
  const itemMenu = 'border-b border-ink/10 py-4 font-serif text-t3';
  return (
    <>
      {site.announcementActive && site.announcementText && (
        <div class="bg-ink px-4 py-2.5 text-center text-sm text-white">
          {site.announcementUrl ? <a href={site.announcementUrl} class="underline decoration-white/40 underline-offset-4 hover:decoration-white">{site.announcementText}</a> : site.announcementText}
        </div>
      )}
      <header class="sticky top-0 z-40 border-b border-ink/10 bg-cream-50/95 backdrop-blur">
        <div class="op-container flex h-[72px] items-center gap-2 md:h-20 lg:gap-6">
          <button type="button" id="navToggle" class="op-icon-btn -ml-2 lg:hidden" aria-label="Abrir menu" aria-expanded="false" aria-controls="navDrawer"><Icone i="list" classe="text-2xl" /></button>
          <a href="/" class="mr-auto shrink-0 lg:mr-4" aria-label={`${site.brandName}, página inicial`}><Marca /></a>
          <nav class="hidden items-center gap-6 lg:flex xl:gap-8" aria-label="Principal">
            <Links classe="border-b-2 border-transparent py-1 text-sm font-medium text-ink/80 transition-colors hover:text-ink aria-[current=page]:border-gold-600 aria-[current=page]:text-ink" />
          </nav>
          <div class="ml-auto hidden w-full max-w-[290px] xl:block"><Busca id="busca-topo" /></div>
          <div class="-mr-2 flex items-center lg:ml-auto xl:ml-0">
            <button type="button" id="searchToggle" class="op-icon-btn xl:hidden" aria-label="Buscar" aria-expanded="false" aria-controls="searchPanel"><Icone i="search" classe="text-lg" /></button>
            <a href="/favoritos/" class="op-icon-btn" aria-label="Favoritos"><Icone i="heart" classe="text-lg" /><span data-wishlist-count class="op-count" hidden></span></a>
            {daEquipe && <a href="/painel/" class="op-icon-btn hidden sm:inline-flex" aria-label="Painel da loja"><Icone i="gear" classe="text-lg" /></a>}
            <a href="/carrinho/" class="op-icon-btn" aria-label="Lista de interesse"><Icone i="bag" classe="text-lg" /><span data-cart-count class="op-count" hidden></span></a>
          </div>
        </div>
        <div id="searchPanel" hidden class="border-t border-ink/10 bg-cream-50 xl:!hidden"><div class="op-container py-3"><Busca id="busca-movel" /></div></div>
      </header>
      <dialog id="navDrawer" class="m-0 h-dvh max-h-none w-[86vw] max-w-[360px] bg-cream-50 p-0 text-ink shadow-soft backdrop:bg-ink/50" aria-label="Menu">
        <div class="flex h-[72px] items-center justify-between border-b border-ink/10 px-5"><span><Marca /></span><button type="button" id="drawerClose" class="op-icon-btn -mr-2" aria-label="Fechar menu"><Icone i="x-lg" classe="text-lg" /></button></div>
        <nav class="flex flex-col px-5 py-3" aria-label="Menu">
          <a href="/" class={itemMenu}>Início</a><Links classe={itemMenu} /><a href="/contato/" class={itemMenu}>Contato</a>
          {daEquipe && <a href="/painel/" class="flex items-center gap-3 py-5 text-base font-medium"><Icone i="gear" classe="text-xl" />Painel da loja</a>}
        </nav>
      </dialog>
    </>
  );
}

function Rodape() {
  const { site } = useVisita();
  const zap = linkWhatsapp(site.whatsapp);
  const redes: [string, string, string][] = [[site.instagram, 'instagram', 'Instagram'], [site.facebook, 'facebook', 'Facebook'], [site.tiktok, 'tiktok', 'TikTok'], [zap, 'whatsapp', 'WhatsApp']];
  const Coluna = ({ titulo, links }: { titulo: string; links: [string, string][] }) => (
    <nav aria-label={titulo}><h2 class="mb-3 text-base font-semibold text-white">{titulo}</h2><ul class="space-y-2.5">{links.map(([url, nome]) => <li><a class="hover:text-white" href={url}>{nome}</a></li>)}</ul></nav>
  );
  const endereco = <>{site.address}<br />{site.city}</>;
  return (
    <footer class="mt-10 bg-ink text-white/75">
      <div class="op-container grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1.3fr]">
        <div class="max-w-xs">
          <p class="font-serif text-t3 font-medium text-white">{site.brandName}</p>
          <p class="mt-3 leading-relaxed">{site.footerText}</p>
          <div class="-ml-2.5 mt-4 flex">{redes.filter((r) => r[0]).map(([url, icone, nome]) => <a href={url} target="_blank" rel="noopener" class="flex h-11 w-11 items-center justify-center text-xl hover:text-white" aria-label={nome}><Icone i={icone} /></a>)}</div>
        </div>
        <Coluna titulo="Loja" links={[['/colecao/', 'Todas as joias'], ['/colecoes/', 'Coleções'], ...(site.showPrices ? [['/promocoes/', 'Promoções'] as [string, string]] : []), ['/consulta-personalizada/', 'Joia sob medida']]} />
        <Coluna titulo="Ajuda" links={[['/perguntas-frequentes/', 'Perguntas frequentes'], ['/trocas-e-devolucoes/', 'Trocas e devoluções'], ['/politica-de-privacidade/', 'Privacidade'], ['/termos-de-uso/', 'Termos de uso']]} />
        <div>
          <h2 class="mb-3 text-base font-semibold text-white">Contato</h2>
          <ul class="space-y-2.5">
            {zap && <li><a class="hover:text-white" href={zap} target="_blank" rel="noopener">WhatsApp {mostrarWhatsapp(site.whatsapp)}</a></li>}
            {site.email && <li><a class="break-all hover:text-white" href={`mailto:${site.email}`}>{site.email}</a></li>}
            {site.address && <li>{site.mapsUrl ? <a class="hover:text-white" href={site.mapsUrl} target="_blank" rel="noopener">{endereco}</a> : endereco}</li>}
            {site.openingHours && <li>{site.openingHours}</li>}
            <li><a class="underline decoration-white/40 underline-offset-4 hover:text-white" href="/contato/">Enviar mensagem</a></li>
          </ul>
        </div>
      </div>
      <div class="border-t border-white/10"><div class="op-container py-6 pb-24 text-sm md:pb-6">© {diaDeHoje().slice(0, 4)} {site.legalName || site.brandName}{site.legalDocument && ` · CNPJ/CPF ${site.legalDocument}`}</div></div>
    </footer>
  );
}

function Flutuantes() {
  const { site } = useVisita();
  const zap = linkWhatsapp(site.whatsapp);
  const caixa = 'fixed bottom-4 right-4 z-30 flex flex-col items-end gap-3 md:bottom-6 md:right-6';
  if (!site.assistantActive) {
    return zap ? <div class={caixa}><a href={zap} target="_blank" rel="noopener" class="flex h-14 w-14 items-center justify-center rounded-full bg-whatsapp text-2xl text-white shadow-soft" aria-label="Fale conosco no WhatsApp"><Icone i="whatsapp" /></a></div> : null;
  }
  return (
    <>
      <div class={caixa}><button type="button" id="assistantToggle" class="flex h-14 min-w-14 items-center justify-center gap-2 rounded-full bg-ink md:px-5 text-sm font-medium text-white shadow-soft transition-colors hover:bg-gold-700" aria-haspopup="dialog"><Icone i="chat-dots" classe="text-xl" /><span class="sr-only md:not-sr-only">Ajuda</span></button></div>
      <section id="assistantPanel" hidden role="dialog" aria-labelledby="assistantTitle" class="fixed inset-x-0 bottom-0 z-[60] flex h-[85dvh] flex-col overflow-hidden rounded-t-painel border border-ink/10 bg-cream-50 shadow-soft sm:inset-x-auto sm:bottom-6 sm:right-6 sm:h-[600px] sm:max-h-[calc(100dvh-3rem)] sm:w-[400px] sm:rounded-painel">
        <header class="flex items-center gap-3 bg-ink py-3 pl-5 pr-3 text-white">
          <div class="flex-1"><h2 id="assistantTitle" class="font-serif text-t3 font-medium leading-none text-white">{site.assistantName}</h2><p class="mt-1 text-xs text-white/75">Assistente automática da {site.brandName}</p></div>
          <button type="button" id="assistantClose" class="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10" aria-label="Fechar conversa"><Icone i="x-lg" /></button>
        </header>
        <div id="assistantLog" class="flex-1 space-y-4 overflow-y-auto p-4" role="log" aria-live="polite" data-greeting={site.assistantGreeting}></div>
        <div id="assistantHints" class="op-trilho flex gap-2 overflow-x-auto px-4 pb-3">
          {site.showPrices && <button type="button" class="op-chip" data-pergunta="Tem alguma promoção?">Promoções</button>}
          <button type="button" class="op-chip" data-pergunta="Como descubro o tamanho do meu anel?">Tamanho do anel</button>
          <button type="button" class="op-chip" data-pergunta="Como faço para comprar?">Como comprar</button>
        </div>
        <form id="assistantForm" class="flex gap-2 border-t border-ink/10 bg-white p-3">
          <label for="assistantInput" class="sr-only">Sua pergunta</label>
          <input id="assistantInput" type="text" maxlength={500} autocomplete="off" placeholder="Escreva sua pergunta" class="op-field min-w-0 flex-1 rounded-full" />
          <button type="submit" class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gold-700 text-white hover:bg-ink disabled:opacity-45" aria-label="Enviar"><Icone i="arrow-up" classe="text-xl" /></button>
        </form>
        <p class="bg-white px-4 pb-3 text-xs text-ink/65">Respostas automáticas. Não envie dados pessoais.{zap && <> Prefere uma pessoa? <a class="op-link" href={zap} target="_blank" rel="noopener">WhatsApp</a></>}</p>
      </section>
    </>
  );
}

type Pagina = { titulo?: string; descricao?: string; cabeca?: Child; og?: Child; scripts?: string[]; semFlutuantes?: boolean; children?: Child };
export function Pagina({ titulo, descricao, cabeca, og, scripts = [], semFlutuantes, children }: Pagina) {
  const { site, daEquipe } = useVisita();
  const js = ['base', 'cart', 'wishlist', 'search', ...(daEquipe ? [] : ['medir']), ...(site.assistantActive && !semFlutuantes ? ['assistant'] : []), ...scripts];
  return (
    <html lang="pt-br">
      <Cabeca titulo={titulo ? `${titulo} — ${site.brandName}` : `${site.brandName} — ${site.brandTagline}`}>
        <meta name="description" content={descricao || site.metaDescription} />
        <meta property="og:site_name" content={site.brandName} />
        <meta property="og:locale" content="pt_BR" />
        {og ?? <><meta property="og:type" content="website" /><meta property="og:title" content={titulo || site.brandName} /><meta property="og:description" content={descricao || site.metaDescription} /></>}
        {cabeca}
      </Cabeca>
      <body data-quote-url="/carrinho/cotar/" data-suggest-url="/buscar/sugestoes/" data-search-url="/buscar/" data-assistant-url="/assistente/" data-medir-url="/medir/">
        <PularParaConteudo />
        <Topo />
        <Avisos />
        <main id="conteudo" tabindex={-1} class="outline-none">{children}</main>
        <Rodape />
        {!semFlutuantes && <Flutuantes />}
        {js.map((s) => <script src={arquivo(`js/${s}.js`)} defer></script>)}
      </body>
    </html>
  );
}
