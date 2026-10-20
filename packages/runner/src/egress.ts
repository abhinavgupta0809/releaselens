// Phase 0 egress rule: a run may only load its own fixture origin.
export function isAllowedRequest(url: string, origin: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol === 'data:' || parsed.protocol === 'about:') return true;
  return parsed.origin === new URL(origin).origin;
}
