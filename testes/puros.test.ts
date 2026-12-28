import { describe, expect, it } from 'vitest';
import { buscar, indexar, interpretar } from '../src/comum/busca';
import { cifrar, codigoTotp, conferirTotp, decifrar } from '../src/comum/cripto';
import { validar } from '../src/comum/formulario';
import { chaveDeFoto, tipoDaImagem } from '../src/comum/fotos';
import { PALETAS, variaveisCss, contraste } from '../src/comum/tema';
import { brl, documentoValido, jsonSeguro, lerCampoData, lerCentavos, lerWhatsapp, paraCampoData, textoRico } from '../src/comum/texto';

describe('texto e dinheiro', () => {
  it('lê e mostra valores em reais', () => {
    expect(['1.299,90', '1299,9', '1299.90', 'R$ 1.299', '1.299'].map(lerCentavos)).toEqual([129990, 129990, 129990, 129900, 129900]);
    expect(['', 'abc', '-5', '1,999'].map(lerCentavos)).toEqual([null, null, null, null]);
    expect(brl(123456789)).toBe('R$ 1.234.567,89');
  });
  it('não deixa passar HTML', () => {
    expect(textoRico('## Oi\n- **a**\n- <script>')).toBe('<h2>Oi</h2><ul><li><strong>a</strong></li><li>&lt;script&gt;</li></ul>');
    expect(jsonSeguro('</script>')).not.toContain('<');
  });
  it('confere documento, telefone e data', () => {
    expect(['529.982.247-25', '11.222.333/0001-81', '12.ABC.345/01DE-35'].every(documentoValido)).toBe(true);
    expect(['529.982.247-24', '111.111.111-11', '1'].some(documentoValido)).toBe(false);
    expect(lerWhatsapp('(37) 99862-3061')).toBe('5537998623061');
    expect(paraCampoData(lerCampoData('2026-12-28T23:30')!)).toBe('2026-12-28T23:30');
  });
});

describe('busca', () => {
  const item = (id: number, name: string, material: string) => ({ id, name, featured: false, searchIndex: indexar({ name, material, category: '', occasion: '', description: '', searchTerms: '', sku: '', gender: '' }) });
  const itens = [item(1, 'Anel Lua', 'Prata 925'), item(2, 'Colar Sol', 'Ouro 18k'), item(3, 'Brincos Gota', 'Prata 925')];
  const ids = (q: string) => buscar(interpretar(q), itens);
  it('entende faixa de preço', () => {
    expect(interpretar('anel de prata até R$ 1.200')).toMatchObject({ termos: ['anel', 'prata'], max: 120000, min: null });
    expect(interpretar('entre 100 e 200')).toMatchObject({ min: 10000, max: 20000 });
  });
  it('acha por plural, sinônimo e digitação errada', () => {
    expect(ids('anéis de prata')[0]).toBe(1);
    expect(ids('gargantilha')).toEqual([2]);
    expect(ids('colr')).toEqual([2]);
    expect(ids('geladeira')).toEqual([]);
  });
});

describe('segurança', () => {
  it('confere o código do celular uma vez só (vetor da RFC 6238)', async () => {
    const segredo = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
    expect(await codigoTotp(segredo, 1)).toBe('287082');
    expect(await conferirTotp(segredo, '287082', 0, 59)).toBe(1);
    expect(await conferirTotp(segredo, '287082', 1, 59)).toBeNull();
    expect(await conferirTotp(segredo, '287082', 0, 200)).toBeNull();
  });
  it('cifra e só abre com o mesmo segredo', async () => {
    const c = await cifrar('a', 'oi');
    expect(await decifrar('a', c)).toBe('oi');
    await expect(decifrar('b', c)).rejects.toThrow();
  });
  it('recusa link perigoso, opção inventada e campo fora da lista', () => {
    const campos = [{ nome: 'link', rotulo: '', tipo: 'link' as const }, { nome: 'op', rotulo: '', tipo: 'opcoes' as const, opcoes: [['a', 'A']] as [string, string][] }];
    for (const link of ['javascript:alert(1)', '//mal.example', '/\\mal.example', 'http://x.example']) expect(validar(campos, { link }).erros).toHaveProperty('link');
    expect(validar(campos, { link: '/colecao/', op: 'b' }).erros).toEqual({ op: 'Escolha uma das opções.' });
    expect(validar(campos, { role: 'dono' }).dados).toEqual({ link: '', op: '' });
  });
  it('só aceita foto de verdade', () => {
    expect(tipoDaImagem(new TextEncoder().encode('<svg onload='))).toBeNull();
    expect(tipoDaImagem(new Uint8Array([0xff, 0xd8, 0xff]))).toBe('jpg');
    expect(['../x', '/x', 'a b', ''].some(chaveDeFoto)).toBe(false);
  });
});

it('a cor de destaque sempre tem contraste para texto', () => {
  const cor = (css: string, nome: string) => css.match(new RegExp(`--${nome}:(\\d+) (\\d+) (\\d+)`))!.slice(1).map(Number) as [number, number, number];
  for (const paleta of Object.keys(PALETAS)) for (const destaque of ['', '#ffff00', '#ffffff', '#000000']) {
    const css = variaveisCss(paleta, destaque, 'jost');
    expect(contraste(cor(css, 'gold-700'), cor(css, 'cream-100'))).toBeGreaterThan(4.5);
  }
});
