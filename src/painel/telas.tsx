import type { Child } from 'hono/jsx';
import { raw } from 'hono/html';
import { renderSVG } from 'uqr';
import type { Usuario } from '../db';
import { esgotada, preco, promocaoValida, quantidade, urlPeca, type Cartao } from '../comum/catalogo';
import type { Campo as Def, Erros, Valores } from '../comum/formulario';
import { urlMiniatura } from '../comum/fotos';
import type { resumo } from '../comum/metricas';
import { PALETAS } from '../comum/tema';
import { brl, data, dataHora, plural } from '../comum/texto';
import { arquivo, Avisos, Cabeca, Icone, PularParaConteudo, useVisita } from '../views/base';
import { Alerta, Campo, Campos } from '../views/campos';
import { AvisoSenha, CampoCodigo, CampoSenha, SemJs } from '../views/conta';
import { Paginas, type Paginacao } from '../views/pecas';
import { CADASTROS, CAMPOS_FOTO, CAMPOS_SECAO, CAMPOS_TAMANHO, COR, type Cadastro, type camposDaPeca, type Parte, type Tela } from './campos';

type Item = [url: string, icone: string, nome: string, dono?: boolean];
const cad = (nome: string, icone: string, rotulo: string): Item => [`cadastros/${nome}/`, icone, rotulo];
const MENU: [string, Item[]][] = [
  ['', [['', 'house', 'Início'], ['mensagens/', 'envelope', 'Mensagens'], ['resultados/', 'bar-chart', 'Resultados']]],
  ['Catálogo', [['pecas/', 'gem', 'Peças'], cad('categorias', 'tags', 'Categorias'), cad('materiais', 'layers', 'Materiais'), cad('ocasioes', 'calendar-heart', 'Ocasiões'), cad('colecoes', 'collection', 'Coleções')]],
  ['Aparência e textos', [['aparencia/', 'palette', 'Aparência'], ['pagina-inicial/', 'window', 'Página inicial'], ['paginas/', 'file-text', 'Páginas'], cad('perguntas', 'question-circle', 'Perguntas'), cad('vantagens', 'award', 'Vantagens'), cad('depoimentos', 'chat-quote', 'Depoimentos')]],
  ['Loja', [['contato/', 'telephone', 'Contato e dados'], ['recursos/', 'sliders', 'Preços e recursos']]],
  ['Acesso', [['seguranca/', 'shield-lock', 'Segurança'], ['equipe/', 'people', 'Equipe', true], ['historico/', 'clock-history', 'Histórico', true], ['backup/', 'cloud-download', 'Backup', true]]],
];
const LINK = 'flex min-h-[42px] items-center gap-3 rounded-controle px-3 text-sm text-ink/80 hover:bg-ink/5 hover:text-ink aria-[current=page]:bg-ink aria-[current=page]:text-white';

function Menu({ u }: { u: Usuario }) {
  const { caminho } = useVisita();
  const atual = (url: string) => (url ? caminho.startsWith(`/painel/${url}`) : caminho === '/painel/');
  return (
    <nav class="px-3 pb-10" aria-label="Painel">
      {MENU.map(([grupo, itens]) => <>
        {grupo && <p class="mb-1 mt-5 px-3 text-xs font-semibold text-ink/60">{grupo}</p>}
        {itens.filter((i) => !i[3] || u.role === 'dono').map(([url, icone, nome]) => <a href={`/painel/${url}`} class={LINK} aria-current={atual(url) ? 'page' : undefined}><Icone i={icone} />{nome}</a>)}
      </>)}
      <div class="mt-5 border-t border-ink/10 pt-3"><a href="/" class={LINK}><Icone i="box-arrow-up-right" />Ver site</a><form method="post" action="/conta/sair/"><button class={`w-full ${LINK}`}><Icone i="box-arrow-left" />Sair</button></form></div>
    </nav>
  );
}

