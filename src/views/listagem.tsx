import type { Cartao } from '../comum/catalogo';
import { GENEROS } from '../comum/catalogo';
import { urlFoto } from '../comum/fotos';
import { cortar } from '../comum/texto';
import { Busca, Icone, Pagina, useVisita } from './base';
import { Cartoes, Paginas, Vazio, type Paginacao } from './pecas';

export type Filtros = { materiais: string[]; ocasiao: string; genero: string; ordenar: string; min: string; max: string; promocao: boolean; disponivel: boolean; ativos: number };
type Opcao = { id: number; name: string };
export type DadosListagem = {
  pecas: Cartao[]; total: number; paginas: Paginacao; filtros: Filtros;
  materiais: Opcao[]; ocasioes: Opcao[]; categorias: { name: string; slug: string }[];
  titulo: string; subtitulo?: string; textoVazio?: string;
  categoria?: string; colecao?: { image: string }; promocoes?: boolean;
  busca?: { q: string; corrigido: string; categoria: string; sugestoes: Cartao[] };
};
const marca = 'flex cursor-pointer items-center gap-3 text-ink';
const campo = 'op-field op-field--block';

function FormFiltros({ d }: { d: DadosListagem }) {
  const { site } = useVisita();
  const f = d.filtros;
  const Op = ({ v, atual, children }: { v: string; atual: string; children: unknown }) => <option value={v} selected={v === atual}>{children as never}</option>;
  return (
    <form method="get" id="filtros" class="space-y-7">
      {d.busca && <input type="hidden" name="q" value={d.busca.q} />}{d.busca?.categoria && <input type="hidden" name="categoria" value={d.busca.categoria} />}
      <div><label for="ordenar" class="op-label">Ordenar por</label><select name="ordenar" id="ordenar" class={campo}>
        <option value="">{d.busca ? 'Mais relevantes' : 'Padrão'}</option><Op v="recentes" atual={f.ordenar}>Mais recentes</Op>
        {site.showPrices && <><Op v="preco_asc" atual={f.ordenar}>Menor preço</Op><Op v="preco_desc" atual={f.ordenar}>Maior preço</Op></>}</select></div>
      {site.showPrices && <fieldset><legend class="op-label">Preço (R$)</legend><div class="flex items-center gap-2">
        <input type="text" inputmode="decimal" name="preco_min" value={f.min} placeholder="Mínimo" aria-label="Preço mínimo" class="op-field w-full min-w-0" /><span aria-hidden="true">a</span>
        <input type="text" inputmode="decimal" name="preco_max" value={f.max} placeholder="Máximo" aria-label="Preço máximo" class="op-field w-full min-w-0" /></div></fieldset>}
      {d.materiais.length > 0 && <fieldset><legend class="op-label">Material</legend><div class="space-y-3">{d.materiais.map((m) => <label class={marca}><input type="checkbox" name="material" value={m.id} checked={f.materiais.includes(String(m.id))} />{m.name}</label>)}</div></fieldset>}
      {d.ocasioes.length > 0 && <div><label for="ocasiao" class="op-label">Ocasião</label><select name="ocasiao" id="ocasiao" class={campo}><option value="">Todas</option>{d.ocasioes.map((o) => <Op v={String(o.id)} atual={f.ocasiao}>{o.name}</Op>)}</select></div>}
      <div><label for="genero" class="op-label">Para quem</label><select name="genero" id="genero" class={campo}><option value="">Todos</option>{GENEROS.map(([v, r]) => <Op v={v} atual={f.genero}>{r}</Op>)}</select></div>
      <div class="space-y-3">
        {site.showPrices && !d.promocoes && <label class={marca}><input type="checkbox" name="promocao" value="1" checked={f.promocao} />Só em promoção</label>}
        <label class={marca}><input type="checkbox" name="disponivel" value="1" checked={f.disponivel} />Só disponíveis</label>
      </div>
      <div class="flex flex-wrap gap-2"><button class="op-btn op-btn--dark op-btn--sm flex-1">Aplicar</button>{f.ativos > 0 && <a href={limpar(d)} class="op-btn op-btn--ghost op-btn--sm">Limpar</a>}</div>
    </form>
  );
}
const limpar = (d: DadosListagem) => `?${d.busca?.q ? `q=${encodeURIComponent(d.busca.q)}` : ''}`;

