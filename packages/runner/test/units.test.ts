import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FlowSchema } from '@releaselens/contracts';
import { describe, expect, test } from 'vitest';
import { flowHash, isAllowedRequest, originOf, PROFILES, pngSize } from '../src/index';

const root = resolve(import.meta.dirname, '../../..');
const flow = FlowSchema.parse(JSON.parse(readFileSync(resolve(root, 'fixtures/flows/checkout-v1.json'), 'utf8')));

describe('egress', () => {
  test('allows only the exact fixture origin', () => {
    const origin = 'http://127.0.0.1:4101';
    expect(isAllowedRequest('http://127.0.0.1:4101/cart', origin)).toBe(true);
    expect(isAllowedRequest('http://127.0.0.1:4100/cart', origin)).toBe(false);
    expect(isAllowedRequest('http://localhost:4101/cart', origin)).toBe(false);
    expect(isAllowedRequest('https://example.com/', origin)).toBe(false);
    expect(isAllowedRequest('data:image/png;base64,AAAA', origin)).toBe(true);
    expect(isAllowedRequest('not a url', origin)).toBe(false);
  });

  test('also allows exactly the extra origins a run lists, nothing broader', () => {
    const origin = 'http://127.0.0.1:5000';
    const alsoAllow = ['https://api.example.test'];
    expect(isAllowedRequest('https://api.example.test/products?page=1', origin, alsoAllow)).toBe(true);
    expect(isAllowedRequest('http://api.example.test/products', origin, alsoAllow)).toBe(false);
    expect(isAllowedRequest('https://cdn.api.example.test/x.js', origin, alsoAllow)).toBe(false);
    expect(isAllowedRequest('https://api.example.test:8443/', origin, alsoAllow)).toBe(false);
  });

  test('records only the origin of a blocked request', () => {
    expect(originOf('https://tracker.example.test/pixel?user=secret')).toBe('https://tracker.example.test');
    expect(originOf('not a url')).toBe('unparseable URL');
  });
});

describe('flowHash', () => {
  test('is stable under key reordering and changes when a step changes', () => {
    const reordered = JSON.parse(JSON.stringify(flow, Object.keys(flow).reverse()));
    const shuffled = { ...reordered, steps: flow.steps.map((s) => Object.fromEntries(Object.entries(s).reverse())) };
    expect(flowHash(FlowSchema.parse(shuffled))).toBe(flowHash(flow));
    const edited = structuredClone(flow);
    edited.steps[1] = { id: 'add', type: 'activate', target: { by: 'role', role: 'button', name: 'Add Ceramic Mug to cart', exact: true } };
    expect(flowHash(edited)).not.toBe(flowHash(flow));
    expect(flowHash(flow)).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('profiles', () => {
  test('zoom is the browser’s own and reflow is labelled as emulation', () => {
    expect(PROFILES.zoom300).toMatchObject({ verification: 'verified', viewport: null, zoom: 3 });
    expect(PROFILES.zoom400).toMatchObject({ verification: 'verified', viewport: null, zoom: 4 });
    for (const id of ['standard', 'small_screen', 'reflow320', 'keyboard', 'pointer_cancel'] as const) expect(PROFILES[id].zoom).toBeUndefined();
    expect(PROFILES.reflow320).toMatchObject({ verification: 'emulated_reflow', viewport: { width: 320, height: 240 } });
    expect(PROFILES.reflow320.label).toContain('not native browser zoom');
    expect(PROFILES.standard).toMatchObject({ verification: 'verified', viewport: { width: 1280, height: 960 } });
  });
});

describe('pngSize', () => {
  test('reads width and height from the IHDR chunk', () => {
    const png = Buffer.alloc(24);
    png.write('\x89PNG\r\n\x1a\n', 0, 'latin1');
    png.writeUInt32BE(320, 16);
    png.writeUInt32BE(240, 20);
    expect(pngSize(png)).toEqual({ width: 320, height: 240 });
  });
});
