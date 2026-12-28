/* Onde as fotos ficam. Só este arquivo conhece o KV (ADR-002): para mudar de
   lugar, basta trocar estas funções. */
import type { Ctx } from '../ambiente';
import { aleatorio } from './cripto';

const MAXIMO = 4 * 1024 * 1024;
const CHAVE = /^[\w/.-]{1,150}$/;

export const urlFoto = (chave: string) => (chave ? `/media/${chave}` : '');
/** Versão de 640 px para listas. Sem ela, a rota entrega a grande. */
export const urlMiniatura = (chave: string) => (chave ? `/media/p/${chave}` : '');
/** O valor vem do formulário: só aceita o formato que nós mesmos geramos. */
export const chaveDeFoto = (v: string) => CHAVE.test(v) && !v.includes('..') && !v.startsWith('/');

/** Confere pelos primeiros bytes, não pelo que o navegador diz que é. */
export function tipoDaImagem(b: Uint8Array): 'webp' | 'jpg' | 'png' | null {
  const txt = (i: number, f: number) => String.fromCharCode(...b.subarray(i, f));
  if (txt(0, 4) === 'RIFF' && txt(8, 12) === 'WEBP') return 'webp';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b[0] === 0x89 && txt(1, 4) === 'PNG') return 'png';
  return null;
}

/** Corpo: foto inteira. Com ?de=<chave>, é a miniatura daquela foto. */
export async function receberFoto(c: Ctx): Promise<{ chave: string } | { erro: string }> {
  if (Number(c.req.header('content-length') ?? 0) > MAXIMO) return { erro: 'A foto ficou grande demais. Tente outra.' };
  const corpo = await c.req.arrayBuffer();
  const tipo = tipoDaImagem(new Uint8Array(corpo, 0, Math.min(corpo.byteLength, 12)));
  if (corpo.byteLength > MAXIMO) return { erro: 'A foto ficou grande demais. Tente outra.' };
  if (!tipo) return { erro: 'Envie uma foto JPG, PNG ou WebP.' };
  const de = c.req.query('de');
  if (de && !/^[0-9a-f]{24}\.(webp|jpg|png)$/.test(de)) return { erro: 'Foto inválida.' };
  const chave = de ? `p/${de}` : `${aleatorio(12)}.${tipo}`;
  await c.env.FOTOS.put(chave, corpo, { metadata: { tipo } });
  return { chave };
}

const TIPOS: Record<string, string> = { webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png' };
export async function entregarFoto(c: Ctx) {
  const chave = decodeURIComponent(new URL(c.req.url).pathname.slice('/media/'.length));
  if (!chaveDeFoto(chave)) return c.notFound();
  const ler = (k: string) => c.env.FOTOS.getWithMetadata<{ tipo: string }>(k, { type: 'stream', cacheTtl: 86400 });
  let r = await ler(chave);
  if (!r.value && chave.startsWith('p/')) r = await ler(chave.slice(2));
  if (!r.value) return c.notFound();
  return new Response(r.value, {
    headers: {
      'Content-Type': TIPOS[r.metadata?.tipo ?? ''] ?? 'application/octet-stream',
      // Cada foto tem um nome só dela, então o navegador pode guardar para sempre.
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  });
}
