import { Pass } from '../domain/entities/pass';
import { toBrazilTimestamp } from '../base/date-timezone.helper';

export function toPassResponse(pass: Pass) {
  return {
    _id: pass.id,
    user: pass.user,
    // a senha só sai enquanto o front antigo ainda existir (LEGACY_OPEN_ROUTES=true); nunca o hash
    pass: process.env.LEGACY_OPEN_ROUTES === 'true' && !/^\$2[aby]\$/.test(pass.pass || '') ? pass.pass : undefined,
    scope_id: pass.scopeId,
    groups: pass.groups,
    lastLogged: pass.lastLogged,
    createdAt: toBrazilTimestamp(pass.createdAt),
    updatedAt: toBrazilTimestamp(pass.updatedAt),
  };
}
