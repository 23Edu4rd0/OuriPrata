import { drizzle } from 'drizzle-orm/d1';
import * as schema from './schema';

export const conectar = (d1: D1Database) => drizzle(d1, { schema });
export type Banco = ReturnType<typeof conectar>;
export type Site = typeof schema.siteConfig.$inferSelect;
export type Usuario = typeof schema.users.$inferSelect;
export * from './schema';
