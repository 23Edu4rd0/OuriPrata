/** Funções puras de texto, dinheiro e data. */

const ENTIDADES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapar = (v: string) => v.replace(/[&<>"']/g, (c) => ENTIDADES[c]!);

export const normalizar = (v: string) =>
  v.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export const slugificar = (v: string) => normalizar(v).replace(/ /g, '-').slice(0, 44).replace(/-+$/, '') || 'item';

/** 129990 → R$ 1.299,90 */
export function brl(centavos: number | null | undefined): string {
  if (centavos == null) return '';
  const [reais, resto] = (centavos / 100).toFixed(2).split('.') as [string, string];
  return `R$ ${reais.replace(/\B(?=(\d{3})+$)/g, '.')},${resto}`;
}
/** 129990 → 1299.90, para data-* e JSON. */
export const decimal = (centavos: number | null) => (centavos == null ? '' : (centavos / 100).toFixed(2));

/** "1.299,90", "1299,9" ou "1299.90" → 129990. Null quando não é um valor. */
export function lerCentavos(v: string | undefined | null): number | null {
  let t = (v ?? '').replace(/r\$|\s/gi, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}

export const plural = (n: number, um = '', varios = 's') => (n === 1 ? um : varios);
export const cortar = (v: string, n: number) => (v.length > n ? `${v.slice(0, n - 1).trimEnd()}…` : v);

// --- Datas --------------------------------------------------------------------
// O Brasil não tem horário de verão desde 2019, então Brasília é sempre UTC−3.
// Conta direta porque Intl custa caro no limite de CPU.
const FUSO = 3 * 3600;
export const agora = () => Math.floor(Date.now() / 1000);
const iso = (s: number) => new Date((s - FUSO) * 1000).toISOString();

export const diaDeHoje = (s = agora()) => iso(s).slice(0, 10);
export const data = (s: number) => iso(s).slice(0, 10).split('-').reverse().join('/');
export const hora = (s: number) => iso(s).slice(11, 16);
export const dataHora = (s: number) => `${data(s)} ${hora(s)}`;
export const paraCampoData = (s: number) => iso(s).slice(0, 16);
export function lerCampoData(v: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return null;
  const ms = Date.parse(`${v}:00Z`);
  return Number.isNaN(ms) ? null : ms / 1000 + FUSO;
}

// --- Texto escrito no painel ----------------------------------------------------

const negrito = (t: string) => t.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

/** Subtítulos (##), listas (-) e **negrito**. Escapa antes de formatar: HTML vira texto. */
export function textoRico(v: string): string {
  const saida: string[] = [];
  for (const bloco of escapar(v).replace(/\r\n/g, '\n').split(/\n\s*\n/)) {
    let linhas: string[] = [];
    let itens: string[] = [];
    const fechar = () => {
      if (linhas.length) saida.push(`<p>${linhas.join('<br>')}</p>`);
      if (itens.length) saida.push(`<ul>${itens.map((i) => `<li>${i}</li>`).join('')}</ul>`);
      linhas = []; itens = [];
    };
    for (const linha of bloco.trim().split('\n')) {
      if (linha.startsWith('## ')) { fechar(); saida.push(`<h2>${negrito(linha.slice(3))}</h2>`); }
      else if (linha.startsWith('- ')) { if (linhas.length) fechar(); itens.push(negrito(linha.slice(2))); }
      else if (linha.trim()) { if (itens.length) fechar(); linhas.push(negrito(linha)); }
    }
    fechar();
  }
  return saida.join('');
}

/** JSON para dentro de <script>: "</script>" num nome não pode encerrar o bloco. */
export const jsonSeguro = (v: unknown) =>
  JSON.stringify(v).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');

// --- Contato --------------------------------------------------------------------

export function lerWhatsapp(v: string): string | null {
  const n = v.replace(/\D/g, '');
  const cheio = n.length === 10 || n.length === 11 ? `55${n}` : n;
  return cheio.length === 12 || cheio.length === 13 ? cheio : null;
}
export function mostrarWhatsapp(v: string) {
  const n = v.replace(/^55/, '');
  return n.length >= 10 ? `(${n.slice(0, 2)}) ${n.slice(2, -4)}-${n.slice(-4)}` : n;
}
export const linkWhatsapp = (numero: string, texto = '') =>
  (numero ? `https://wa.me/${numero}${texto ? `?text=${encodeURIComponent(texto)}` : ''}` : '');

function digito(n: number[], pesos: number[]) {
  const r = pesos.reduce((s, p, i) => s + p * n[i]!, 0) % 11;
  return r < 2 ? 0 : 11 - r;
}
/** CPF ou CNPJ. Desde julho de 2026 o CNPJ pode ter letras nas 12 primeiras posições. */
export function documentoValido(v: string): boolean {
  const t = v.toUpperCase().replace(/[^0-9A-Z]/g, '');
  // O cálculo oficial usa o código ASCII menos 48: dígito dá o próprio número.
  const n = [...t].map((c) => c.charCodeAt(0) - 48);
  if (/^(.)\1+$/.test(t)) return false;
  if (/^\d{11}$/.test(t)) {
    const p = [10, 9, 8, 7, 6, 5, 4, 3, 2];
    return digito(n, p) === n[9] && digito(n, [11, ...p]) === n[10];
  }
  if (/^[0-9A-Z]{12}\d{2}$/.test(t)) {
    const p = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    return digito(n, p) === n[12] && digito(n, [6, ...p]) === n[13];
  }
  return false;
}