export function Listagem({ d }: { d: DadosListagem }) {
  const { site } = useVisita();
  const f = d.filtros;
  const Chip = ({ url, ativo, children }: { url: string; ativo: boolean; children: unknown }) => <a href={url} class={`op-chip ${ativo ? 'op-chip--on' : ''}`} aria-current={ativo ? 'page' : undefined}>{children as never}</a>;
  const vazio = d.busca?.q ? `Nada encontrado para “${d.busca.q}”` : f.ativos ? 'Nenhuma peça com esses filtros' : d.textoVazio ?? 'Nenhuma peça por aqui ainda';
  const dica = f.ativos ? 'Tente remover algum filtro.' : d.busca ? 'Tente palavras mais simples, como “brinco prata”, ou conte sua ideia e criamos a peça para você.' : 'Veja as outras joias ou peça uma sob medida.';
  return (
    <Pagina titulo={d.titulo} descricao={cortar(d.subtitulo || site.metaDescription, 155)} cabeca={d.busca && <meta name="robots" content="noindex" />}>
      <div class="op-container pb-20">
        <header class="pb-6 pt-10 md:pt-14">
          {d.colecao?.image && <img src={urlFoto(d.colecao.image)} alt="" class="mb-8 aspect-[16/7] w-full rounded-painel object-cover md:aspect-[16/5]" />}
          <h1 class="op-h1">{d.titulo}</h1>
          {d.subtitulo && <p class="op-lead mt-3">{d.subtitulo}</p>}
          {d.busca?.corrigido && <p class="mt-3">Mostrando resultados para <strong class="text-ink">{d.busca.corrigido}</strong>.</p>}
        </header>
        {d.busca ? <div class="mb-6 max-w-xl"><Busca id="busca-pagina" /></div> : !d.colecao && (
          <nav class="op-trilho -mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" aria-label="Categorias">
            <Chip url="/colecao/" ativo={!d.categoria && !d.promocoes}>Todas</Chip>{d.categorias.map((c) => <Chip url={`/categoria/${c.slug}/`} ativo={d.categoria === c.slug}>{c.name}</Chip>)}
          </nav>
        )}
        <div class="border-t border-ink/10 pt-6 lg:grid lg:grid-cols-[240px_1fr] lg:gap-12">
          <aside aria-label="Filtros"><details id="filtrosCaixa" class="mb-6 lg:mb-0">
            <summary class="op-btn op-btn--ghost op-btn--sm w-full list-none lg:hidden [&::-webkit-details-marker]:hidden"><Icone i="sliders" />Filtrar e ordenar{f.ativos > 0 && ` (${f.ativos})`}</summary>
            <div class="pt-6 lg:pt-0"><FormFiltros d={d} /></div>
          </details></aside>
          <div>
            <p class="mb-5 text-sm text-ink/70" role="status">{d.total} peça{d.total === 1 ? '' : 's'}</p>
            {d.pecas.length > 0
              ? <><div class="grid grid-cols-2 gap-x-4 gap-y-9 md:grid-cols-3 md:gap-x-6 xl:grid-cols-4"><Cartoes pecas={d.pecas} /></div><Paginas p={d.paginas} /></>
              : <>
                <Vazio titulo={vazio} texto={dica}>{f.ativos ? <a class="op-btn op-btn--dark op-btn--sm" href={limpar(d)}>Limpar filtros</a> : <a class="op-btn op-btn--dark op-btn--sm" href="/colecao/">Ver todas as joias</a>}<a class="op-btn op-btn--ghost op-btn--sm" href="/consulta-personalizada/">Pedir sob medida</a></Vazio>
                {d.busca && d.busca.sugestoes.length > 0 && <><h2 class="op-h3 mb-6 mt-12">Você pode gostar</h2><div class="grid grid-cols-2 gap-x-4 gap-y-9 md:grid-cols-4 md:gap-x-6"><Cartoes pecas={d.busca.sugestoes} /></div></>}
              </>}
          </div>
        </div>
      </div>
    </Pagina>
  );
}
