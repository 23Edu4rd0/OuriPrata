/* Páginas simples: textos, contato, sob medida, lista, favoritos, provador. */
import { raw } from 'hono/html';
import { preco, urlPeca, type Cartao } from '../comum/catalogo';
import type { Campo as Def, Erros, Valores } from '../comum/formulario';
import { urlFoto, urlMiniatura } from '../comum/fotos';
import { brl, data, linkWhatsapp, mostrarWhatsapp, textoRico } from '../comum/texto';
import { arquivo, Icone, Pagina, useVisita } from './base';
import { Alerta, Campos } from './campos';
import { CartaoColecao, Perguntas, TituloPagina, Vazio, type ColecaoCartao } from './pecas';

type Texto = { slug: string; title: string; subtitle: string; body: string; image: string; updatedAt: number };

export const PaginaSobre = ({ p }: { p: Texto }) => (
  <Pagina titulo="Sobre" descricao={p.subtitle}>
    <div class="op-container grid gap-10 py-10 md:py-16 lg:grid-cols-2 lg:gap-20">
      <img src={p.image ? urlFoto(p.image) : arquivo('landing_page/cat-aneis.webp')} alt="" class="aspect-[4/5] w-full rounded-painel object-cover lg:sticky lg:top-28 lg:self-start" />
      <div class="lg:py-8"><h1 class="op-h1">{p.title}</h1>{p.subtitle && <p class="mt-4 font-serif text-t3 leading-snug text-gold-700">{p.subtitle}</p>}<div class="op-prose mt-8 max-w-[62ch]">{raw(textoRico(p.body))}</div><div class="mt-10 flex flex-wrap gap-3"><a href="/colecao/" class="op-btn op-btn--dark">Ver as joias</a><a href="/contato/" class="op-btn op-btn--ghost">Falar com a loja</a></div></div>
    </div>
  </Pagina>
);
export const PaginaTexto = ({ p }: { p: Texto }) => (
  <Pagina titulo={p.title} descricao={p.subtitle || p.title}>
    <TituloPagina titulo={p.title} texto={p.subtitle} />
    <div class="op-container pb-20"><div class="op-prose max-w-[68ch] border-t border-ink/15 pt-8">{raw(textoRico(p.body))}<p class="text-sm text-ink/65">Atualizado em {data(p.updatedAt)}. Dúvidas? <a class="op-link" href="/contato/">Fale conosco</a>.</p></div></div>
  </Pagina>
);
export const PaginaPerguntas = ({ perguntas }: { perguntas: { question: string; answer: string }[] }) => (
  <Pagina titulo="Perguntas frequentes"><TituloPagina titulo="Perguntas frequentes" /><div class="op-container pb-20"><div class="max-w-3xl"><Perguntas perguntas={perguntas} /><p class="mt-8">Não achou sua resposta? <a class="op-link" href="/contato/">Fale conosco</a>.</p></div></div></Pagina>
);
export const PaginaColecoes = ({ colecoes }: { colecoes: ColecaoCartao[] }) => (
  <Pagina titulo="Coleções"><TituloPagina titulo="Coleções" texto="Peças que conversam entre si." /><div class="op-container pb-20">{colecoes.length ? <div class="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{colecoes.map((c) => <CartaoColecao col={c} />)}</div> : <p>As coleções estão sendo preparadas. <a class="op-link" href="/colecao/">Veja todas as joias</a>.</p>}</div></Pagina>
);

// --- Contato e joia sob medida ------------------------------------------------------

export type EstadoForm = { campos: Def[]; valores: Valores; erros: Erros; erro?: string; enviado?: string };
function FormularioContato({ f, botao }: { f: EstadoForm; botao: string }) {
  const { site } = useVisita();
  if (f.enviado !== undefined) {
    const zap = linkWhatsapp(site.whatsapp, f.enviado);
    return <div class="op-panel" role="status"><Icone i="check-circle" classe="text-4xl text-gold-700" /><h2 class="op-h3 mt-3">Mensagem enviada</h2><p class="mt-2">Obrigado pelo contato. Respondemos no horário de atendimento{site.openingHours && `: ${site.openingHours[0]!.toLowerCase()}${site.openingHours.slice(1)}`}.</p><div class="mt-6 flex flex-wrap gap-3">{zap && <a href={zap} target="_blank" rel="noopener" class="op-btn op-btn--primary"><Icone i="whatsapp" />Continuar no WhatsApp</a>}<a href="/colecao/" class="op-btn op-btn--ghost">Ver as joias</a></div></div>;
  }
  return (
    <form method="post" class="op-panel grid gap-5 sm:grid-cols-2" novalidate>
      <Alerta texto={f.erro} classe="sm:col-span-2" /><Campos campos={f.campos} valores={f.valores} erros={f.erros} />
      <div class="op-isca" aria-hidden="true"><label>Não preencha <input name="site_url" tabindex={-1} autocomplete="off" /></label></div>
      <button class="op-btn op-btn--primary sm:col-span-2 sm:justify-self-start">{botao}</button>
    </form>
  );
}
export function PaginaContato({ f }: { f: EstadoForm }) {
  const { site } = useVisita();
  const zap = linkWhatsapp(site.whatsapp);
  const Item = ({ t, children }: { t: string; children: unknown }) => <div><dt>{t}</dt><dd class="mt-1 text-lg">{children as never}</dd></div>;
  return (
    <Pagina titulo="Contato"><TituloPagina titulo="Fale com a gente" texto="Dúvida sobre uma peça ou um presente? Escreva por aqui ou chame no WhatsApp." />
      <div class="op-container grid gap-10 pb-20 lg:grid-cols-[1.3fr_1fr] lg:gap-16">
        <div><FormularioContato f={f} botao="Enviar mensagem" /></div>
        <dl class="space-y-6 text-ink [&_dt]:text-sm [&_dt]:text-ink/70">
          {zap && <Item t="WhatsApp"><a class="op-link" href={zap} target="_blank" rel="noopener">{mostrarWhatsapp(site.whatsapp)}</a></Item>}
          {site.email && <Item t="E-mail"><a class="op-link break-all" href={`mailto:${site.email}`}>{site.email}</a></Item>}
          {site.address && <Item t="Endereço">{site.address}<br />{site.city}{site.mapsUrl && <><br /><a class="op-link text-base" href={site.mapsUrl} target="_blank" rel="noopener">Ver no mapa</a></>}</Item>}
          {site.openingHours && <Item t="Atendimento">{site.openingHours}</Item>}
        </dl>
      </div>
    </Pagina>
  );
}
const ETAPAS = [
  ['Você conta a ideia', 'Pode ser uma referência, uma ocasião ou só um sentimento.'],
  ['Conversamos sobre a peça', 'Tiramos as dúvidas e enviamos proposta de desenho, prazo e valor.'],
  ['A joia ganha forma', 'Com sua aprovação, a peça é produzida e entregue a você.'],
] as const;
export const PaginaConsulta = ({ f }: { f: EstadoForm }) => (
  <Pagina titulo="Joia sob medida" descricao="Conte sua ideia e receba uma proposta de joia feita só para você.">
    <div class="op-container grid gap-10 py-10 md:py-16 lg:grid-cols-[1fr_1.2fr] lg:gap-16">
      <div><h1 class="op-h1">Uma joia feita para a sua história</h1><p class="op-lead mt-4">Conte o que imagina, mesmo que a ideia ainda esteja no começo. A partir daí, a peça toma forma com você.</p>
        <ol class="mt-8 space-y-6 text-ink">{ETAPAS.map(([t, d], i) => <li class="flex gap-4"><span class="font-serif text-t2 leading-none text-gold-600" aria-hidden="true">{i + 1}</span><div><h2 class="text-base font-semibold">{t}</h2><p class="mt-1 text-ink/75">{d}</p></div></li>)}</ol>
        <img src={arquivo('landing_page/cat-colares.webp')} alt="" loading="lazy" class="mt-10 hidden aspect-[4/3] w-full rounded-painel object-cover lg:block" /></div>
      <div><FormularioContato f={f} botao="Enviar minha ideia" /></div>
    </div>
  </Pagina>
);

// --- Lista de interesse e favoritos ---------------------------------------------------

export function PaginaLista() {
  const { site } = useVisita();
  const zap = linkWhatsapp(site.whatsapp);
  return (
    <Pagina titulo="Lista de interesse" scripts={['cart-page']} cabeca={<meta name="robots" content="noindex" />}>
      <TituloPagina titulo="Lista de interesse" texto="Junte as peças que gostou e envie tudo de uma vez pelo WhatsApp." />
      <div class="op-container min-h-[45vh] pb-20" id="carrinho" data-vendas="" data-whatsapp={zap} data-loja={site.brandName}>
        <div id="carrinhoVazio" hidden><Vazio titulo="Nenhuma peça aqui ainda" texto="Escolha uma joia e ela aparece nesta página."><a href="/colecao/" class="op-btn op-btn--dark">Ver as joias</a></Vazio></div>
        <div id="carrinhoCheio" hidden class="grid gap-10 lg:grid-cols-[1.7fr_1fr] lg:gap-14">
          <div><div id="carrinhoAviso" role="status" class="mb-4 empty:hidden"></div><ul id="linhas" class="divide-y divide-ink/10 border-y border-ink/10"></ul></div>
          <aside class="op-panel h-fit lg:sticky lg:top-28" aria-label="Resumo"><h2 class="op-h3">Resumo</h2><dl id="totais" class="mt-6 space-y-2.5 text-ink"></dl>
            {zap && <a id="enviarWhatsapp" target="_blank" rel="noopener" href={zap} class="op-btn op-btn--primary mt-6 w-full"><Icone i="whatsapp" />Enviar pelo WhatsApp</a>}</aside>
        </div>
      </div>
    </Pagina>
  );
}
export const PaginaFavoritos = () => (
  <Pagina titulo="Favoritos" cabeca={<meta name="robots" content="noindex" />}><TituloPagina titulo="Favoritos" />
    <div class="op-container min-h-[45vh] pb-20">
      <div id="favoritos" data-url="/pecas/cards/" class="grid grid-cols-2 gap-x-4 gap-y-9 md:grid-cols-3 md:gap-x-6 lg:grid-cols-4"></div>
      <div id="favoritosVazio" hidden><Vazio titulo="Nada guardado ainda" texto="Toque no coração de uma peça para encontrá-la aqui depois."><a href="/colecao/" class="op-btn op-btn--dark">Ver as joias</a></Vazio></div>
      <p class="mt-10 text-sm">Os favoritos ficam guardados neste aparelho.</p>
    </div>
  </Pagina>
);

// --- Provador ---------------------------------------------------------------------------

const TONS = [['#f6dcc8', 'Muito claro'], ['#e8bd9c', 'Claro'], ['#cf9a72', 'Médio'], ['#a86f47', 'Moreno'], ['#7a4a2d', 'Escuro'], ['#4f2f20', 'Muito escuro']] as const;
export function PaginaProvador({ pecas, selecionada }: { pecas: Cartao[]; selecionada: string }) {
  const { site } = useVisita();
  const valor = (p: Cartao) => (site.showPrices && brl(preco(p))) || 'Sob consulta';
  const Faixa = ({ id, nome, ...a }: { id: string; nome: string; min: string; max: string; step?: string }) => <label class="block"><span class="op-label">{nome}</span><input type="range" id={id} {...a} class="w-full accent-gold-700" /></label>;
  return (
    <Pagina titulo="Provador virtual" descricao="Veja anéis, brincos e colares na sua foto ou em um dos nossos modelos, direto no navegador." semFlutuantes scripts={pecas.length ? ['provador'] : []}>
      <TituloPagina titulo="Provador virtual" texto="Escolha uma peça e veja no modelo ou em uma foto sua. Arraste para posicionar." />
      <div class="op-container pb-20">{pecas.length === 0
        ? <Vazio titulo="O provador está sendo preparado" texto="Em breve você vai poder ver nossas peças em você."><a href="/colecao/" class="op-btn op-btn--dark">Ver as joias</a></Vazio>
        : <div class="grid gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-12" id="provador" data-busto={arquivo('provador/busto.svg')} data-mao={arquivo('provador/mao.svg')} data-selecionada={selecionada}>
          <div class="lg:sticky lg:top-28 lg:self-start">
            <div class="relative mx-auto aspect-[4/5] max-h-[72vh] w-full overflow-hidden rounded-painel bg-prata-100">
              <canvas id="tela" class="h-full w-full cursor-grab touch-none active:cursor-grabbing" tabindex={0} role="img" aria-label="Área do provador. Use as setas para mover a peça, mais e menos para o tamanho e colchetes para girar."></canvas>
              <video id="video" hidden playsinline muted class="absolute inset-0 h-full w-full -scale-x-100 object-cover"></video>
              <div id="controleCamera" hidden class="absolute inset-x-0 bottom-0 flex justify-center gap-3 bg-gradient-to-t from-ink/80 to-transparent p-5"><button type="button" id="tirarFoto" class="op-btn op-btn--light"><Icone i="camera" />Tirar foto</button><button type="button" id="fecharCamera" class="op-btn border-white/60 text-white hover:bg-white hover:text-ink">Cancelar</button></div>
            </div>
            <p class="mt-3 flex items-start gap-2 text-sm"><Icone i="lock" classe="mt-0.5" />A foto fica só no seu aparelho. Nada é enviado para nós.</p>
          </div>
          <div class="space-y-8">
            <section><h2 class="op-h3 mb-3">Onde provar</h2><div class="flex flex-wrap gap-2"><button type="button" class="op-chip" id="usarModelo" aria-pressed="true"><Icone i="person" />Modelo</button><button type="button" class="op-chip" id="abrirCamera"><Icone i="camera" />Câmera</button><label class="op-chip"><Icone i="image" />Enviar foto<input type="file" id="arquivo" accept="image/*" class="sr-only" /></label></div>
              <fieldset id="tons" class="mt-4"><legend class="op-label">Tom de pele do modelo</legend><div class="flex flex-wrap gap-2.5">{TONS.map(([h, n], i) => <label class="cursor-pointer"><input type="radio" name="tom" value={h} class="peer sr-only" checked={i === 2} /><span class="block h-10 w-10 rounded-full border-2 border-white ring-1 ring-ink/25 peer-checked:ring-[3px] peer-checked:ring-ink peer-focus-visible:ring-[3px] peer-focus-visible:ring-gold-600" style={`background:${h}`}></span><span class="sr-only">{n}</span></label>)}</div></fieldset><p id="provadorAviso" role="status" class="mt-3 text-sm font-medium text-ink"></p></section>
            <section><h2 class="op-h3 mb-3">Peça</h2><div class="mb-4 flex flex-wrap gap-2" id="tipos"></div><div id="pecas" class="grid items-start max-h-[420px] grid-cols-3 gap-3 overflow-y-auto p-1 sm:grid-cols-4">
              {pecas.map((p) => <button type="button" class="group text-left" data-peca={p.slug} data-tipo={p.tryOnType} data-imagem={urlFoto(p.tryOnImage || p.image)} data-recortada={p.tryOnImage ? '1' : ''} data-nome={p.name} data-url={urlPeca(p.slug)} data-preco={valor(p)} aria-pressed="false"><span class="block aspect-square overflow-hidden rounded-controle border-2 border-transparent bg-prata-100 group-aria-pressed:border-ink"><img src={urlMiniatura(p.image || p.tryOnImage)} alt="" loading="lazy" class="h-full w-full object-cover" /></span><span class="mt-1.5 line-clamp-2 text-xs leading-snug text-ink">{p.name}</span></button>)}</div></section>
            <section class="op-panel"><h2 class="op-h3">Ajustes</h2><div class="mt-4 space-y-4"><Faixa id="escala" nome="Tamanho" min="4" max="90" step="0.5" /><Faixa id="rotacao" nome="Rotação" min="-180" max="180" /><label class="block"><span class="op-label">Parte visível</span><select id="parte" class="op-field op-field--block"><option value="">Peça inteira</option><option value="baixo">Só a metade de baixo</option><option value="cima">Só a metade de cima</option></select><span class="op-help block">Em anéis e pulseiras, esconda a metade que ficaria atrás do dedo ou do pulso.</span></label></div><div class="mt-5 flex flex-wrap gap-2"><button type="button" id="recentrar" class="op-btn op-btn--ghost op-btn--sm">Voltar à posição inicial</button><button type="button" id="baixar" class="op-btn op-btn--ghost op-btn--sm"><Icone i="download" />Salvar imagem</button></div></section>
            <div id="pecaAtual" hidden class="flex flex-wrap items-center justify-between gap-4 border-t border-ink/15 pt-6"><div><p id="pecaNome" class="font-medium text-ink"></p><p id="pecaPreco" class="text-ink/75"></p></div><a id="pecaLink" class="op-btn op-btn--primary">Ver a peça</a></div>
            <p class="text-sm text-ink/70">É uma simulação: tamanho e caimento reais podem variar. Confira as medidas na página da peça.</p>
          </div>
        </div>}
      </div>
    </Pagina>
  );
}

export const PaginaErro = ({ titulo, texto }: { titulo: string; texto: string }) => (
  <Pagina titulo={titulo}><TituloPagina titulo={titulo} texto={texto} /><div class="op-container flex flex-wrap gap-3 pb-20"><a class="op-btn op-btn--dark" href="/">Página inicial</a><a class="op-btn op-btn--ghost" href="/colecao/">Ver as joias</a></div></Pagina>
);
