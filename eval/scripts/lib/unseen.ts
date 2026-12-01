// The unseen set (decision 0018): next releases written by an author who never saw ReleaseLens, as edits to the live
// pages. This module feeds the runner, so it must never read the labels.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { buildStoreServer } from '@releaselens/demo-store';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

const EditSchema = z.strictObject({ path: z.string().min(1), find: z.string().min(1), replace: z.string() });
export const UnseenReleaseSchema = z.strictObject({
  id: z.string().regex(/^u\d{2}$/), app: z.enum(['shop', 'clinic', 'event']),
  edits: z.array(EditSchema).default([]), css: z.string().optional(),
  scripts: z.array(z.strictObject({ path: z.string().min(1), js: z.string() })).optional(),
});
export type UnseenRelease = z.infer<typeof UnseenReleaseSchema>;

export const sha256 = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
export const loadReleases = (file: string): UnseenRelease[] => z.array(UnseenReleaseSchema).parse(JSON.parse(readFileSync(file, 'utf8')));
export const FLOW_OF = { shop: 'checkout-v1', clinic: 'booking-v1', event: 'signup-v1' } as const;

/** "/review" is that page, "^/orders" is a pattern, "*" is every page. */
export const pathMatches = (pattern: string, path: string) => pattern === '*' || (pattern.startsWith('^') ? new RegExp(pattern).test(path) : pattern === path);

/** The page with the release's edits made, and which edits found their text. */
export function applyRelease(r: UnseenRelease, path: string, html: string): { html: string; applied: number[] } {
  const applied: number[] = [];
  let out = html;
  r.edits.forEach((e, i) => {
    if (!pathMatches(e.path, path) || !out.includes(e.find)) return;
    out = out.split(e.find).join(e.replace);
    applied.push(i);
  });
  if (r.css) out = out.replace('</style>', () => `\n${r.css}</style>`);
  for (const s of r.scripts ?? []) if (pathMatches(s.path, path)) out = out.replace('</body>', () => `<script>${s.js}</script>\n</body>`);
  return { html: out, applied };
}

/** Live today's own server, with one release's edits made to every page on the way out. */
export function unseenServer(r: UnseenRelease, onApplied: (edit: number) => void = () => undefined): FastifyInstance {
  const app = buildStoreServer({ role: 'baseline', initialBuild: 'baseline' });
  app.addHook('onSend', async (req, reply, payload) => {
    if (typeof payload !== 'string' || !String(reply.getHeader('content-type')).startsWith('text/html')) return payload;
    const done = applyRelease(r, req.url.split('?')[0]!, payload);
    done.applied.forEach(onApplied);
    reply.removeHeader('content-length');
    return done.html;
  });
  return app;
}