type Moldura = { u: Usuario; titulo: string; descricao?: Child; voltar?: [string, string]; acoes?: Child; scripts?: string[]; children?: Child };
export function Moldura({ u, titulo, descricao, voltar, acoes, scripts = [], children }: Moldura) {
  const { site } = useVisita();
  return (
    <html lang="pt-br">
      <Cabeca titulo={`${titulo} — ${site.brandName}`}><meta name="robots" content="noindex" /></Cabeca>
      <body class="bg-cream-100">
        <PularParaConteudo />
        <header class="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-ink/10 bg-cream-50 px-4 lg:hidden">
          <button type="button" id="navToggle" class="op-icon-btn -ml-2" aria-label="Abrir menu" aria-expanded="false" aria-controls="navDrawer"><Icone i="list" classe="text-2xl" /></button>
          <a href="/painel/" class="font-serif text-t3 font-semibold text-ink">{site.brandName}</a><a href="/" class="op-link ml-auto text-sm">Ver site</a>
        </header>
        <dialog id="navDrawer" class="m-0 h-dvh max-h-none w-[86vw] max-w-[300px] bg-cream-50 p-0 text-ink backdrop:bg-ink/50" aria-label="Menu do painel"><div class="flex justify-end p-2"><button type="button" id="drawerClose" class="op-icon-btn" aria-label="Fechar menu"><Icone i="x-lg" classe="text-lg" /></button></div><Menu u={u} /></dialog>
        <div class="lg:grid lg:grid-cols-[252px_1fr]">
          <aside class="sticky top-0 hidden h-dvh overflow-y-auto border-r border-ink/10 bg-cream-50 pt-6 lg:block"><a href="/painel/" class="mb-3 block px-6 font-serif text-t3 font-semibold text-ink">{site.brandName}</a><Menu u={u} /></aside>
          <main id="conteudo" tabindex={-1} class="min-w-0 px-4 py-6 outline-none sm:px-6 lg:px-10 lg:py-9"><div class="mx-auto max-w-5xl">
            <div class="mb-7 flex flex-wrap items-start justify-between gap-4">
              <div>{voltar && <a class="op-link mb-2 inline-block text-sm" href={voltar[0]}>{voltar[1]}</a>}<h1 class="op-h2">{titulo}</h1>{descricao && <p class="mt-1 max-w-[62ch]">{descricao}</p>}</div>
              <div class="flex flex-wrap gap-2">{acoes}</div>
            </div>
            {children}
          </div></main>
        </div>
        <Avisos />
        {['base', 'painel', ...scripts].map((s) => <script src={arquivo(`js/${s}.js`)} defer></script>)}
      </body>
    </html>
  );
}
type U = { u: Usuario };
const Painel = ({ children, classe = '' }: { children: Child; classe?: string }) => <section class={`op-panel ${classe}`}>{children}</section>;
const Novo = ({ url, nome }: { url: string; nome: string }) => <a href={url} class="op-btn op-btn--primary op-btn--sm"><Icone i="plus-lg" />{nome}</a>;
const Excluir = ({ url, nome, dica = '' }: { url: string; nome: string; dica?: string }) => <form method="post" action={url} data-confirmar={`Excluir “${nome}”?${dica}`}><button class="op-btn op-btn--danger op-btn--sm">Excluir</button></form>;
const Erro = ({ erros, erro }: { erros: Erros; erro?: string }) => <Alerta texto={erro ?? (Object.keys(erros).length ? 'Confira os campos destacados.' : null)} />;

// --- Início e resultados ----------------------------------------------------------

