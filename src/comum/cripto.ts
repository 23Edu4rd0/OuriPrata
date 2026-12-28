/* Só o que é barato: o plano grátis dá 10 ms de CPU por requisição. A conta
   lenta da senha é feita no navegador (static/assets/js/entrar.js). */

const enc = new TextEncoder();
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const deHex = (t: string) => Uint8Array.from(t.match(/../g) ?? [], (p) => parseInt(p, 16));

export const aleatorio = (bytes = 32) => hex(crypto.getRandomValues(new Uint8Array(bytes)));
export const sha256 = async (t: string) => hex(await crypto.subtle.digest('SHA-256', enc.encode(t)));

/** `uso` separa os fins: a assinatura de um nunca serve para outro. */
export async function assinar(segredo: string, uso: string, texto: string) {
  const chave = await crypto.subtle.importKey('raw', enc.encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', chave, enc.encode(`${uso}\n${texto}`)));
}
export function iguais(a: string, b: string) {
  const [x, y] = [enc.encode(a), enc.encode(b)];
  if (x.length !== y.length) return false;
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i]! ^ y[i]!;
  return d === 0;
}

async function chaveAes(segredo: string) {
  const bruto = deHex(await assinar(segredo, 'cifra', ''));
  return crypto.subtle.importKey('raw', bruto, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function cifrar(segredo: string, texto: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return `${hex(iv)}.${hex(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await chaveAes(segredo), enc.encode(texto)))}`;
}
export async function decifrar(segredo: string, cifrado: string) {
  const [iv, dados] = cifrado.split('.') as [string, string];
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deHex(iv) }, await chaveAes(segredo), deHex(dados)));
}

// --- Aplicativo autenticador (TOTP, RFC 6238) -----------------------------------

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const novoSegredoTotp = () => [...crypto.getRandomValues(new Uint8Array(32))].map((b) => B32[b % 32]).join('');
function deBase32(t: string) {
  let bits = '';
  for (const c of t) bits += B32.indexOf(c).toString(2).padStart(5, '0');
  return Uint8Array.from(bits.match(/.{8}/g) ?? [], (b) => parseInt(b, 2));
}
export async function codigoTotp(segredo: string, passo: number) {
  const chave = await crypto.subtle.importKey('raw', deBase32(segredo), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const contador = new DataView(new ArrayBuffer(8));
  contador.setBigUint64(0, BigInt(passo));
  const h = new DataView(await crypto.subtle.sign('HMAC', chave, contador.buffer));
  const n = (h.getUint32(h.getUint8(19) & 15) & 0x7fffffff) % 1_000_000;
  return String(n).padStart(6, '0');
}
/** Devolve o intervalo em que o código vale (com 30 s de folga), ou null. */
export async function conferirTotp(segredo: string, codigo: string, ultimo: number, s = Date.now() / 1000) {
  const atual = Math.floor(s / 30);
  for (const passo of [atual, atual - 1, atual + 1]) {
    if (passo > ultimo && iguais(await codigoTotp(segredo, passo), codigo)) return passo;
  }
  return null;
}
