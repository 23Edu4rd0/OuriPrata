// Cria um link de acesso de dono: o primeiro acesso, ou quando ninguém mais entra.
//   npm run convite -- https://endereco-do-site           (site publicado)
//   npm run convite                                       (local)
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';

const site = process.argv[2];
const token = randomBytes(32).toString('hex');
const hash = createHash('sha256').update(token).digest('hex');
const sql = `INSERT INTO invites (token_hash, role, expires_at) VALUES ('${hash}', 'dono', unixepoch() + 604800)`;
execFileSync('npx', ['wrangler', 'd1', 'execute', 'ouriprata', site ? '--remote' : '--local', '--yes', '--command', sql], { stdio: ['ignore', 'ignore', 'inherit'] });
console.log(`\nAbra este link para criar o acesso. Ele vale 7 dias e funciona uma vez:\n${new URL(`/conta/convite/${token}/`, site ?? 'http://localhost:8787')}`);
