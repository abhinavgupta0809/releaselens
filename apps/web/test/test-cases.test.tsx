// @vitest-environment jsdom
// Test data only: a fake API answering with hand-built test case records.
import type { Flow, OptionsView, TestCaseVersion, TestCaseView } from '@releaselens/contracts';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { NewComparison } from '../src/pages/NewComparison';
import { TestCaseEditor } from '../src/pages/TestCaseEditor';
import { TestCases } from '../src/pages/TestCases';

const flow = (id: string, name: string, steps: Flow['steps']): Flow => ({ schemaVersion: 1, id, name, task: 'Ask for a refund', fixtureRef: 'my-app', steps });
const STEPS: Flow['steps'] = [
  { id: 'open', type: 'navigate', path: '/orders' },
  { id: 'refund', type: 'activate', target: { by: 'role', role: 'button', name: 'Request refund', exact: true } },
];
const version = (n: number, f: Flow): TestCaseVersion => ({ schemaVersion: 1, testCaseId: 'refund', version: n, flow: f, flowHash: `hash-${n}`, createdAt: '2026-11-24T10:00:00.000Z' });
const V1 = version(1, flow('refund-v1', 'Request a refund', STEPS));
const V2 = version(2, flow('refund-v2', 'Request a refund (v2)', STEPS.slice(0, 1)));
const SAVED: TestCaseView = { id: 'refund', source: 'saved', versions: [V1, V2] };
const BUILTIN: TestCaseView = { id: 'checkout', source: 'builtin', versions: [{ ...V1, testCaseId: 'checkout', createdAt: null, flow: flow('checkout-v1', 'Complete checkout', STEPS) }] };
const OPTIONS: OptionsView = { builds: [{ id: 'cand-01', label: 'Candidate build 01' }], profiles: [{ id: 'standard', label: 'Standard pointer', verification: 'verified' }], customTargets: { allowedHosts: [] } };

type Call = { method: string; url: string; body: unknown };
let calls: Call[];
let routes: Record<string, (body: unknown) => [number, unknown]>;