type Resumo = Awaited<ReturnType<typeof resumo>>;
const numero = (n: number | null) => (n === null ? '—' : String(n).replace('.', ','));
function Numeros({ r }: { r: Resumo }) {
  const itens: [string, number | null][] = [['Visitas ao site', r.visitas], ['Visitas a peças', r.visitasPecas], ['Cliques no WhatsApp', r.cliques], ['Cliques a cada 100 visitas a peças', r.taxa]];
  return <dl class="mt-4 grid grid-cols-2 gap-5 text-ink md:grid-cols-4 [&_dd]:mt-1 [&_dd]:text-t3 [&_dd]:font-semibold [&_dt]:text-sm [&_dt]:text-ink/70">{itens.map(([t, n]) => <div><dt>{t}</dt><dd>{numero(n)}</dd></div>)}</dl>;
}
export type DadosPainel = { numeros: Resumo; total: number; semFoto: number; rascunhos: number; mensagens: number; acabando: Cartao[]; cobrarBackup: boolean };
export function TelaInicio({ u, d }: U & { d: DadosPainel }) {
  const { site } = useVisita();
  const avisos = ([
    [!u.totpSecret, 'seguranca/', 'shield-lock', 'Ligue a verificação em duas etapas na sua conta'],
    [d.mensagens > 0, 'mensagens/', 'envelope', `${d.mensagens} mensage${plural(d.mensagens, 'm', 'ns')} sem resposta`],
    [!site.whatsapp, 'contato/', 'whatsapp', 'Cadastre o WhatsApp: sem ele, ninguém consegue chamar a loja'],
    [!site.instagram, 'contato/', 'instagram', 'Cadastre o Instagram da loja'],
    [d.total === 0, 'pecas/nova/', 'gem', 'Cadastre a primeira peça'],
    [d.cobrarBackup, 'backup/', 'cloud-download', 'Baixe um backup: o último tem mais de 7 dias ou ainda não foi feito'],
  ] as [boolean, string, string, string][]).filter((a) => a[0]);
  return (
    <Moldura u={u} titulo={`Olá, ${u.name.split(' ')[0]}`} acoes={<Novo url="/painel/pecas/nova/" nome="Nova peça" />}><div class="space-y-6">
      {avisos.length > 0 && <Painel><h2 class="op-h3 mb-3">Precisa de você</h2><ul class="divide-y divide-ink/10 text-ink">{avisos.map(([, url, icone, t]) => <li><a class="flex items-center gap-3 py-3 hover:text-gold-700" href={`/painel/${url}`}><Icone i={icone} />{t}<Icone i="chevron-right" classe="ml-auto" /></a></li>)}</ul></Painel>}
      <Painel><div class="flex items-baseline justify-between gap-4"><h2 class="op-h3">Visitas em 30 dias</h2><a class="op-link text-sm" href="/painel/resultados/">Ver por peça</a></div><Numeros r={d.numeros} /></Painel>
      <Painel><h2 class="op-h3">Catálogo</h2><p class="mt-2"><strong class="text-ink">{d.total}</strong> peça{plural(d.total)} no site, <strong class="text-ink">{d.rascunhos}</strong> em rascunho{d.semFoto > 0 && <>, <strong class="text-ink">{d.semFoto}</strong> sem foto</>}.</p>
        {d.acabando.length > 0 && <><h3 class="mt-5 text-sm font-semibold">Estoque acabando</h3><ul class="mt-1 divide-y divide-ink/10">{d.acabando.map((p) => <li class="flex justify-between gap-4 py-2.5"><a class="text-ink hover:text-gold-700" href={`/painel/pecas/${p.id}/`}>{p.name}</a><span class={`op-badge shrink-0 ${esgotada(p) ? 'op-badge--bad' : 'op-badge--warn'}`}>{esgotada(p) ? 'esgotada' : `${quantidade(p)} un.`}</span></li>)}</ul></>}</Painel>
    </div></Moldura>
  );
}
export const TelaResultados = ({ u, r, dias }: U & { r: Resumo; dias: number }) => (
  <Moldura u={u} titulo="Resultados" descricao="Quais peças geram conversa e de onde as pessoas vêm. É uma soma por dia: ninguém é identificado, e quem é da equipe não conta."
    acoes={[7, 30, 90].map((d) => <a href={`?dias=${d}`} class={`op-chip ${d === dias ? 'op-chip--on' : ''}`} aria-current={d === dias ? 'true' : undefined}>{d} dias</a>)}><div class="space-y-6">
    <Painel><h2 class="op-h3">Últimos {dias} dias</h2><Numeros r={r} /><p class="op-help mt-4">O clique mostra que a pessoa abriu o WhatsApp, não que a conversa aconteceu.</p></Painel>
    <Painel><h2 class="op-h3">De onde vieram</h2>
      {r.origens.length ? <Tabela titulos={['Origem', 'Visitas ao site', 'Cliques no WhatsApp']} linhas={r.origens.map((o) => [o.nome, o.v, o.c])} /> : <p class="mt-2">Nenhuma visita contada ainda.</p>}
      <div class="op-alert mt-5"><Icone i="instagram" /><p class="min-w-0">Use este endereço na bio e nos stories, para as visitas do Instagram serem reconhecidas:<br /><strong class="select-all break-all">{useVisita().origem}/?utm_source=instagram</strong></p></div></Painel>
    <Painel><h2 class="op-h3">Por peça</h2>{r.pecas.length ? <Tabela titulos={['Peça', 'Visitas', 'Cliques no WhatsApp', 'A cada 100 visitas']} linhas={r.pecas.map((p) => [<a class="hover:text-gold-700" href={`/painel/pecas/${p.id}/`}>{p.nome}</a>, p.v, p.c, numero(p.taxa)])} /> : <p class="mt-2">Nenhuma peça visitada neste período.</p>}</Painel>
  </div></Moldura>
);
/** No celular, cada linha vira um bloco; por isso o rótulo em cada célula. */
const Tabela = ({ titulos, linhas }: { titulos: string[]; linhas: Child[][] }) => (
  <table class="op-tabela mt-3"><thead><tr>{titulos.map((t) => <th>{t}</th>)}</tr></thead><tbody>{linhas.map((l) => <tr>{l.map((v, i) => (i ? <td data-rotulo={titulos[i]}>{v}</td> : <td class="op-tabela__titulo">{v}</td>))}</tr>)}</tbody></table>
);

export type Mensagem = { id: number; kind: string; name: string; email: string; phone: string; text: string; isDone: boolean; createdAt: number };
export const TelaMensagens = ({ u, lista, p }: U & { lista: Mensagem[]; p: Paginacao }) => (
  <Moldura u={u} titulo="Mensagens" descricao="Contatos e pedidos de joia sob medida enviados pelo site.">
    <Painel>{lista.length ? <ul class="divide-y divide-ink/10">{lista.map((m) => {
      const fone = m.phone.replace(/\D/g, '');
      return <li class={`py-5 ${m.isDone ? 'opacity-65' : ''}`}><div class="flex flex-wrap items-center gap-3"><h2 class="font-sans text-base font-semibold">{m.name}</h2><span class={`op-badge ${m.kind === 'consulta' ? 'op-badge--gold' : ''}`}>{m.kind === 'consulta' ? 'Sob medida' : 'Contato'}</span><span class="text-sm text-ink/65">{dataHora(m.createdAt)}</span></div><p class="mt-2 whitespace-pre-line break-words text-ink">{m.text}</p>
        <div class="mt-3 flex flex-wrap items-center gap-3">{fone.length >= 10 ? <a class="op-link text-sm" target="_blank" rel="noopener" href={`https://wa.me/${fone.length <= 11 ? '55' : ''}${fone}`}>WhatsApp {m.phone}</a> : m.phone && <span class="text-sm text-ink">{m.phone}</span>}{m.email && <a class="op-link text-sm" href={`mailto:${m.email}`}>{m.email}</a>}
          <form method="post" class="ml-auto"><input type="hidden" name="id" value={m.id} /><button class="op-btn op-btn--ghost op-btn--sm">{m.isDone ? 'Reabrir' : 'Marcar como resolvida'}</button></form>
          <form method="post" data-confirmar={`Excluir a mensagem de ${m.name}?`}><input type="hidden" name="id" value={m.id} /><input type="hidden" name="excluir" value="1" /><button class="op-btn op-btn--danger op-btn--sm">Excluir</button></form></div></li>;
    })}</ul> : <p>Nenhuma mensagem ainda.</p>}</Painel><Paginas p={p} />
  </Moldura>
);

