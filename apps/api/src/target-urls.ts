import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';

// Custom targets (decision 0004). Loopback is always allowed: it is the
// developer's own local builds. Any other host must be listed in
// RL_ALLOWED_TARGET_HOSTS and must resolve only to public addresses, so an
// allowlisted name can never reach a private network or a metadata service.
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

const NON_PUBLIC = new BlockList();
for (const [net, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) NON_PUBLIC.addSubnet(net, prefix, 'ipv4');
// IPv4-mapped IPv6 (::ffff:a.b.c.d) is matched by the IPv4 rules above. Adding
// ::ffff:0:0/96 here would make BlockList match every IPv4 address.
for (const [net, prefix] of [
  ['::', 128], ['::1', 128], ['64:ff9b::', 96], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8],
] as const) NON_PUBLIC.addSubnet(net, prefix, 'ipv6');

export type ResolveHost = (host: string) => Promise<string[]>;

const resolveWithDns: ResolveHost = async (host) => (await lookup(host, { all: true })).map((a) => a.address);

export type TargetCheck = { ok: true; origin: string } | { ok: false; message: string };

const fail = (message: string): TargetCheck => ({ ok: false, message });

export const isNonPublicAddress = (address: string): boolean => {
  const family = isIP(address);
  return family === 0 || NON_PUBLIC.check(address, family === 6 ? 'ipv6' : 'ipv4');
};

/** Accepts an origin-only http(s) URL that is loopback or an allowlisted public host. */
export async function checkTargetUrl(raw: string, allowedHosts: string[], resolveHost: ResolveHost = resolveWithDns): Promise<TargetCheck> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return fail(`"${raw}" is not a valid URL.`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return fail(`${raw}: only http and https URLs are supported.`);
  if (url.username || url.password) {
    return fail(`${url.host}: URLs with credentials are not accepted. Put test account values in a local fixture file.`);
  }
  if (url.pathname !== '/' || url.search || url.hash) {
    return fail(`${raw}: give only the origin (for example http://localhost:5000). Paths belong in the flow's navigate steps.`);
  }
  const host = url.hostname.toLowerCase();
  if (LOOPBACK_HOSTS.has(host)) return { ok: true, origin: url.origin };
  if (!allowedHosts.includes(host)) {
    return fail(`${url.host} is not an allowed target. Only localhost is allowed by default; add the hostname to RL_ALLOWED_TARGET_HOSTS to allow it.`);
  }
  let addresses: string[];
  try {
    addresses = await resolveHost(host);
  } catch {
    return fail(`${host} could not be resolved.`);
  }
  if (addresses.length === 0) return fail(`${host} could not be resolved.`);
  const internal = addresses.find(isNonPublicAddress);
  if (internal) return fail(`${host} resolves to a non-public address (${internal}); allowlisted hosts must be public.`);
  return { ok: true, origin: url.origin };
}

/** Reachability only: any HTTP response counts. Redirects are not followed. */
export async function probeOrigin(origin: string): Promise<boolean> {
  try {
    await fetch(origin, { redirect: 'manual', signal: AbortSignal.timeout(5_000) });
    return true;
  } catch {
    return false;
  }
}
