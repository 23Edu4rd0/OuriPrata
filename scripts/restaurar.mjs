// Volta um backup baixado no painel. TROCA o conteúdo atual do site pelo do arquivo;
// contas da equipe não mudam. Descompacte o .zip antes.
//   node scripts/restaurar.mjs pasta-do-backup --local
//   node scripts/restaurar.mjs pasta-do-backup --remote
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [pasta, onde] = process.argv.slice(2);
if (!pasta || !['--local', '--remote'].includes(onde)) {
  console.error('Uso: node scripts/restaurar.mjs pasta-do-backup --local|--remote');
  process.exit(1);
}
const { versao, tabelas, fotos } = JSON.parse(readFileSync(join(pasta, 'dados.json'), 'utf8'));
if (versao !== 1) throw new Error(`Backup de versão desconhecida: ${versao}`);

const valor = (v) => (v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replaceAll("'", "''")}'`);
const nome = (n) => { if (!/^[a-z_]+$/.test(n)) throw new Error(`Nome inválido no backup: ${n}`); return `"${n}"`; };
const ordem = Object.keys(tabelas);
const sql = [
  ...ordem.toReversed().map((t) => `DELETE FROM ${nome(t)};`),
  ...ordem.flatMap((t) => tabelas[t].map((l) => `INSERT INTO ${nome(t)} (${Object.keys(l).map(nome).join(',')}) VALUES (${Object.values(l).map(valor).join(',')});`)),
].join('\n');

const temp = mkdtempSync(join(tmpdir(), 'ouriprata-'));
const wrangler = (...args) => execFileSync('npx', ['wrangler', ...args, onde], { stdio: 'inherit' });
try {
  // Fotos primeiro: se falhar no meio, o site atual continua inteiro.
  let [lote, bytes, n] = [[], 0, 0];
  const mandar = () => {
    if (!lote.length) return;
    const arquivo = join(temp, `fotos-${n++}.json`);
    writeFileSync(arquivo, JSON.stringify(lote));
    wrangler('kv', 'bulk', 'put', arquivo, '--binding', 'FOTOS');
    [lote, bytes] = [[], 0];
  };
  for (const key of fotos.flatMap((f) => [f, `p/${f}`])) {
    const caminho = join(pasta, 'fotos', key);
    if (key.includes('..') || !existsSync(caminho)) { if (!key.startsWith('p/')) console.warn(`Falta a foto ${key}`); continue; }
    const b = readFileSync(caminho);
    const tipo = b.subarray(8, 12).toString() === 'WEBP' ? 'webp' : b[0] === 0x89 ? 'png' : 'jpg';
    lote.push({ key, value: b.toString('base64'), base64: true, metadata: { tipo } });
    bytes += b.length;
    if (bytes > 40e6) mandar();
  }
  mandar();
  writeFileSync(join(temp, 'dados.sql'), sql);
  wrangler('d1', 'execute', 'ouriprata', '--yes', '--file', join(temp, 'dados.sql'));
} finally {
  rmSync(temp, { recursive: true, force: true });
}
console.log('Backup restaurado.');
