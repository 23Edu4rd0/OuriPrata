import { raw } from 'hono/html';
import { desconto, esgotada, GENEROS, preco, promocaoValida, provavel, quantidade, urlPeca, type Cartao } from '../comum/catalogo';
import { urlFoto, urlMiniatura } from '../comum/fotos';
import { cortar, data, decimal, hora, jsonSeguro, linkWhatsapp } from '../comum/texto';
import { Icone, Pagina, useVisita } from './base';
import { Carrossel, Preco } from './pecas';

export type DadosPeca = {
  p: Cartao & { description: string; occasion: string | null };
  tamanhos: { size: string; stock: number }[];
  fotos: string[];
  relacionadas: Cartao[];
  garantias: { text: string; icon: string }[];
};
const FECHAR = 'absolute right-4 top-4 z-10 flex h-12 w-12 items-center justify-center rounded-full bg-white text-ink';

export function PaginaPeca({ d }: { d: DadosPeca }) {
  const { site, origem, nonce } = useVisita();
  const { p } = d;
  const url = origem + urlPeca(p.slug);
  const semEstoque = esgotada(p);
  const qtd = quantidade(p);
  const oferta = site.showPrices && promocaoValida(p);
  const valor = site.showPrices ? preco(p) : null;
  const zap = linkWhatsapp(site.whatsapp, `Olá! ${semEstoque ? 'Quero saber quando esta peça volta' : 'Tenho interesse nesta peça'}: ${p.name}\n${url}`);
  const imagem = p.image ? origem + urlFoto(p.image) : '';
  const descricao = p.description ? cortar(p.description, 155) : `${p.name} em ${p.material}. ${site.brandName}.`;
  // Ficha para o Google (schema.org).
  const ficha = {
    '@context': 'https://schema.org', '@type': 'Product', name: p.name, url, description: p.description || p.name,
    brand: { '@type': 'Brand', name: site.brandName }, ...(imagem && { image: imagem }), ...(p.sku && { sku: p.sku }),
    ...(valor && { offers: { '@type': 'Offer', priceCurrency: 'BRL', price: decimal(valor), availability: `https://schema.org/${semEstoque ? 'OutOfStock' : 'InStock'}`, url } }),
  };
  const miniatura = 'h-20 w-20 shrink-0 overflow-hidden rounded-controle border-2 border-transparent aria-[current=true]:border-ink';
  const detalhes: [string, string | null | undefined][] = [
    ['Material', p.material], ['Medidas', p.dimensions], ['Peso', p.weight ? `${decimal(p.weight).replace(/\.?0+$/, '').replace('.', ',')} g` : ''],
    ['Ocasião', p.occasion], ['Para quem', GENEROS.find(([g]) => g === p.gender)?.[1]], ['Referência', p.sku],
  ];
  return (
    <Pagina titulo={p.name} descricao={descricao} scripts={['product-detail']}
      og={<><meta property="og:type" content="product" /><meta property="og:title" content={p.name} /><meta property="og:description" content={descricao} /><meta property="og:url" content={url} />{imagem && <meta property="og:image" content={imagem} />}</>}
      cabeca={<><link rel="canonical" href={url} />{!p.isActive && <meta name="robots" content="noindex" />}</>}>
      <article class="op-container pb-16 pt-6 md:pt-8" data-pagina-peca={p.slug}>
        {!p.isActive && <div class="op-alert op-alert--warn mb-6"><Icone i="eye-slash" /><span>Rascunho: só a equipe vê esta página. <a class="op-link" href={`/painel/pecas/${p.id}/`}>Editar peça</a></span></div>}
        <nav class="mb-6 text-sm text-ink/70" aria-label="Você está em"><a class="hover:text-ink" href="/colecao/">Joias</a>{p.category && <><span class="mx-2" aria-hidden="true">/</span><a class="hover:text-ink" href={`/categoria/${p.categorySlug}/`}>{p.category}</a></>}<span class="mx-2" aria-hidden="true">/</span><span class="text-ink" aria-current="page">{p.name}</span></nav>
        <div class="grid gap-8 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
          <div class="lg:sticky lg:top-28 lg:self-start" id="galeria">
            <button type="button" id="abrirZoom" class="block aspect-square w-full cursor-zoom-in overflow-hidden rounded-painel bg-prata-100" aria-label="Ampliar foto" disabled={!p.image}>
              {p.image ? <img id="fotoPrincipal" src={urlFoto(p.image)} alt={p.name} fetchpriority="high" class="h-full w-full object-cover" /> : <span class="flex h-full items-center justify-center text-6xl text-ink/25"><Icone i="gem" /></span>}
            </button>
            {p.image && d.fotos.length > 0 && <div class="op-trilho mt-3 flex gap-3 overflow-x-auto p-1" aria-label="Mais fotos">
              {[p.image, ...d.fotos].map((f, i) => <button type="button" data-foto={urlFoto(f)} aria-label={`Foto ${i + 1}`} aria-current={i === 0 ? 'true' : 'false'} class={miniatura}><img src={urlMiniatura(f)} alt="" loading="lazy" class="h-full w-full object-cover" /></button>)}
            </div>}
          </div>
          <div>
            <h1 class="op-h1">{p.name}</h1>
            <div class="mt-5 flex flex-wrap items-baseline gap-x-3"><Preco p={p} classe="text-t3" />{oferta && <span class="op-badge op-badge--gold">−{desconto(p)}%</span>}</div>
            {oferta && p.promoEndsAt && <p class="mt-2 text-sm text-ink">Promoção até {data(p.promoEndsAt).slice(0, 5)} às {hora(p.promoEndsAt)}</p>}
            {semEstoque ? <p class="mt-4"><span class="op-badge op-badge--bad">Esgotada no momento</span></p>
              : qtd !== null && qtd <= 3 && <p class="mt-4"><span class="op-badge op-badge--warn">{qtd === 1 ? 'Última unidade' : `Últimas ${qtd} unidades`}</span></p>}
            {p.description && <p class="mt-6 max-w-[60ch] whitespace-pre-line leading-relaxed">{p.description}</p>}
            <div class="mt-8 space-y-6" id="compra">
              {d.tamanhos.length > 0 && (
                <fieldset><legend class="mb-2.5 flex w-full items-center justify-between text-sm font-medium text-ink"><span>Tamanho</span><button type="button" id="abrirMedidas" class="op-link">Como medir</button></legend>
                  <div class="flex flex-wrap gap-2">{d.tamanhos.map((t) => <label class="relative"><input type="radio" name="tamanho" value={t.size} data-estoque={t.stock} class="peer sr-only" disabled={t.stock === 0} /><span class="flex min-h-[46px] min-w-[52px] cursor-pointer items-center justify-center rounded-controle border border-ink/25 bg-white px-3.5 font-medium text-ink transition-colors hover:border-ink peer-checked:border-ink peer-checked:bg-ink peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-gold-600 peer-focus-visible:ring-offset-2 peer-disabled:cursor-not-allowed peer-disabled:bg-transparent peer-disabled:text-ink/45 peer-disabled:line-through">{t.size}</span></label>)}</div>
                  <p id="avisoTamanho" class="mt-2 min-h-[1.25rem] text-sm text-ink" role="status"></p></fieldset>
              )}
              <div class="flex flex-col gap-3">
                {zap && <a href={zap} data-whatsapp-peca data-peca={p.slug} target="_blank" rel="noopener" class="op-btn op-btn--primary min-h-[54px]"><Icone i="whatsapp" />{semEstoque ? 'Perguntar quando volta' : 'Chamar no WhatsApp'}</a>}
                {!semEstoque && <button type="button" class={`op-btn ${zap ? 'op-btn--ghost' : 'op-btn--primary min-h-[54px]'}`} data-add-to-cart data-slug={p.slug} data-name={p.name} data-exige-tamanho={d.tamanhos.length ? '' : undefined}><Icone i="bag" />Adicionar à lista de interesse</button>}
                {provavel(p) && site.tryOnActive && <a href={`/provador/?peca=${p.slug}`} class="op-btn op-btn--ghost"><Icone i="person-bounding-box" />Provar na tela</a>}
                <button type="button" data-wishlist-toggle data-slug={p.slug} aria-pressed="false" class="inline-flex min-h-[44px] items-center justify-center gap-2 font-medium text-ink hover:text-gold-700"><Icone i="heart" /><span data-wishlist-label>Guardar nos favoritos</span></button>
              </div>
              {d.garantias.length > 0 && <ul class="grid gap-3 border-y border-ink/10 py-5 text-sm text-ink sm:grid-cols-3">{d.garantias.map((g) => <li class="flex items-center gap-2.5"><Icone i={g.icon} classe="text-lg text-gold-700" />{g.text}</li>)}</ul>}
            </div>
            <h2 class="op-h3 mb-3 mt-8">Detalhes</h2>
            <dl class="divide-y divide-ink/10 text-ink [&>div]:flex [&>div]:justify-between [&>div]:gap-6 [&>div]:py-3 [&_dd]:text-right [&_dt]:text-ink/70">{detalhes.filter((x) => x[1]).map(([t, v]) => <div><dt>{t}</dt><dd>{v}</dd></div>)}</dl>
          </div>
        </div>
      </article>
      {d.relacionadas.length > 0 && <section class="op-section"><div class="op-container"><h2 class="op-h2 mb-8">Combina com o que você viu</h2><Carrossel pecas={d.relacionadas} /></div></section>}
      <dialog id="zoom" class="m-0 h-dvh max-h-none w-screen max-w-none bg-ink/95 p-0" aria-label="Foto ampliada"><form method="dialog"><button class={FECHAR} aria-label="Fechar"><Icone i="x-lg" /></button></form><div class="flex h-full w-full items-center justify-center overflow-auto"><img id="zoomFoto" alt={p.name} class="max-h-full max-w-full object-contain" /></div></dialog>
      {d.tamanhos.length > 0 && <dialog id="medidas" class="w-[92vw] max-w-lg rounded-painel bg-cream-50 p-7 text-ink backdrop:bg-ink/60"><h2 class="op-h3">Como descobrir o tamanho</h2><ol class="mt-4 list-decimal space-y-3 pl-5 leading-relaxed"><li>Passe um barbante em volta do dedo, sem apertar, e marque onde ele se encontra.</li><li>Meça o comprimento com uma régua, em milímetros.</li><li>Para anel no padrão brasileiro, subtraia 40. Exemplo: 56 mm corresponde ao aro 16.</li></ol><p class="mt-4 text-sm text-ink/75">Meça no fim do dia, quando os dedos estão um pouco maiores. Ficou entre dois tamanhos? Escolha o maior.</p><form method="dialog"><button class="op-btn op-btn--dark mt-6">Entendi</button></form></dialog>}
      <script type="application/ld+json" nonce={nonce}>{raw(jsonSeguro(ficha))}</script>
    </Pagina>
  );
}
