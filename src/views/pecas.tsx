/* Partes que se repetem: cartão, preço, carrossel, paginação, perguntas. */
import type { Child } from 'hono/jsx';
import { desconto, esgotada, novidade, promocaoValida, urlPeca, type Cartao } from '../comum/catalogo';
import { urlMiniatura } from '../comum/fotos';
import { brl } from '../comum/texto';
import { Icone, useVisita } from './base';

export function Preco({ p, classe }: { p: Pick<Cartao, 'price' | 'promoPrice' | 'promoStartsAt' | 'promoEndsAt'>; classe: string }) {
  if (!useVisita().site.showPrices || p.price == null) return <span class={`${classe} text-ink/80`}>Sob consulta</span>;
  if (!promocaoValida(p)) return <span class={`${classe} font-semibold text-ink`}>{brl(p.price)}</span>;
  return <><span class={`${classe} font-semibold text-ink`}><span class="sr-only">Por </span>{brl(p.promoPrice)}</span> <s class="text-sm text-ink/60"><span class="sr-only">De </span>{brl(p.price)}</s></>;
}

export function CartaoPeca({ p }: { p: Cartao }) {
  const { site } = useVisita();
  const semEstoque = esgotada(p);
  return (
    <article class="group relative">
      <div class="relative aspect-[4/5] overflow-hidden rounded-controle bg-prata-100">
        {p.image
          ? <img src={urlMiniatura(p.image)} alt="" loading="lazy" decoding="async" class={`h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04] ${semEstoque ? 'opacity-60' : ''}`} />
          : <div class="flex h-full items-center justify-center text-4xl text-ink/25"><Icone i="gem" /></div>}
        <div class="absolute left-2.5 top-2.5 flex flex-col items-start gap-1.5">
          {semEstoque ? <span class="op-badge bg-white text-ink">Esgotada</span>
            : site.showPrices && promocaoValida(p) ? <span class="op-badge bg-gold-700 text-white">−{desconto(p)}%</span>
              : novidade(p) && <span class="op-badge bg-white text-ink">Novidade</span>}
        </div>
      </div>
      <div class="pt-3">
        <h3 class="line-clamp-2 text-sm font-medium leading-snug text-ink"><a href={urlPeca(p.slug)} class="after:absolute after:inset-0 after:content-['']">{p.name}</a></h3>
        <p class="mt-0.5 text-sm text-ink/65">{p.material}</p>
        <p class="mt-1.5"><Preco p={p} classe="text-base" /></p>
      </div>
      <button type="button" data-wishlist-toggle data-slug={p.slug} aria-pressed="false" aria-label={`Favoritar ${p.name}`}
        class="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-lg text-ink transition-colors hover:bg-white hover:text-gold-700 aria-pressed:text-gold-700"><Icone i="heart" /></button>
    </article>
  );
}
export const Cartoes = ({ pecas }: { pecas: Cartao[] }) => <>{pecas.map((p) => <CartaoPeca p={p} />)}</>;

export function Carrossel({ pecas }: { pecas: Cartao[] }) {
  const seta = 'absolute top-[36%] z-10 hidden h-12 w-12 items-center justify-center rounded-full bg-white text-ink shadow-soft hover:bg-ink hover:text-white md:flex [&[hidden]]:hidden';
  return (
    <div class="relative" data-carousel>
      <div data-carousel-track class="op-trilho -mx-4 flex snap-x snap-proximity scroll-px-4 gap-4 overflow-x-auto scroll-smooth px-4 pb-1 sm:mx-0 sm:px-0 md:gap-6">
        {pecas.map((p) => <div class="w-[62vw] max-w-[260px] shrink-0 snap-start sm:w-[31%] sm:max-w-none lg:w-[calc((100%-4.5rem)/4)]"><CartaoPeca p={p} /></div>)}
      </div>
      <button type="button" data-carousel-prev hidden class={`left-0 -translate-x-1/2 ${seta}`} aria-label="Peças anteriores"><Icone i="chevron-left" /></button>
      <button type="button" data-carousel-next hidden class={`right-0 translate-x-1/2 ${seta}`} aria-label="Mais peças"><Icone i="chevron-right" /></button>
    </div>
  );
}

