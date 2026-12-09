// Small helper for generating unique client-side ids (used for plan
// activities and log entries until the backend assigns real ids in Phase 2).
export function uid(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}