// --- Peças --------------------------------------------------------------------------

export function TelaPecas({ u, pecas, p, busca, filtro, categorias }: U & { pecas: Cartao[]; p: Paginacao; busca: string; filtro: string; categorias: { id: number; name: string }[] }) {
  const Op = ({ v, children }: { v: string; children: Child }) => <option value={v} selected={v === filtro}>{children}</option>;
  return (
    <Moldura u={u} titulo="Peças" acoes={<Novo url="/painel/pecas/nova/" nome="Nova peça" />}>
      <form class="mb-6 flex flex-col gap-2 sm:flex-row" role="search"><label class="sr-only" for="q">Buscar</label><input id="q" name="q" value={busca} placeholder="Nome ou código" class="op-field min-w-0 flex-1" /><label class="sr-only" for="filtro">Mostrar</label><select id="filtro" name="filtro" class="op-field" data-enviar><Op v="">Todas</Op><Op v="promocao">Em promoção</Op><Op v="rascunho">Rascunhos</Op>{categorias.map((c) => <Op v={String(c.id)}>{c.name}</Op>)}</select><button class="op-btn op-btn--ghost px-5">Buscar</button></form>
      <Painel>{pecas.length ? <Tabela titulos={['Peça', 'Categoria', 'Preço', 'Estoque', 'Situação']} linhas={pecas.map((x) => [
        <a href={`/painel/pecas/${x.id}/`} class="flex items-center gap-3 font-medium text-ink hover:text-gold-700"><span class="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-controle bg-cream-200 text-ink/35">{x.image ? <img src={urlMiniatura(x.image)} alt="" loading="lazy" class="h-full w-full object-cover" /> : <Icone i="image" />}</span>{x.name}</a>,
        x.category ?? 'Sem categoria', <span>{brl(preco(x)) || 'Sob consulta'}{promocaoValida(x) && <> <s class="text-xs text-ink/60">{brl(x.price)}</s></>}</span>, quantidade(x) ?? 'Livre',
        <span class={`op-badge ${!x.isActive ? '' : esgotada(x) ? 'op-badge--bad' : 'op-badge--ok'}`}>{!x.isActive ? 'Rascunho' : esgotada(x) ? 'Esgotada' : 'No site'}</span>,
      ])} /> : <p>{busca || filtro ? 'Nenhuma peça encontrada.' : 'Cadastre sua primeira peça para o site ganhar vida.'}</p>}</Painel><Paginas p={p} />
    </Moldura>
  );
}

