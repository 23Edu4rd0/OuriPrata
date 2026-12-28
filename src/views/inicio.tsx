import type { Site } from '../db';
import type { Cartao } from '../comum/catalogo';
import { urlFoto, urlMiniatura } from '../comum/fotos';
import { arquivo, Icone, Pagina, useVisita } from './base';
import { CabecalhoSecao, Carrossel, CartaoColecao, Perguntas, type ColecaoCartao } from './pecas';

type Secao = { key: string; title: string; subtitle: string };
export type DadosInicio = {
  secoes: Secao[];
  vantagens: { text: string; icon: string }[];
  categorias: { name: string; slug: string; image: string; total: number }[];
  lancamentos: Cartao[]; destaques: Cartao[]; promocoes: Cartao[];
  estacao: { name: string; slug: string; image: string; description: string; seasonLabel: string } | undefined;
  pecasEstacao: Cartao[];
  colecoes: ColecaoCartao[];
  depoimentos: { name: string; city: string; text: string; rating: number }[];
  perguntas: { question: string; answer: string }[];
  temProvador: boolean;
};

const Bloco = ({ classe = '', children }: { classe?: string; children: unknown }) => <section class={`op-section ${classe}`}><div class="op-container">{children}</div></section>;
const FOTO_PADRAO: Record<string, string> = { aneis: 'cat-aneis', brincos: 'cat-brincos', colares: 'cat-colares' };
const zoom = 'h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]';

/** Cada seção some sozinha quando não tem o que mostrar. */
const SECOES: Record<string, (s: Secao, d: DadosInicio, site: Site) => unknown> = {
  vantagens: (_, d) => d.vantagens.length > 0 && (
    <section class="border-b border-ink/10 bg-prata-100" aria-label="Vantagens"><ul class="op-container op-trilho flex gap-x-10 gap-y-3 overflow-x-auto py-5 md:flex-wrap md:justify-between">
      {d.vantagens.map((v) => <li class="flex shrink-0 items-center gap-2.5 text-sm font-medium text-ink"><Icone i={v.icon} classe="text-lg text-gold-700" />{v.text}</li>)}
    </ul></section>
  ),
  categorias: (s, d) => d.categorias.length > 0 && (
    <Bloco>
      <CabecalhoSecao titulo={s.title || 'Categorias'} texto={s.subtitle} link="/colecao/" rotulo="Ver todas as joias" />
      <ul class={`grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6 ${d.categorias.length === 4 ? 'lg:grid-cols-4' : d.categorias.length > 4 ? 'lg:grid-cols-5' : ''}`}>
        {d.categorias.map((c) => (
          <li class="group relative">
            <div class="aspect-[4/5] overflow-hidden rounded-controle bg-prata-100">
              {c.image || FOTO_PADRAO[c.slug]
                ? <img src={c.image ? urlMiniatura(c.image) : arquivo(`landing_page/${FOTO_PADRAO[c.slug]}.webp`)} alt="" loading="lazy" class={zoom} />
                : <div class="flex h-full items-center justify-center bg-gradient-to-br from-prata-100 to-prata-200 font-serif text-display text-ink/25" aria-hidden="true">{c.name[0]}</div>}
            </div>
            <p class="mt-3 font-serif text-t3 font-medium text-ink"><a href={`/categoria/${c.slug}/`} class="after:absolute after:inset-0 after:content-['']">{c.name}</a></p>
            <p class="text-sm text-ink/65">{c.total} peça{c.total === 1 ? '' : 's'}</p>
          </li>
        ))}
      </ul>
    </Bloco>
  ),
  lancamentos: (s, d) => d.lancamentos.length > 0 && <Bloco classe="pt-0"><CabecalhoSecao titulo={s.title || 'Lançamentos'} texto={s.subtitle} link="/colecao/?ordenar=recentes" rotulo="Ver lançamentos" /><Carrossel pecas={d.lancamentos} /></Bloco>,
  promocoes: (s, d) => d.promocoes.length > 0 && <Bloco classe="bg-cream-100"><CabecalhoSecao titulo={s.title || 'Promoções'} texto={s.subtitle} link="/promocoes/" rotulo="Ver todas as ofertas" /><Carrossel pecas={d.promocoes} /></Bloco>,
  destaques: (s, d) => d.destaques.length > 0 && <Bloco><CabecalhoSecao titulo={s.title || 'Peças em destaque'} texto={s.subtitle} link="/colecao/" rotulo="Ver todas" /><Carrossel pecas={d.destaques} /></Bloco>,
  estacao: (s, d) => d.estacao && d.pecasEstacao.length > 0 && (
    <Bloco>
      <div class={`mb-10 grid items-center gap-8 ${d.estacao.image ? 'md:grid-cols-2 lg:gap-16' : ''}`}>
        {d.estacao.image && <img src={urlFoto(d.estacao.image)} alt="" loading="lazy" class="aspect-[5/4] w-full rounded-painel object-cover" />}
        <div><p class="font-medium text-gold-700">{d.estacao.seasonLabel || s.title}</p><h2 class="op-h2 mt-2">{d.estacao.name}</h2>{d.estacao.description && <p class="op-lead mt-4">{d.estacao.description}</p>}<a href={`/colecoes/${d.estacao.slug}/`} class="op-btn op-btn--ghost mt-6">Ver a coleção</a></div>
      </div>
      <Carrossel pecas={d.pecasEstacao} />
    </Bloco>
  ),
  provador: (s, d, site) => site.tryOnActive && d.temProvador && (
    <Bloco><div class="grid overflow-hidden rounded-painel bg-ink md:grid-cols-2">
      <div class="flex flex-col justify-center p-7 md:p-12 lg:p-16">
        <h2 class="op-h2 text-white">{s.title || 'Veja em você antes de escolher'}</h2>
        <p class="mt-4 max-w-[46ch] leading-relaxed text-white/80 md:text-lg">{s.subtitle}</p>
        <p class="mt-5 flex items-center gap-2 text-sm text-white/80"><Icone i="lock" />Sua foto não sai do seu aparelho.</p>
        <a href="/provador/" class="op-btn op-btn--light mt-7 self-start">Abrir o provador</a>
      </div>
      <div class="relative min-h-[320px] bg-prata-100"><img src={arquivo('provador/busto.svg')} alt="" loading="lazy" class="absolute inset-0 h-full w-full object-cover object-[50%_30%]" /></div>
    </div></Bloco>
  ),
  colecoes: (s, d) => d.colecoes.length > 0 && (
    <Bloco classe="bg-prata-100"><CabecalhoSecao titulo={s.title || 'Coleções'} texto={s.subtitle} link="/colecoes/" rotulo="Ver todas as coleções" />
      <div class={`grid gap-5 ${d.colecoes.length === 2 ? 'md:grid-cols-2' : d.colecoes.length > 2 ? 'md:grid-cols-3' : ''}`}>{d.colecoes.map((col) => <CartaoColecao col={col} />)}</div></Bloco>
  ),
  depoimentos: (s, d) => d.depoimentos.length > 0 && (
    <Bloco><CabecalhoSecao titulo={s.title || 'Quem usa, aprova'} texto={s.subtitle} />
      <ul class="op-trilho -mx-4 flex snap-x scroll-px-4 gap-5 overflow-x-auto px-4 md:mx-0 md:grid md:grid-cols-3 md:px-0">
        {d.depoimentos.map((t) => (
          <li class="flex w-[82vw] shrink-0 snap-center flex-col border-t border-ink/20 pt-6 md:w-auto">
            <p class="text-gold-600" role="img" aria-label={`Nota ${t.rating} de 5`}>{[1, 2, 3, 4, 5].map((i) => <Icone i={i <= t.rating ? 'star-fill' : 'star'} classe="mr-0.5" />)}</p>
            <blockquote class="mt-4 flex-1 font-serif text-t3 leading-snug text-ink">{t.text}</blockquote>
            <p class="mt-5 text-ink"><span class="font-medium">{t.name}</span>{t.city && <span class="text-ink/65">, {t.city}</span>}</p>
          </li>
        ))}
      </ul></Bloco>
  ),
  consulta: (s) => (
    <section class="op-section"><div class="op-container grid items-center gap-8 md:grid-cols-2 lg:gap-16">
      <img src={arquivo('landing_page/cat-aneis.webp')} alt="" loading="lazy" class="aspect-[5/4] w-full rounded-painel object-cover" />
      <div><h2 class="op-h2">{s.title || 'Uma joia criada para você'}</h2><p class="op-lead mt-4">{s.subtitle}</p><a href="/consulta-personalizada/" class="op-btn op-btn--primary mt-7">Contar minha ideia</a></div>
    </div></section>
  ),
  perguntas: (s, d) => d.perguntas.length > 0 && (
    <section class="op-section pt-0"><div class="op-container grid gap-6 lg:grid-cols-[1fr_2fr]">
      <div><h2 class="op-h2">{s.title || 'Perguntas frequentes'}</h2>{s.subtitle && <p class="mt-3">{s.subtitle}</p>}<a href="/perguntas-frequentes/" class="op-link mt-4 inline-block">Ver todas</a></div>
      <Perguntas perguntas={d.perguntas} />
    </div></section>
  ),
};

