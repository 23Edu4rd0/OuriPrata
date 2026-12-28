/* Assistente do site: responde com as perguntas frequentes, a busca e os dados
   da loja, sem custo. A versão com IA fica para a segunda fase. */
import { asc, desc, eq } from 'drizzle-orm';
import { faqs, products, type Banco, type Site } from '../db';
import { interpretar } from './busca';
import { e, emPromocao, naOrdem, nosIds, procurar, selecionarCartoes, type Cartao } from './catalogo';
import { mostrarWhatsapp, normalizar } from './texto';

const MAX = 4;
type Resposta = { texto: string; pecas: Cartao[] };

/** Pergunta frequente com mais palavras em comum, se for bem parecida. */
export function parecida<T extends { question: string }>(pergunta: string, lista: T[]): T | null {
  const termos = new Set(interpretar(pergunta).termos);
  let [melhor, nota]: [T | null, number] = [null, 0];
  for (const f of lista) {
    const palavras = new Set(interpretar(f.question).termos);
    const n = palavras.size ? [...palavras].filter((p) => termos.has(p)).length / palavras.size : 0;
    if (n > nota) [melhor, nota] = [f, n];
  }
  // Metade não basta: "anel de prata" não é "a prata escurece?".
  return nota > 0.5 ? melhor : null;
}

export async function responder(db: Banco, site: Site, pergunta: string): Promise<Resposta> {
  const texto = ` ${normalizar(pergunta)} `;
  const tem = (...t: string[]) => t.some((x) => texto.includes(` ${x}`));
  const so = (t: string): Resposta => ({ texto: t, pecas: [] });
  const contato = site.whatsapp ? ` Se preferir, chame no WhatsApp ${mostrarWhatsapp(site.whatsapp)}.` : '';

  if (site.showPrices && tem('cupom', 'cupons', 'promoc', 'desconto', 'oferta')) {
    const pecas = await selecionarCartoes(db).where(e(emPromocao())).orderBy(desc(products.createdAt)).limit(MAX);
    return pecas.length ? { texto: 'Estas peças estão em promoção:', pecas } : so(`No momento não há promoção ativa.${contato}`);
  }
  const faq = parecida(pergunta, await db.select().from(faqs).where(eq(faqs.isActive, true)).orderBy(asc(faqs.order)));
  if (faq) return so(faq.answer);
  if (tem('horario', 'endereco', 'onde fica', 'telefone', 'whatsapp', 'contato', 'loja fisica')) {
    const partes = [
      site.openingHours && `Atendemos ${site.openingHours[0]!.toLowerCase()}${site.openingHours.slice(1)}.`,
      site.address && `Estamos em ${site.address}, ${site.city}.`,
      site.whatsapp && `WhatsApp: ${mostrarWhatsapp(site.whatsapp)}.`,
    ].filter(Boolean);
    if (partes.length) return so(partes.join(' '));
  }
  if (tem('comprar', 'compro', 'frete', 'entrega', 'envia', 'prazo', 'pagamento', 'pagar', 'parcel')) {
    return so(`A compra é combinada pelo WhatsApp, com pagamento e envio acertados na conversa.${contato}`);
  }
  const { ids } = await procurar(db, pergunta, site.showPrices);
  if (ids.length) {
    const primeiros = ids.slice(0, MAX);
    return { texto: 'Encontrei estas opções:', pecas: await selecionarCartoes(db).where(e(nosIds(primeiros))).orderBy(naOrdem(primeiros)) };
  }
  if (tem('oi ', 'ola ', 'bom dia', 'boa tarde', 'boa noite')) return so(site.assistantGreeting);
  return so(`Não encontrei uma peça com essas palavras. Tente dizer o tipo e o material, como “anel de prata até 200”.${contato}`);
}