export const CabecalhoSecao = ({ titulo, texto, link, rotulo }: { titulo: string; texto?: string; link?: string; rotulo?: string }) => (
  <div class="mb-7 flex flex-wrap items-end justify-between gap-x-8 gap-y-3 md:mb-10">
    <div><h2 class="op-h2">{titulo}</h2>{texto && <p class="mt-2 max-w-[60ch] text-ink/75">{texto}</p>}</div>
    {link && <a href={link} class="op-link">{rotulo}</a>}
  </div>
);
export const TituloPagina = ({ titulo, texto }: { titulo: string; texto?: string }) => (
  <div class="op-container pb-8 pt-10 md:pb-12 md:pt-16"><h1 class="op-h1">{titulo}</h1>{texto && <p class="op-lead mt-3">{texto}</p>}</div>
);
export const Vazio = ({ titulo, texto, children }: { titulo: string; texto: string; children?: Child }) => (
  <div class="rounded-painel bg-cream-100 px-6 py-12"><h2 class="op-h3">{titulo}</h2><p class="mt-2 max-w-[52ch]">{texto}</p><div class="mt-6 flex flex-wrap gap-3">{children}</div></div>
);
export const Perguntas = ({ perguntas }: { perguntas: { question: string; answer: string }[] }) => (
  <div class="divide-y divide-ink/15 border-y border-ink/15">
    {perguntas.map((p) => <details class="group"><summary class="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-lg font-medium text-ink [&::-webkit-details-marker]:hidden">{p.question}<Icone i="plus-lg" classe="shrink-0 transition-transform group-open:rotate-45" /></summary><p class="max-w-[68ch] whitespace-pre-line pb-6 leading-relaxed">{p.answer}</p></details>)}
  </div>
);

export type Paginacao = { atual: number; total: number; url: (n: number) => string };
/** Páginas a partir do total de itens, mantendo os filtros da URL. */
export function paginar(url: URL, itens: number, porPagina: number): Paginacao & { inicio: number } {
  const total = Math.max(Math.ceil(itens / porPagina), 1);
  const atual = Math.min(Math.max(parseInt(url.searchParams.get('pagina') ?? '1', 10) || 1, 1), total);
  return { atual, total, inicio: (atual - 1) * porPagina, url: (n) => { const q = new URLSearchParams(url.search); q.set('pagina', String(n)); return `?${q}`; } };
}
export const Paginas = ({ p }: { p: Paginacao }) => (p.total < 2 ? null : (
  <nav class="mt-12 flex items-center justify-center gap-4" aria-label="Páginas">
    {p.atual > 1 && <a class="op-btn op-btn--ghost op-btn--sm" rel="prev" href={p.url(p.atual - 1)}>Anterior</a>}
    <span class="text-sm text-ink">Página {p.atual} de {p.total}</span>
    {p.atual < p.total && <a class="op-btn op-btn--ghost op-btn--sm" rel="next" href={p.url(p.atual + 1)}>Próxima</a>}
  </nav>
));

export type ColecaoCartao = { name: string; slug: string; image: string; total: number };
export const CartaoColecao = ({ col }: { col: ColecaoCartao }) => (
  <article class="group relative flex min-h-[340px] flex-col justify-end overflow-hidden rounded-painel bg-ink p-6 md:min-h-[440px] md:p-8">
    {col.image && <img src={`/media/${col.image}`} alt="" loading="lazy" class="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]" />}
    <div class="absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/25 to-transparent"></div>
    <div class="relative"><h3 class="op-h2 text-white"><a href={`/colecoes/${col.slug}/`}>{col.name}<span class="absolute -inset-8"></span></a></h3><p class="mt-1 text-white/80">{col.total} peça{col.total === 1 ? '' : 's'}</p></div>
  </article>
);