function Linhas({ nome, campos, linhas, erros, acao, grade }: { nome: string; campos: Def[]; linhas: Valores[]; erros: Erros; acao: string; grade: string }) {
  const Linha = ({ i, v }: { i: string; v: Valores }) => <div class={`grid items-end gap-4 border-b border-ink/10 pb-4 ${grade}`}><Campos campos={campos} valores={v} erros={erros} prefixo={`${nome}-${i}-`} /><button type="button" data-remover-linha class="op-btn op-btn--ghost op-btn--sm mb-1">Remover</button></div>;
  return (
    <div data-formset={nome} class="mt-5"><input type="hidden" name={`${nome}-TOTAL_FORMS`} value={linhas.length} /><div data-linhas class="space-y-4">{linhas.map((v, i) => <Linha i={String(i)} v={v} />)}</div>
      <template><Linha i="__prefix__" v={{}} /></template><button type="button" data-adicionar class="op-btn op-btn--ghost op-btn--sm mt-4"><Icone i="plus-lg" />{acao}</button></div>
  );
}
export type EdicaoPeca = {
  peca: { id: number; name: string; slug: string } | null; campos: ReturnType<typeof camposDaPeca>; valores: Valores; erros: Erros;
  tamanhos: Valores[]; fotos: Valores[]; semMaterial: boolean;
};
export function TelaPeca({ u, d }: U & { d: EdicaoPeca }) {
  const { peca: o, campos: c, valores, erros } = d;
  const C = ({ lista }: { lista: Def[] }) => <Campos campos={lista} valores={valores} erros={erros} />;
  return (
    <Moldura u={u} titulo={o?.name ?? 'Nova peça'} voltar={['/painel/pecas/', 'Peças']} scripts={['fotos']}
      acoes={o && <><a class="op-btn op-btn--ghost op-btn--sm" target="_blank" href={urlPeca(o.slug)}>Ver no site</a><form method="post" action={`/painel/pecas/${o.id}/duplicar/`}><button class="op-btn op-btn--ghost op-btn--sm">Duplicar</button></form><Excluir url={`/painel/pecas/${o.id}/excluir/`} nome={o.name} dica=" Para só tirar do site, desmarque “Publicada”." /></>}>
      {d.semMaterial && <div class="op-alert op-alert--warn mb-6"><span>Cadastre pelo menos um material antes. <a class="op-link" href="/painel/cadastros/materiais/novo/">Novo material</a></span></div>}
      <form method="post" class="space-y-6" data-alteracoes novalidate><Erro erros={erros} />
        <Painel classe="grid gap-5 sm:grid-cols-2"><h2 class="op-h3 sm:col-span-2">O básico</h2><C lista={c.basico} /></Painel>
        <Painel classe="grid gap-5 sm:grid-cols-2"><h2 class="op-h3 sm:col-span-2">Preço e promoção</h2><C lista={c.preco} /></Painel>
        <Painel><h2 class="op-h3">Estoque e tamanhos</h2><div class="mt-5 max-w-xs"><C lista={c.estoque} /></div><Linhas nome="tamanhos" campos={CAMPOS_TAMANHO} linhas={d.tamanhos} erros={erros} acao="Adicionar tamanho" grade="grid-cols-2 sm:grid-cols-[1fr_1fr_auto]" /></Painel>
        <Painel><h2 class="op-h3">Mais fotos</h2><Linhas nome="fotos" campos={CAMPOS_FOTO} linhas={d.fotos} erros={erros} acao="Adicionar foto" grade="sm:grid-cols-[1fr_90px_auto]" /></Painel>
        <Painel classe="space-y-5"><h2 class="op-h3">Provador virtual</h2><p class="text-sm">Escolha onde a peça é usada e gere a imagem sem fundo a partir da foto principal. Se não ficar boa, envie um PNG sem fundo.</p><C lista={c.provador} /><div><button type="button" id="gerarRecorte" class="op-btn op-btn--ghost op-btn--sm">Tirar o fundo da foto principal</button><p id="recorteEstado" role="status" class="op-help"></p></div></Painel>
        <details class="op-panel" open={c.detalhes.some((x) => erros[x.nome])}><summary class="op-h3 cursor-pointer text-ink">Mais detalhes</summary><div class="mt-5 grid gap-5 sm:grid-cols-2"><C lista={c.detalhes} /></div></details>
        <div class="sticky bottom-0 z-10 -mx-4 flex flex-wrap gap-2 border-t border-ink/10 bg-cream-100/95 px-4 py-3 backdrop-blur"><button class="op-btn op-btn--primary">Salvar peça</button>{!o && <button name="mais_uma" value="1" class="op-btn op-btn--ghost">Salvar e cadastrar outra</button>}</div>
      </form>
    </Moldura>
  );
}

// --- Cadastros e textos ----------------------------------------------------------------