beforeEach(() => {
  calls = [];
  routes = {
    'GET /api/v1/options': () => [200, OPTIONS],
    'GET /api/v1/runs': () => [200, { runs: [] }],
    'GET /api/v1/test-cases': () => [200, { testCases: [
      { id: 'refund', source: 'saved', name: V2.flow.name, task: 'Ask for a refund', latestVersion: 2, stepCount: 1, updatedAt: V2.createdAt },
      { id: 'checkout', source: 'builtin', name: 'Complete checkout', task: 'Buy', latestVersion: 1, stepCount: 2, updatedAt: null },
    ] }],
    'GET /api/v1/test-cases/refund': () => [200, SAVED],
    'GET /api/v1/test-cases/checkout': () => [200, BUILTIN],
    'GET /api/v1/test-cases/refund/versions/1': () => [200, V1],
    'GET /api/v1/test-cases/refund/versions/2': () => [200, V2],
  };
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, url, body });
    const handler = routes[`${method} ${url}`];
    const [status, json] = handler ? handler(body) : [404, { error: { code: 'not_found', message: 'Not found.' } }];
    return new Response(JSON.stringify(json), { status, headers: { 'content-type': 'application/json' } });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('TestCaseEditor', () => {
  test('a new test case is built from plain-language steps and saved without touching JSON', async () => {
    routes['POST /api/v1/test-cases'] = () => [201, { ...V1, testCaseId: 'sign-in' }];
    const navigate = vi.fn();
    render(<TestCaseEditor navigate={navigate} search="" />);

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Sign in' } });
    fireEvent.change(screen.getByLabelText('What the user is trying to do'), { target: { value: 'Sign in with the test account' } });
    fireEvent.change(screen.getByLabelText('Step 1: page address'), { target: { value: '/login' } });
    fireEvent.click(screen.getByRole('button', { name: '+ Type' }));
    fireEvent.change(screen.getByLabelText('Step 2: test value to type'), { target: { value: 'email' } });
    fireEvent.change(screen.getByLabelText('Step 2: label'), { target: { value: 'Email' } });
    fireEvent.click(screen.getByRole('button', { name: '+ Click' }));
    fireEvent.change(screen.getByLabelText('Step 3: name shown on screen'), { target: { value: 'Sign in' } });
    fireEvent.click(screen.getByRole('button', { name: '+ Checkpoint' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete step 4' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save test case' }));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/test-cases/sign-in'));
    const post = calls.find((c) => c.method === 'POST')!;
    expect(post.body).toEqual({
      draft: {
        name: 'Sign in', task: 'Sign in with the test account', fixtureRef: 'my-app',
        steps: [
          { id: 'step-1', type: 'navigate', path: '/login' },
          { id: 'step-2', type: 'enterText', target: { by: 'label', text: 'Email', exact: true }, valueRef: 'fixture.email' },
          { id: 'step-3', type: 'activate', target: { by: 'role', role: 'button', name: 'Sign in', exact: true } },
        ],
      },
    });
  });

  test('problems appear in plain English next to the field, and nothing is sent', async () => {
    render(<TestCaseEditor navigate={vi.fn()} search="" />);
    fireEvent.change(screen.getByLabelText('Step 1: page address'), { target: { value: 'login' } });
    fireEvent.click(screen.getByRole('button', { name: '+ Click' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save test case' }));

    const summary = screen.getByRole('list', { name: 'Test case problems' });
    expect(within(summary).getByText('Give the test case a name, for example Request a refund.')).toBeTruthy();
    const step1 = screen.getByRole('listitem', { name: 'Step 1' });
    expect(within(step1).getByRole('alert').textContent).toContain('Step 1 (Go to page): the page address must start with /');
    const step2 = screen.getByRole('listitem', { name: 'Step 2' });
    expect(within(step2).getByRole('alert').textContent).toContain('Step 2 (Click): type the name shown on the screen');
    expect(document.body.textContent).not.toMatch(/steps\.\d|Too small|Invalid string|regex/);
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  test('steps can be reordered and keep their ids', async () => {
    render(<TestCaseEditor navigate={vi.fn()} search="" />);
    fireEvent.click(screen.getByRole('button', { name: '+ Checkpoint' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move step 2 up' }));
    expect((screen.getByLabelText('Step 1: kind of step') as HTMLSelectElement).value).toBe('checkpoint');
    expect(screen.getByLabelText('Flow JSON').textContent).toMatch(/"id": "step-2",\s+"type": "checkpoint"[\s\S]*"id": "step-1",\s+"type": "navigate"/);
  });

  test('editing a saved test case saves the next version based on the latest', async () => {
    routes['POST /api/v1/test-cases/refund/versions'] = (body) => [201, version(3, flow('refund-v3', (body as { draft: { name: string } }).draft.name, STEPS.slice(0, 1)))];
    render(<TestCaseEditor navigate={vi.fn()} id="refund" search="" />);
    const name = await screen.findByLabelText('Name');
    expect((name as HTMLInputElement).value).toBe('Request a refund (v2)');
    fireEvent.change(name, { target: { value: 'Refund, third try' } });
    expect((screen.getByRole('button', { name: 'Run against old vs new' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Save as version 3' }));

    expect(await screen.findByText(/Saved as version 3\. Version 2 is kept unchanged/)).toBeTruthy();
    expect(calls.find((c) => c.method === 'POST')!.body).toMatchObject({ basedOnVersion: 2, draft: { name: 'Refund, third try' } });
    expect((screen.getByRole('button', { name: 'Run against old vs new' }) as HTMLButtonElement).disabled).toBe(false);
  });

  test('an old version is read-only and runs that exact version', async () => {
    const navigate = vi.fn();
    render(<TestCaseEditor navigate={navigate} id="refund" search="?version=1" />);
    expect(await screen.findByText(/You are looking at version 1/)).toBeTruthy();
    expect(screen.getByLabelText('Name').matches(':disabled')).toBe(true);
    expect(screen.queryByRole('button', { name: /Save/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Run against old vs new' }));
    expect(navigate).toHaveBeenCalledWith('/?testCase=refund&version=1');
  });

  test('a built-in is read-only and offers a copy', async () => {
    const navigate = vi.fn();
    render(<TestCaseEditor navigate={navigate} id="checkout" search="" />);
    expect(await screen.findByText(/Built-in test cases ship with ReleaseLens/)).toBeTruthy();
    expect(screen.getByLabelText('Step 1: page address').matches(':disabled')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Copy to edit' }));
    expect(navigate).toHaveBeenCalledWith('/test-cases/new?from=checkout');
  });

  test('a copy starts as a new test case with the source steps', async () => {
    render(<TestCaseEditor navigate={vi.fn()} search="?from=checkout" />);
    expect(((await screen.findByLabelText('Name')) as HTMLInputElement).value).toBe('Copy of Complete checkout');
    expect((screen.getByLabelText('Step 2: name shown on screen') as HTMLInputElement).value).toBe('Request refund');
    expect(screen.getByRole('button', { name: 'Save test case' })).toBeTruthy();
  });
});

describe('TestCases list', () => {
  test('lists saved and built-in test cases with a run link for the latest version', async () => {
    render(<TestCases navigate={vi.fn()} />);
    expect(await screen.findByText('Request a refund (v2)')).toBeTruthy();
    const links = screen.getAllByRole('link', { name: 'Run against old vs new' }).map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/?testCase=refund&version=2', '/?testCase=checkout&version=1']);
  });
});

describe('NewComparison with a test case', () => {
  test('a linked test case version is selected and its exact flow is sent', async () => {
    routes['POST /api/v1/projects/demo/runs'] = () => [202, { runId: 'run_x' }];
    const navigate = vi.fn();
    render(<NewComparison navigate={navigate} search="?testCase=refund&version=1" />);
    expect(await screen.findByText(/Test case “Request a refund”, version 1: 2 steps/)).toBeTruthy();
    expect(screen.queryByLabelText('Flow (JSON)')).toBeNull();
    fireEvent.change(screen.getByLabelText(/Baseline URL/), { target: { value: 'http://localhost:5000' } });
    fireEvent.change(screen.getByLabelText(/Candidate URL/), { target: { value: 'http://localhost:5001' } });
    fireEvent.click(screen.getByRole('button', { name: 'Run comparison' }));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/runs/run_x'));
    expect(calls.find((c) => c.method === 'POST')!.body).toMatchObject({ target: 'custom', flow: V1.flow });
  });

  test('choosing a test case from the list loads its latest version; the JSON option is still there', async () => {
    render(<NewComparison navigate={vi.fn()} search="" />);
    fireEvent.click(await screen.findByRole('radio', { name: /Your app/ }));
    expect(screen.getByLabelText('Flow (JSON)')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Test case'), { target: { value: 'refund' } });
    expect(await screen.findByText(/Test case “Request a refund \(v2\)”, version 2: 1 steps/)).toBeTruthy();
  });
});
