import type { Context } from 'hono';
import type { Banco, Site, Usuario } from './db';

export type Ambiente = {
  Bindings: {
    DB: D1Database;
    FOTOS: KVNamespace;
    LIMITE_LEVE: RateLimit;
    LIMITE_MEDIR: RateLimit;
    LIMITE_ASSISTENTE: RateLimit;
    /** Segredo do Worker: assina senhas, códigos e cifra o segundo fator. */
    SEGREDO: string;
  };
  Variables: {
    db: Banco;
    site: Site;
    nonce: string;
    /** Quem está no painel, só com sessão completa (senha e código). */
    usuario: Usuario | null;
    /** Senha certa, mas ainda falta o código do celular. */
    pendente: Usuario | null;
  };
};
export type Ctx = Context<Ambiente>;