export function Inicio({ d }: { d: DadosInicio }) {
  const { site } = useVisita();
  const foto = site.heroImage ? urlFoto(site.heroImage) : arquivo('landing_page/hero.webp');
  return (
    <Pagina cabeca={<link rel="preload" as="image" href={foto} media={site.heroImageMobile ? '(min-width: 768px)' : undefined} />}>
      <section class="relative isolate flex min-h-[560px] items-end overflow-hidden bg-ink md:min-h-[min(640px,82vh)] md:items-center">
        <picture class="contents">
          {site.heroImageMobile && <source media="(max-width: 767px)" srcset={urlFoto(site.heroImageMobile)} />}
          <img src={foto} alt="" fetchpriority="high" class={`absolute inset-0 -z-20 h-full w-full object-cover ${site.heroImage ? 'object-center' : 'object-[50%_62%] md:left-auto md:w-[68%]'}`} />
        </picture>
        <div class={`absolute inset-0 -z-10 bg-gradient-to-t from-ink via-ink/55 to-transparent md:bg-gradient-to-r ${site.heroImage ? 'md:from-ink/85 md:via-ink/45' : 'md:from-[33%] md:via-ink/60 md:via-50% md:to-[80%]'}`}></div>
        <div class="op-container pb-12 pt-56 md:py-20">
          <h1 class="max-w-[13ch] font-serif text-display font-medium tracking-[-.015em] text-white">{site.heroTitle}</h1>
          {site.heroSubtitle && <p class="mt-5 max-w-[42ch] text-lg leading-relaxed text-white/85">{site.heroSubtitle}</p>}
          <div class="mt-8 flex flex-wrap gap-3">
            {site.heroButton && <a href={site.heroButtonUrl || '/colecao/'} class="op-btn op-btn--light">{site.heroButton}</a>}
            {site.tryOnActive && d.temProvador && <a href="/provador/" class="op-btn border-white/50 text-white hover:bg-white hover:text-ink">Provar na tela</a>}
          </div>
        </div>
      </section>
      {d.secoes.map((s) => SECOES[s.key]?.(s, d, site)) as never}
    </Pagina>
  );
}
