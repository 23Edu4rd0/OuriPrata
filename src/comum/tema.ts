/* Cores e fontes que a dona da loja escolhe no painel. O CSS usa variáveis,
   então trocar o tema só muda os valores impressos na página. */

export const FONTES: Record<string, [nome: string, css: string]> = {
  cormorant: ['Clássica — Cormorant', '"Cormorant Garamond", Georgia, serif'],
  playfair: ['Editorial — Playfair', '"Playfair Display", Georgia, serif'],
  jost: ['Moderna — Jost', '"Jost", system-ui, sans-serif'],
};
/** Fundos do mais claro ao mais escuro. */
export const PALETAS: Record<string, { nome: string; destaque: string; tinta: string; fundos: [string, string, string, string] }> = {
  marfim: { nome: 'Marfim e ouro', destaque: '#b8922e', tinta: '#241a13', fundos: ['#fdfaf5', '#f7f2ea', '#f0e8db', '#e8dcc8'] },
  prata: { nome: 'Prata', destaque: '#5f7186', tinta: '#1b2128', fundos: ['#f8f9fa', '#f0f2f4', '#e4e8ec', '#d3d9df'] },
  rose: { nome: 'Ouro rosé', destaque: '#b06a5b', tinta: '#2a1a18', fundos: ['#fdf8f7', '#f8eeeb', '#f1dfda', '#e7ccc5'] },
  esmeralda: { nome: 'Esmeralda', destaque: '#2f7a5c', tinta: '#13231c', fundos: ['#f7faf8', '#edf3ef', '#dde8e1', '#c8d9cf'] },
};
// Neutro frio da marca (OuriPrata), igual em todas as paletas.
const PRATA = { 100: '#eef0f2', 200: '#dde1e5' };
export const HEX = /^#[0-9a-f]{6}$/i;

type Cor = [number, number, number];
const rgb = (h: string): Cor => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Cor;
const mistura = (c: Cor, alvo: Cor, peso: number) => c.map((v, i) => Math.round(v + (alvo[i]! - v) * peso)) as Cor;
const luminancia = (c: Cor) => {
  const [r, g, b] = c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as Cor;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function contraste(a: Cor, b: Cor) {
  const [la, lb] = [luminancia(a), luminancia(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const prontas = new Map<string, string>();

export function variaveisCss(paleta: string, destaque: string, fonte: string): string {
  const chave = `${paleta}|${destaque}|${fonte}`;
  const pronta = prontas.get(chave);
  if (pronta) return pronta;
  const p = PALETAS[paleta] ?? PALETAS.marfim!;
  const base = rgb(HEX.test(destaque) ? destaque : p.destaque);
  const branco: Cor = [255, 255, 255];
  // O tom 700 é usado em texto pequeno e em botão com letra branca: escurece até
  // passar no contraste AA (4,5:1), seja qual for a cor escolhida.
  let texto = base;
  for (let peso = 0; contraste(texto, rgb(p.fundos[1])) < 4.6 && peso < 1; ) {
    peso += 0.04;
    texto = mistura(base, [0, 0, 0], peso);
  }
  const tons: [number, Cor][] = [
    [50, mistura(base, branco, 0.93)], [100, mistura(base, branco, 0.82)], [200, mistura(base, branco, 0.62)],
    [300, mistura(base, branco, 0.38)], [400, mistura(base, branco, 0.14)], [500, base],
    [600, mistura(base, texto, 0.6)], [700, texto],
  ];
  const css = [
    ...tons.map(([k, v]) => `--gold-${k}:${v.join(' ')}`),
    ...p.fundos.map((v, i) => `--cream-${[50, 100, 200, 300][i]}:${rgb(v).join(' ')}`),
    ...Object.entries(PRATA).map(([k, v]) => `--prata-${k}:${rgb(v).join(' ')}`),
    `--ink:${rgb(p.tinta).join(' ')}`,
    `--font-titulo:${(FONTES[fonte] ?? FONTES.cormorant!)[1]}`,
  ].join(';');
  prontas.set(chave, css);
  return css;
}
