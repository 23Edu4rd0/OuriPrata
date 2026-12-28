import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [cloudflareTest(async () => ({
    wrangler: { configPath: './wrangler.jsonc' },
    miniflare: { bindings: { SEGREDO: 'segredo-de-teste', MIGRACOES: await readD1Migrations('migrations') } },
  }))],
  test: { include: ['testes/**/*.test.ts'] },
});
