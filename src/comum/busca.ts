/* Busca do catálogo. Entende o jeito como as pessoas digitam: sem acento, no
   plural, com sinônimo, com erro e com o preço no meio ("brinco prata até 150"). */
import { lerCentavos, normalizar } from './texto';

const SINONIMOS = [
  'colar gargantilha corrente cordao choker', 'alianca casamento noivado bodas', 'anel solitario',
  'brinco argola piercing', 'pulseira bracelete tornozeleira', 'ouro dourado dourada gold',
  'prata prateado prateada silver', 'pingente berloque medalha', 'masculino homem marido namorado pai',
  'feminino mulher esposa namorada mae',
].map((g) => g.split(' '));
const VAZIAS = new Set(('a o as os um uma uns umas de da do das dos em no na nos nas para pra pro por '
  + 'com sem e ou que me minha meu quero queria preciso procuro busco buscar tem voces voce algum alguma '
  + 'joia peca pecas presente reais real r ate barato barata custando valor preco').split(' '));

const FINAIS: [string, string][] = [['oes', 'ao'], ['aes', 'ao'], ['eis', 'el'], ['ais', 'al'], ['ns', 'm'], ['res', 'r'], ['zes', 'z']];
export function singular(p: string) {
  if (p.length <= 3) return p;
  for (const [fim, troca] of FINAIS) if (p.endsWith(fim)) return p.slice(0, -fim.length) + troca;
  return p.endsWith('s') && !p.endsWith('ss') ? p.slice(0, -1) : p;
}
export const termosDe = (t: string) => normalizar(t).split(' ').filter(Boolean).map(singular);

export type Consulta = { termos: string[]; min: number | null; max: number | null; corrigido: string };

const NUM = String.raw`(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?(?:\s*reais)?`;
const PADROES: [RegExp, 'faixa' | 'max' | 'min'][] = [
  [new RegExp(String.raw`(?:entre|de)\s+${NUM}\s+(?:e|a)\s+${NUM}`), 'faixa'],
  [new RegExp(String.raw`(?:até|ate|menos de|abaixo de|no máximo|no maximo)\s+${NUM}`), 'max'],
  [new RegExp(String.raw`(?:a partir de|acima de|mais de|desde)\s+${NUM}`), 'min'],
];

/** Separa o que é palavra do que é faixa de preço. */
export function interpretar(entrada: string): Consulta {
  let texto = entrada.slice(0, 120).toLowerCase();
  const c: Consulta = { termos: [], min: null, max: null, corrigido: '' };
  for (const [padrao, tipo] of PADROES) {
    const m = padrao.exec(texto);
    if (!m) continue;
    const valor = (i: number) => lerCentavos(`${m[i]!.replace(/\./g, '')},${m[i + 1] ?? '0'}`);
    if (tipo === 'faixa') [c.min, c.max] = [valor(1), valor(3)].sort((a, b) => (a ?? 0) - (b ?? 0)) as [number, number];
    else c[tipo] = valor(1);
    texto = `${texto.slice(0, m.index)} ${texto.slice(m.index + m[0].length)}`;
  }
  c.termos = termosDe(texto).filter((t) => !VAZIAS.has(t));
  return c;
}

// --- Índice: calculado ao salvar a peça --------------------------------------------

type Fonte = { name: string; category?: string | null; material?: string | null; occasion?: string | null; searchTerms: string; sku: string; gender: string; description: string };
export function indexar(p: Fonte): string {
  const linha = (peso: number, t: string | null | undefined) => {
    const palavras = [...new Set(termosDe(t ?? ''))];
    return palavras.length ? `${peso}:${palavras.join(' ')}` : '';
  };
  return [linha(10, p.name), linha(7, p.category), linha(6, `${p.searchTerms} ${p.sku}`), linha(5, p.material),
    linha(4, p.occasion), linha(3, p.gender), linha(1, p.description)].filter(Boolean).join('|');
}

