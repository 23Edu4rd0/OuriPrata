import type { Ctx } from '../ambiente';
import { auditLogs } from '../db';
import { ip } from './limites';

/** Tudo que muda no painel fica registrado, com quem fez. */
export const anotar = (c: Ctx, action: string, detail = '', isSensitive = false) =>
  c.get('db').insert(auditLogs).values({ action, detail: detail.slice(0, 200), isSensitive, ip: ip(c), userName: c.var.usuario?.name ?? '' });