export function TelaLista({ u, nome, linhas }: U & { nome: string; linhas: Valores[] }) {
  const c = CADASTROS[nome]!;
  const celula = (v: unknown, nomes?: Record<string, string>) => (typeof v === 'boolean' ? (v ? 'Sim' : 'Não') : (nomes?.[String(v)] ?? String(v ?? '')));
  const colunas = c.colunas ?? [];
  return (
    <Moldura u={u} titulo={c.titulo} descricao={c.descricao} acoes={<Novo url={`/painel/cadastros/${nome}/novo/`} nome={c.novo} />}>
      <Painel>{linhas.length ? <Tabela titulos={['Nome', ...colunas.map((x) => x[0])]} linhas={linhas.map((l) => [<a class="font-medium text-ink hover:text-gold-700" href={`/painel/cadastros/${nome}/${l.id}/`}>{String(l[c.chave ?? 'name'])}</a>, ...colunas.map(([, k, nomes]) => celula(l[k], nomes))])} /> : <p>Nada cadastrado ainda.</p>}</Painel>
    </Moldura>
  );
}
type Edicao = { valores: Valores; erros: Erros; erro?: string };
export type OpcaoPeca = { id: number; name: string; marcada: boolean };
export function TelaCadastro({ u, nome, c, id, titulo, pecas, ...e }: U & Edicao & { nome: string; c: Cadastro; id: number | null; titulo: string; pecas?: OpcaoPeca[] }) {
  return (
    <Moldura u={u} titulo={titulo} voltar={[`/painel/cadastros/${nome}/`, c.titulo]} scripts={['fotos']} acoes={id !== null && <Excluir url={`/painel/cadastros/${nome}/${id}/excluir/`} nome={titulo} />}>
      <form method="post" class="max-w-2xl" data-alteracoes novalidate><div class="op-panel space-y-5"><Erro {...e} /><Campos campos={c.campos} {...e} />
        {pecas && <fieldset><legend class="op-label">Peças</legend><div class="grid max-h-80 gap-2.5 overflow-y-auto rounded-controle border border-ink/15 p-4 sm:grid-cols-2">{pecas.map((p) => <label class="flex items-center gap-3 text-sm text-ink"><input type="checkbox" name="pecas" value={p.id} checked={p.marcada} />{p.name}</label>)}</div></fieldset>}
      </div><button class="op-btn op-btn--primary mt-5">Salvar</button></form>
    </Moldura>
  );
}
export const TelaPaginas = ({ u, lista }: U & { lista: { id: number; title: string; updatedAt: number }[] }) => (
  <Moldura u={u} titulo="Páginas" descricao="Os textos legais são um ponto de partida. Peça para um advogado ou contador revisar."><Painel><ul class="divide-y divide-ink/10">{lista.map((p) => <li><a class="flex items-center justify-between gap-4 py-4 text-ink hover:text-gold-700" href={`/painel/paginas/${p.id}/`}><span><span class="font-medium">{p.title}</span><span class="block text-sm text-ink/65">Atualizada em {data(p.updatedAt)}</span></span><Icone i="chevron-right" /></a></li>)}</ul></Painel></Moldura>
);
export const TelaPagina = ({ u, titulo, campos, ...e }: U & Edicao & { titulo: string; campos: Def[] }) => (
  <Moldura u={u} titulo={titulo} voltar={['/painel/paginas/', 'Páginas']} scripts={['fotos']}><form method="post" data-alteracoes novalidate><div class="op-panel space-y-5"><Erro {...e} /><Campos campos={campos} {...e} /></div><button class="op-btn op-btn--primary mt-5">Salvar página</button></form></Moldura>
);
export const NOMES_SECOES: Record<string, string> = {
  vantagens: 'Vantagens', categorias: 'Categorias', lancamentos: 'Lançamentos', promocoes: 'Promoções', destaques: 'Peças em destaque', estacao: 'Coleção da estação',
  provador: 'Provador virtual', colecoes: 'Coleções', depoimentos: 'Depoimentos', consulta: 'Joia sob medida', perguntas: 'Perguntas frequentes',
};
export const TelaSecoes = ({ u, secoes, erros }: U & { secoes: { id: number; key: string; title: string; subtitle: string; isActive: boolean; order: number }[]; erros: Erros }) => (
  <Moldura u={u} titulo="Página inicial" descricao="Escolha o que aparece e em que ordem. Uma seção sem conteúdo, como promoções sem nenhuma peça, fica escondida sozinha.">
    <form method="post" data-alteracoes novalidate><Erro erros={erros} /><ol data-ordenar class="space-y-3">{secoes.map((s) => {
      const nome = NOMES_SECOES[s.key] ?? s.key;
      return <li class="op-panel !p-4"><div class="flex items-center gap-3"><div class="flex"><button type="button" data-subir class="op-icon-btn" aria-label={`Subir ${nome}`}><Icone i="arrow-up" /></button><button type="button" data-descer class="op-icon-btn" aria-label={`Descer ${nome}`}><Icone i="arrow-down" /></button></div><h2 class="flex-1 font-sans text-base font-semibold">{nome}</h2><label class="flex items-center gap-2 text-sm text-ink"><input type="checkbox" name={`${s.id}-isActive`} value="1" checked={s.isActive} />Mostrar</label></div>
        <details class="mt-2 pl-2" open={CAMPOS_SECAO.some((c) => erros[`${s.id}-${c.nome}`])}><summary class="cursor-pointer text-sm font-medium text-gold-700">Editar textos</summary><div class="mt-4 grid gap-4"><Campos campos={CAMPOS_SECAO} valores={s} erros={erros} prefixo={`${s.id}-`} /></div></details><div data-ordem class="hidden"><input type="hidden" name={`${s.id}-order`} value={s.order} /></div></li>;
    })}</ol><button class="op-btn op-btn--primary mt-6">Salvar página inicial</button></form>
  </Moldura>
);

// --- Configurações -------------------------------------------------------------------------

const Paletas = ({ valores, erros }: Edicao) => (
  <Painel classe="space-y-6"><h2 class="op-h3">Cores</h2><fieldset><legend class="op-label">Paleta</legend><div class="grid gap-3 sm:grid-cols-2">{Object.entries(PALETAS).map(([id, p]) => <label class="flex cursor-pointer items-center gap-3 rounded-controle border border-ink/20 p-3 text-ink has-[:checked]:border-gold-700 has-[:checked]:bg-gold-50"><input type="radio" name="palette" value={id} checked={valores.palette === id} /><span class="flex-1">{p.nome}</span><span class="flex overflow-hidden rounded-full border border-ink/15" aria-hidden="true">{[p.fundos[0], p.destaque, p.tinta].map((cor) => <span class="h-7 w-7" style={`background:${cor}`}></span>)}</span></label>)}</div></fieldset>
    <div class="flex flex-wrap items-end gap-6"><Campos campos={COR} valores={{ ...valores, accentColor: valores.accentColor || PALETAS[String(valores.palette)]?.destaque }} erros={erros} /></div></Painel>
);
const ParteConfig = ({ parte, ...e }: Edicao & { parte: Parte }) => (
  <Painel classe={parte.grade ? 'grid gap-5 sm:grid-cols-2' : 'space-y-5'}><h2 class={`op-h3 ${parte.grade ? 'sm:col-span-2' : ''}`}>{parte.titulo}</h2>{parte.texto && <p class="text-sm">{parte.texto}</p>}{parte.campos.map((c) => <Campo c={c} {...e} />)}</Painel>
);
export const TelaConfig = ({ u, tela, comPaleta, ...e }: U & Edicao & { tela: Tela; comPaleta: boolean }) => (
  <Moldura u={u} titulo={tela.titulo} scripts={['fotos']} acoes={<a class="op-btn op-btn--ghost op-btn--sm" target="_blank" href="/">Ver site</a>}>
    <form method="post" class="space-y-6" data-alteracoes novalidate><Erro {...e} />{tela.partes.map((parte, i) => <>{comPaleta && i === 1 && <Paletas {...e} />}<ParteConfig parte={parte} {...e} /></>)}<button class="op-btn op-btn--primary">{tela.botao}</button></form>
  </Moldura>
);

