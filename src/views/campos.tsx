import type { Campo as Def, Erros, Valores } from '../comum/formulario';
import { urlMiniatura } from '../comum/fotos';
import { decimal, mostrarWhatsapp, paraCampoData } from '../comum/texto';
import { Icone } from './base';

const texto = (c: Def, v: unknown): string => {
  if (v == null) return '';
  if (typeof v === 'number') {
    if (c.tipo === 'dinheiro' || c.tipo === 'centesimos') return decimal(v).replace('.', ',');
    if (c.tipo === 'data') return paraCampoData(v);
  }
  return c.tipo === 'whatsapp' ? mostrarWhatsapp(String(v)) : String(v);
};

/** Um campo com rótulo, ajuda e erro ligados a ele. */
export function Campo({ c, valores, erros, prefixo = '' }: { c: Def; valores: Valores; erros: Erros; prefixo?: string }) {
  const nome = prefixo + c.nome;
  const erro = erros[nome];
  const v = valores[c.nome];
  const tipo = c.tipo ?? 'texto';
  const ajuda = c.ajuda && <div class="op-help" id={`${nome}_ajuda`}>{c.ajuda}</div>;
  const msg = erro && <p class="op-error" id={`${nome}_erro`}>{erro}</p>;
  const liga = [c.ajuda && `${nome}_ajuda`, erro && `${nome}_erro`].filter(Boolean).join(' ') || undefined;
  const comum = { name: nome, id: nome, class: 'op-field op-field--block', 'aria-invalid': erro ? 'true' : undefined, 'aria-describedby': liga, required: c.obrigatorio } as const;

  if (tipo === 'sim') {
    return <div class={c.classe}><label class="flex cursor-pointer items-start gap-3 text-ink"><input type="checkbox" name={nome} value="1" checked={v === true} /><span class="text-sm leading-snug">{c.rotulo}{c.ajuda && <span class="op-help block">{c.ajuda}</span>}</span></label>{msg}</div>;
  }
  if (tipo === 'radio') {
    return <fieldset class={c.classe}><legend class="op-label">{c.rotulo}</legend><div class="flex flex-wrap gap-2">{c.opcoes!.map(([o, r]) => <label class="op-chip has-[:checked]:border-gold-700 has-[:checked]:bg-gold-50"><input type="radio" name={nome} value={o} checked={String(v ?? '') === o} /><span>{r}</span></label>)}</div>{ajuda}{msg}</fieldset>;
  }
  if (tipo === 'foto') {
    const atual = String(v ?? '');
    return (
      <div class={c.classe} data-foto-campo>
        <span class="op-label">{c.rotulo}</span>
        <div class="flex flex-wrap items-center gap-4">
          <div class="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-controle border border-ink/15 bg-cream-100 text-2xl text-ink/35"><img data-previa src={atual ? urlMiniatura(atual) : undefined} hidden={!atual} alt="Imagem atual" class="h-full w-full object-contain" /><i data-vazia class="bi bi-image" aria-hidden="true" hidden={Boolean(atual)}></i></div>
          <div class="min-w-0 flex-1">
            <input type="hidden" name={nome} value={atual} />
            <input type="file" accept="image/*" aria-label={`Escolher ${c.rotulo.toLowerCase()}`} />
            <p data-estado role="status" class="op-help"></p>
            {!c.obrigatorio && <button type="button" data-remover-foto hidden={!atual} class="op-link mt-2 text-sm">Remover imagem</button>}
          </div>
        </div>{ajuda}{msg}
      </div>
    );
  }
  const rotulo = <label for={nome} class="op-label">{c.rotulo}{c.opcional && <> <span class="font-normal text-ink/65">(opcional)</span></>}</label>;
  let controle;
  if (tipo === 'area') controle = <textarea {...comum} rows={c.linhas ?? 4} maxlength={c.max ?? 5000}>{texto(c, v)}</textarea>;
  else if (tipo === 'opcoes' || tipo === 'ref') {
    controle = <select {...comum}>{!c.opcoes!.some(([o]) => o === '') && !c.obrigatorio && <option value="">Nenhuma</option>}{c.obrigatorio && v == null && <option value="">Escolha</option>}{c.opcoes!.map(([o, r]) => <option value={o} selected={String(v ?? '') === o}>{r}</option>)}</select>;
  } else {
    const html = { email: 'email', tel: 'tel', whatsapp: 'tel', url: 'url', data: 'datetime-local', cor: 'color' }[tipo as string] ?? 'text';
    const modo = tipo === 'inteiro' ? 'numeric' : tipo === 'dinheiro' || tipo === 'centesimos' ? 'decimal' : undefined;
    controle = <input {...comum} type={html} inputmode={modo} value={texto(c, v)} maxlength={html === 'text' ? c.max ?? 200 : undefined} autocomplete={c.autocomplete} />;
  }
  return <div class={c.classe}>{rotulo}{controle}{ajuda}{msg}</div>;
}
export const Campos = (p: { campos: Def[]; valores: Valores; erros: Erros; prefixo?: string }) => <>{p.campos.map((c) => <Campo c={c} valores={p.valores} erros={p.erros} prefixo={p.prefixo} />)}</>;

export const Alerta = ({ texto: t, classe = '' }: { texto?: string | null; classe?: string }) => (t ? <div class={`op-alert op-alert--bad ${classe}`} role="alert"><Icone i="exclamation-circle" /><span>{t}</span></div> : null);