export type ItemBusca = { id: number; name: string; featured: boolean; searchIndex: string };
type Doc = { item: ItemBusca; partes: [peso: number, palavras: string[]][] };
const abrir = (item: ItemBusca): Doc => ({
  item,
  partes: item.searchIndex.split('|').filter(Boolean).map((l) => { const i = l.indexOf(':'); return [Number(l.slice(0, i)), l.slice(i + 1).split(' ')]; }),
});

function pontos(termo: string, doc: Doc) {
  const opcoes = SINONIMOS.find((g) => g.includes(termo)) ?? [termo];
  let melhor = 0;
  for (const [peso, palavras] of doc.partes) {
    if (peso <= melhor) break; // partes em ordem decrescente de peso
    if (palavras.includes(termo)) melhor = peso;
    else if (opcoes.some((o) => palavras.includes(o))) melhor = Math.max(melhor, peso * 0.7);
    else if (termo.length >= 3 && palavras.some((w) => w.startsWith(termo))) melhor = Math.max(melhor, peso * 0.6);
  }
  return melhor;
}
function ranquear(termos: string[], docs: Doc[]) {
  const achados: { nota: number; item: ItemBusca }[] = [];
  for (const d of docs) {
    const notas = termos.map((t) => pontos(t, d));
    // Todos os termos precisam aparecer: "anel prata" não traz tudo que é de prata.
    if (notas.every(Boolean)) achados.push({ nota: notas.reduce((a, b) => a + b, d.item.featured ? 0.5 : 0), item: d.item });
  }
  return achados.sort((a, b) => b.nota - a.nota || a.item.name.localeCompare(b.item.name)).map((a) => a.item.id);
}

/** Semelhança de Ratcliff-Obershelp, de 0 a 1 (a mesma do difflib do Python). */
export function semelhanca(a: string, b: string): number {
  const iguais = (x: string, y: string): number => {
    let [melhor, ix, iy] = [0, 0, 0];
    for (let i = 0; i < x.length; i++) for (let j = 0; j < y.length; j++) {
      let k = 0;
      while (i + k < x.length && x[i + k] === y[j + k]) k++;
      if (k > melhor) [melhor, ix, iy] = [k, i, j];
    }
    return melhor ? melhor + iguais(x.slice(0, ix), y.slice(0, iy)) + iguais(x.slice(ix + melhor), y.slice(iy + melhor)) : 0;
  };
  return (2 * iguais(a, b)) / (a.length + b.length);
}
const CORTE = 0.72;
function corrigir(termo: string, vocabulario: Set<string>) {
  if (termo.length < 4 || vocabulario.has(termo)) return termo;
  let [melhor, nota] = [termo, CORTE];
  for (const w of vocabulario) {
    // Pelo tamanho já dá para saber que não chega ao corte.
    if ((2 * Math.min(w.length, termo.length)) / (w.length + termo.length) < nota) continue;
    const s = semelhanca(termo, w);
    if (s > nota || (s === nota && melhor === termo)) [melhor, nota] = [w, s];
  }
  return melhor;
}

/** Ids em ordem de relevância. Corrige a digitação só quando nada foi achado. */
export function buscar(consulta: Consulta, itens: ItemBusca[]): number[] {
  if (!consulta.termos.length) return itens.map((i) => i.id);
  const docs = itens.map(abrir);
  const achados = ranquear(consulta.termos, docs);
  if (achados.length) return achados;
  const vocabulario = new Set(SINONIMOS.flat());
  for (const d of docs) for (const [peso, ws] of d.partes) if (peso > 1) for (const w of ws) vocabulario.add(w);
  const corrigidos = consulta.termos.map((t) => corrigir(t, vocabulario));
  if (corrigidos.every((t, i) => t === consulta.termos[i])) return [];
  const outros = ranquear(corrigidos, docs);
  if (outros.length) consulta.corrigido = corrigidos.join(' ');
  return outros;
}
