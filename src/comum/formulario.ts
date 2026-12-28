/* Formulários descritos por uma lista de campos: a mesma lista desenha a tela
   (views/campos.tsx) e confere o que chega. Só o que está na lista é gravado. */
import { chaveDeFoto } from './fotos';
import { HEX } from './tema';
import { documentoValido, lerCampoData, lerCentavos, lerWhatsapp } from './texto';

export type Tipo =
  | 'texto' | 'area' | 'email' | 'tel' | 'url' | 'link' | 'whatsapp' | 'documento' | 'cor'
  | 'inteiro' | 'dinheiro' | 'centesimos' | 'data' | 'sim' | 'opcoes' | 'radio' | 'ref' | 'foto';
export type Campo = {
  nome: string; rotulo: string; tipo?: Tipo; obrigatorio?: boolean; max?: number; ajuda?: string; linhas?: number;
  opcoes?: [string, string][]; classe?: string; autocomplete?: string; opcional?: boolean;
};
export type Valores = Record<string, unknown>;
export type Erros = Record<string, string>;
export type Entrada = Record<string, string | string[]>;

/** Corpo do formulário, tudo como texto. Campo repetido vira lista. */
export async function lerCorpo(req: { formData(): Promise<FormData> }): Promise<Entrada> {
  const e: Entrada = {};
  (await req.formData()).forEach((v, k) => {
    if (typeof v !== 'string') return;
    const atual = e[k];
    e[k] = atual === undefined ? v : [...(Array.isArray(atual) ? atual : [atual]), v];
  });
  return e;
}
export const um = (e: Entrada, k: string) => { const v = e[k]; return (Array.isArray(v) ? v[v.length - 1] : v) ?? ''; };
export const varios = (e: Entrada, k: string) => { const v = e[k]; return v === undefined ? [] : Array.isArray(v) ? v : [v]; };

const https = (v: string) => { try { return new URL(v).protocol === 'https:'; } catch { return false; } };

export function validar(campos: Campo[], e: Entrada, prefixo = ''): { dados: Valores; erros: Erros } {
  const dados: Valores = {};
  const erros: Erros = {};
  for (const c of campos) {
    const chave = prefixo + c.nome;
    const v = um(e, chave).replace(/\0/g, '').replace(/\r\n/g, '\n').trim();
    const erro = (m: string) => { erros[chave] = m; dados[c.nome] = v; };
    const tipo = c.tipo ?? 'texto';
    if (tipo === 'sim') { dados[c.nome] = v === '1'; continue; }
    const numerico = ['inteiro', 'dinheiro', 'centesimos', 'data', 'ref'].includes(tipo);
    if (!v) {
      if (c.obrigatorio) erro(tipo === 'foto' ? 'Envie uma foto.' : 'Preencha este campo.');
      else dados[c.nome] = numerico ? null : '';
      continue;
    }
    const max = c.max ?? (tipo === 'area' ? 5000 : 200);
    if (v.length > max) { erro(`Use no máximo ${max} letras.`); continue; }
    dados[c.nome] = v;
    if (tipo === 'inteiro') { if (/^\d{1,6}$/.test(v)) dados[c.nome] = Number(v); else erro('Use um número inteiro, a partir de zero.'); }
    else if (tipo === 'dinheiro' || tipo === 'centesimos') {
      const n = lerCentavos(v);
      if (n === null) erro('Use um valor como 1.299,90.'); else dados[c.nome] = n;
    } else if (tipo === 'data') { const n = lerCampoData(v); if (n === null) erro('Data inválida.'); else dados[c.nome] = n; }
    else if (tipo === 'email') { if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) erro('E-mail inválido.'); }
    else if (tipo === 'url') { if (!https(v)) erro('Use o endereço completo, começando com https://'); }
    // Sem isto daria para gravar javascript:... num link do site.
    else if (tipo === 'link') { if (!https(v) && !/^\/(?![/\\])/.test(v)) erro('Use um endereço do site (/colecao/) ou https://...'); }
    else if (tipo === 'whatsapp') { const n = lerWhatsapp(v); if (n) dados[c.nome] = n; else erro('Informe DDD e número.'); }
    else if (tipo === 'documento') { if (!documentoValido(v)) erro('CPF ou CNPJ inválido.'); }
    else if (tipo === 'cor') { if (!HEX.test(v)) erro('Cor inválida.'); }
    else if (tipo === 'foto') { if (!chaveDeFoto(v)) erro('Foto inválida. Envie de novo.'); }
    else if (c.opcoes) {
      if (!c.opcoes.some(([o]) => o === v)) erro('Escolha uma das opções.');
      else if (tipo === 'ref') dados[c.nome] = Number(v);
    }
  }
  return { dados, erros };
}
