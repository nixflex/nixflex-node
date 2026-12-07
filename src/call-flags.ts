import type { CallFlagFilters } from './types/calls.js';

export function checkId(value: string): void {
  if (typeof value !== 'string' || !value.trim() || value.length > 200 || /[\x00-\x1f\x7f]/.test(value))
    throw new TypeError('Expected a nonblank ID up to 200 characters without controls.');
}

export function flagQuery(filters: CallFlagFilters) {
  const allowed = ['flag', 'agent', 'call_id', 'since', 'until', 'seen', 'limit', 'offset'];
  if (!filters || Array.isArray(filters) || typeof filters !== 'object' ||
      Object.keys(filters).some(k => !allowed.includes(k))) throw new TypeError('Unknown call flag filter.');
  const { flag, agent, call_id, since, until, seen, limit, offset } = filters;
  if (flag !== undefined && (typeof flag !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(flag)))
    throw new TypeError('Invalid flag ID.');
  if (agent !== undefined) checkId(agent);
  if (call_id !== undefined) {
    const ids = typeof call_id === 'string' ? [call_id] : call_id;
    if (!Array.isArray(ids) || !ids.length || ids.length > 50) throw new TypeError('Supply 1 to 50 call IDs.');
    for (const id of ids) checkId(id);
  }
  if (seen !== undefined && typeof seen !== 'boolean') throw new TypeError('Use true or false for seen.');
  for (const [n, min, max] of [[limit, 1, 50], [offset, 0, 1000000]] as const)
    if (n !== undefined && (!Number.isInteger(n) || n < min || n > max)) throw new RangeError('Invalid flag page bounds.');
  for (const t of [since, until])
    if (t !== undefined && (typeof t !== 'string' || t.length > 40 || !/^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:\d\d)$/.test(t) || !Number.isFinite(Date.parse(t))))
      throw new TypeError('Supply a zoned ISO timestamp.');
  if (since && until && Date.parse(since) >= Date.parse(until)) throw new RangeError('since must precede until.');
  return { flag, agent, call_id, since, until, seen, limit, offset };
}
