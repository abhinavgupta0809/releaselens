// Egress rule: a run may only load its own target origin, plus any extra
// origins the run explicitly allowed for that side (decision 0004).
export function isAllowedRequest(url: string, origin: string, alsoAllow: string[] = []): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol === 'data:' || parsed.protocol === 'about:') return true;
  return [origin, ...alsoAllow].some((allowed) => parsed.origin === new URL(allowed).origin);
}

/** The origin of a blocked URL, for the attempt record; never the path or query. */
export function originOf(url: string): string {
  try {
    const { origin, protocol } = new URL(url);
    return origin === 'null' ? `${protocol}…` : origin;
  } catch {
    return 'unparseable URL';
  }
}
