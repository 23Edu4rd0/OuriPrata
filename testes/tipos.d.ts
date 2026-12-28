/// <reference types="@cloudflare/vitest-plugin/types" />
declare namespace Cloudflare {
  interface Env { DB: D1Database; FOTOS: KVNamespace; SEGREDO: string }
}
