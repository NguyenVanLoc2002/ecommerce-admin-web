import type { AuditLogDetails } from '../types/auditLog.types';
const hidden = '[Đã che]';
const sensitive =
  /password|passphrase|secret|token|credential|authorization|cookie|api[_ -]?key|private[_ -]?key|access[_ -]?key|client[_ -]?id|partner[_ -]?code|bearer\s|eyJ[\w-]+\.[\w-]+\./i;

function protect(value: unknown, depth: number): unknown {
  if (depth > 16) return hidden;
  if (typeof value === 'string') {
    if (value.trimStart().startsWith('[') || value.trimStart().startsWith('{')) {
      try {
        return JSON.stringify(protect(JSON.parse(value), depth + 1));
      } catch {
        return hidden;
      }
    }
    return sensitive.test(value) ? hidden : value;
  }
  if (Array.isArray(value)) return value.map((item) => protect(item, depth + 1));
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const sensitiveField = [record.field, record.key, record.name, record.path].some(
      (item) => typeof item === 'string' && sensitive.test(item),
    );
    return Object.fromEntries(
      Object.entries(record).map(([key, item]) => [
        key,
        sensitive.test(key) || sensitiveField ? hidden : protect(item, depth + 1),
      ]),
    );
  }
  return value;
}
export function protectAudit(details: AuditLogDetails): AuditLogDetails {
  return protect(details, 0) as AuditLogDetails;
}
