// Monta public/: o que a Cloudflare entrega direto, sem passar pelo Worker.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';

rmSync('public', { recursive: true, force: true });
mkdirSync('public/static/css', { recursive: true });
// Os PNG originais pesam 4 MB e só as versões WebP são usadas.
cpSync('static', 'public/static', { recursive: true, filter: (o) => !/\.(png|jpg)$/.test(o) });
execFileSync('npx', ['tailwindcss', '-c', 'tailwind.config.cjs', '-i', 'estilos/site.css', '-o', 'public/static/css/site.css', '--minify'], { stdio: 'inherit' });
writeFileSync('public/_headers', `/static/*
  X-Content-Type-Options: nosniff
/static/vendor/*
  Cache-Control: public, max-age=31536000, immutable
/static/assets/landing_page/*
  Cache-Control: public, max-age=604800
`);