// --- Segurança, equipe, histórico e backup -----------------------------------------------------

/** Senha (e código) de novo antes do que é sensível. */
const Identidade = ({ u, s }: U & { s: string }) => <><SemJs /><CampoSenha s={s} rotulo="Sua senha" />{u.totpSecret && <CampoCodigo s={s} />}</>;
const senhas = (u: Usuario) => ({ method: 'post', 'data-senhas': true, 'data-email-fixo': u.email }) as const;

export function TelaSeguranca({ u, segredo, cifrado, restantes, erro }: U & { segredo?: string; cifrado?: string; restantes: number; erro?: { acao: string; texto: string } }) {
  const { site } = useVisita();
  const ativo = Boolean(u.totpSecret);
  const err = (a: string) => <Alerta texto={erro?.acao === a ? erro.texto : null} />;
  const uri = segredo && `otpauth://totp/${encodeURIComponent(site.brandName)}:${encodeURIComponent(u.email)}?secret=${segredo}&issuer=${encodeURIComponent(site.brandName)}`;
  return (
    <Moldura u={u} titulo="Segurança da sua conta" scripts={['entrar']}><div class="space-y-6">
      <Painel><div class="flex flex-wrap items-center gap-3"><h2 class="op-h3">Verificação em duas etapas</h2><span class={`op-badge ${ativo ? 'op-badge--ok' : 'op-badge--warn'}`}>{ativo ? 'Ativada' : 'Desativada'}</span></div>
        {ativo ? <><p class="mt-2 max-w-[62ch]">Além da senha, o painel pede um código do seu celular. Você ainda tem {restantes} código{plural(restantes)} de reserva.</p><form {...senhas(u)} class="mt-6 max-w-lg space-y-5">{err('totp')}<Identidade u={u} s="1" /><AvisoSenha /><div class="flex flex-wrap gap-2"><button name="acao" value="codigos" class="op-btn op-btn--ghost op-btn--sm">Gerar novos códigos de reserva</button><button name="acao" value="desativar" class="op-btn op-btn--danger op-btn--sm">Desativar</button></div></form></>
          : <><p class="mt-2 max-w-[62ch]">Mesmo que alguém descubra sua senha, não entra sem o seu celular.</p><div class="mt-6 grid gap-8 md:grid-cols-[200px_1fr]"><div class="w-[200px] rounded-controle border border-ink/10 bg-white p-2 [&_svg]:h-auto [&_svg]:w-full" role="img" aria-label="QR Code para o aplicativo autenticador">{raw(renderSVG(uri!, { border: 1 }))}</div><div><ol class="list-decimal space-y-2 pl-5"><li>Instale um aplicativo autenticador, como Google Authenticator ou Microsoft Authenticator.</li><li>No aplicativo, adicione uma conta e leia este QR Code.</li><li>Digite aqui o código de 6 números que aparecer e a sua senha.</li></ol><p class="mt-3 text-sm">Não consegue ler? Digite a chave <code class="break-all rounded-controle bg-cream-100 px-1.5 py-0.5 text-ink">{segredo}</code></p>
            <form {...senhas(u)} class="mt-5 max-w-sm space-y-5">{err('ativar')}<input type="hidden" name="segredo" value={cifrado} /><CampoCodigo s="1" /><CampoSenha s="1" rotulo="Sua senha" /><AvisoSenha /><button name="acao" value="ativar" class="op-btn op-btn--primary">Ativar</button></form></div></div></>}</Painel>
      <Painel><h2 class="op-h3">Trocar senha</h2><p class="mt-1 text-sm">Os outros aparelhos conectados à sua conta saem na hora.</p><form {...senhas(u)} class="mt-5 max-w-lg space-y-5">{err('senha')}<Identidade u={u} s="2" /><CampoSenha nova s="2" /><AvisoSenha /><button name="acao" value="senha" class="op-btn op-btn--dark">Trocar senha</button></form></Painel>
    </div></Moldura>
  );
}
export const TelaCodigos = ({ u, codigos }: U & { codigos: string[] }) => (
  <Moldura u={u} titulo="Guarde estes códigos"><Painel classe="max-w-xl"><p>Cada um entra no painel uma vez, se você perder o celular. Anote no papel ou salve em lugar seguro: <strong class="text-ink">eles não aparecem de novo</strong>.</p><ul class="mt-5 grid grid-cols-2 gap-2 rounded-controle bg-cream-100 p-5 font-mono text-lg text-ink">{codigos.map((c) => <li>{c}</li>)}</ul><div class="mt-5 flex flex-wrap gap-2"><button type="button" data-copiar={codigos.join(' ')} class="op-btn op-btn--ghost">Copiar</button><a href="/painel/seguranca/" class="op-btn op-btn--primary">Já guardei</a></div></Painel></Moldura>
);
type Pessoa = { id: number; name: string; email: string; role: string; dois: boolean };
export const TelaEquipe = ({ u, pessoas, link, erro }: U & { pessoas: Pessoa[]; link?: { url: string; para: string }; erro?: string }) => (
  <Moldura u={u} titulo="Equipe" descricao="Quem pode entrar neste painel." scripts={['entrar']}><div class="space-y-6">
    {link && <Painel classe="border-gold-600/50 bg-gold-50"><h2 class="op-h3">Link pronto</h2><p class="mt-1">Envie para {link.para}. Vale por 7 dias, funciona uma vez e não aparece de novo. Quem tiver o link consegue usar, então mande só para a pessoa.</p><p class="mt-4 select-all break-all rounded-controle bg-white p-3 text-sm text-ink">{link.url}</p><button type="button" data-copiar={link.url} class="op-btn op-btn--dark op-btn--sm mt-4">Copiar link</button></Painel>}
    <Painel><ul class="divide-y divide-ink/10">{pessoas.map((p) => <li class="flex flex-wrap items-center gap-3 py-4"><div class="min-w-0 flex-1 text-ink"><p class="font-medium">{p.name}{p.id === u.id && ' (você)'}</p><p class="truncate text-sm text-ink/65">{p.email}</p></div><span class="op-badge">{p.role === 'dono' ? 'Dono' : 'Equipe'}</span><span class={`op-badge ${p.dois ? 'op-badge--ok' : 'op-badge--warn'}`}>{p.dois ? 'Duas etapas' : 'Sem duas etapas'}</span>{p.id !== u.id && <form method="post" action={`/painel/equipe/${p.id}/remover/`} data-confirmar={`Remover o acesso de ${p.name}?`}><button class="op-btn op-btn--danger op-btn--sm">Remover</button></form>}</li>)}</ul></Painel>
    <form {...senhas(u)} class="op-panel max-w-2xl space-y-5"><div><h2 class="op-h3">Criar um link de acesso</h2><p class="mt-1 text-sm">A pessoa abre o link e cria a própria senha. Dono pode mexer na equipe, no histórico e no backup.</p></div><Alerta texto={erro} />
      <div><label for="para" class="op-label">Para</label><select id="para" name="para" class="op-field op-field--block"><option value="equipe">Pessoa nova, acesso de equipe</option><option value="dono">Pessoa nova, acesso de dono</option>{pessoas.filter((p) => p.id !== u.id).map((p) => <option value={p.id}>{p.name}: esqueceu a senha ou perdeu o celular</option>)}</select></div>
      <Identidade u={u} s="1" /><AvisoSenha /><button class="op-btn op-btn--primary">Criar link</button></form>
  </div></Moldura>
);
export const TelaHistorico = ({ u, lista, p }: U & { lista: { action: string; detail: string; isSensitive: boolean; userName: string; ip: string; createdAt: number }[]; p: Paginacao }) => (
  <Moldura u={u} titulo="Histórico" descricao="Tudo que foi alterado no painel, por quem e quando."><Painel>{lista.length ? <Tabela titulos={['O que', 'Quem', 'Quando', 'IP']} linhas={lista.map((a) => [<>{a.action}{a.isSensitive && <> <span class="op-badge op-badge--warn">Sensível</span></>}{a.detail && <span class="block text-xs font-normal text-ink/65">{a.detail}</span>}</>, a.userName, dataHora(a.createdAt), a.ip])} /> : <p>Nada registrado ainda.</p>}</Painel><Paginas p={p} /></Moldura>
);
export const TelaBackup = ({ u, ultimo }: U & { ultimo: number | null }) => (
  <Moldura u={u} titulo="Backup" descricao="Uma cópia de peças, fotos, textos e mensagens. Baixe toda semana e guarde num lugar só seu." scripts={['entrar', 'backup']}>
    <form method="post" data-backup data-email-fixo={u.email} class="max-w-2xl space-y-6">
      <Painel><p class="text-ink">Último backup: <strong>{ultimo ? dataHora(ultimo) : 'nenhum ainda'}</strong></p><div class="op-alert op-alert--warn mt-4"><Icone i="exclamation-triangle" /><p>O arquivo tem dados de quem escreveu para a loja. Não envie por WhatsApp nem e-mail.</p></div><p class="op-help mt-4">Senhas, contas da equipe e o histórico ficam de fora. A restauração é feita por quem cuida do site (passo a passo no README).</p></Painel>
      <Painel classe="space-y-5"><h2 class="op-h3">Confirme que é você</h2><Identidade u={u} s="" /><AvisoSenha /><p data-progresso role="status" class="text-sm text-ink empty:hidden"></p></Painel>
      <button class="op-btn op-btn--primary"><Icone i="cloud-download" />Baixar backup</button></form>
  </Moldura>
);
