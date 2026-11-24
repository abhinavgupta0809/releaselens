import { type DraftProblem, STEP_KIND_LABEL, type Step, type Target } from '@releaselens/contracts';

// Plain-language builders for the five supported step kinds. The editor holds
// real Step objects (empty strings are allowed while typing); validation is
// checkDraft from the shared contract, so the UI and API agree on every rule.

type Role = Extract<Target, { by: 'role' }>['role'];
type Kind = Step['type'];

export const KINDS: Kind[] = ['navigate', 'activate', 'enterText', 'assertVisible', 'checkpoint'];

const ROLE_LABEL: Record<Role, string> = {
  button: 'button', link: 'link', checkbox: 'checkbox', heading: 'heading', textbox: 'text box', alert: 'alert message', status: 'status message',
};
const CLICK_ROLES: Role[] = ['button', 'link', 'checkbox'];
const VISIBLE_ROLES: Role[] = ['heading', 'alert', 'status', 'button', 'link', 'textbox', 'checkbox'];

export function newStep(kind: Kind, id: string): Step {
  switch (kind) {
    case 'navigate': return { id, type: 'navigate', path: '/' };
    case 'activate': return { id, type: 'activate', target: { by: 'role', role: 'button', name: '', exact: true } };
    case 'enterText': return { id, type: 'enterText', target: { by: 'label', text: '', exact: true }, valueRef: 'fixture.' };
    case 'assertVisible': return { id, type: 'assertVisible', target: { by: 'role', role: 'heading', name: '', exact: true } };
    case 'checkpoint': return { id, type: 'checkpoint', label: '' };
  }
}

/** The next free "step-N" id. Ids never change when steps are reordered, so evidence stays aligned. */
export function nextStepId(steps: Step[]): string {
  const used = new Set(steps.map((s) => s.id));
  for (let n = steps.length + 1; ; n += 1) if (!used.has(`step-${n}`)) return `step-${n}`;
}

/** One-line plain-English summary of a step, used in read-only views. */
export function describeStep(step: Step): string {
  const what = (t: Target) =>
    t.by === 'role' ? `the ${ROLE_LABEL[t.role]} ${t.exact ? 'named' : 'whose name includes'} “${t.name}”`
      : t.by === 'label' ? `the field labelled “${t.text}”` : `the element with test id “${t.value}”`;
  switch (step.type) {
    case 'navigate': return `Go to page ${step.path}`;
    case 'activate': return `Click ${what(step.target)}`;
    case 'enterText': return `Type the test value “${step.valueRef.replace(/^fixture\./, '')}” into ${what(step.target)}`;
    case 'assertVisible': return `Check that ${what(step.target)} is visible`;
    case 'checkpoint': return `Checkpoint: ${step.label}`;
  }
}

const FieldProblem = ({ problems, field }: { problems: DraftProblem[]; field: string }) => {
  const mine = problems.filter((p) => p.field === field);
  return mine.length ? <p className="tc-problem" role="alert">{mine.map((p) => p.message).join(' ')}</p> : null;
};

function TargetFields({ target, roles, onChange, problems, prefix, stepNo }: {
  target: Target; roles: Role[]; onChange: (t: Target) => void; problems: DraftProblem[]; prefix: string; stepNo: number;
}) {
  const setBy = (by: Target['by']) => {
    if (by === target.by) return;
    onChange(by === 'role' ? { by, role: roles[0]!, name: '', exact: true } : by === 'label' ? { by, text: '', exact: true } : { by, value: '' });
  };
  return (
    <div className="tc-target">
      <label>
        Find it by
        <select aria-label={`Step ${stepNo}: find it by`} value={target.by} onChange={(e) => setBy(e.target.value as Target['by'])}>
          <option value="role">what it is and its name</option>
          <option value="label">its label</option>
          <option value="testId">a test id (from engineers)</option>
        </select>
      </label>
      {target.by === 'role' && (
        <>
          <label>
            What it is
            <select aria-label={`Step ${stepNo}: what it is`} value={target.role} onChange={(e) => onChange({ ...target, role: e.target.value as Role })}>
              {[...new Set([...roles, target.role])].map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
            </select>
          </label>
          <label className="tc-grow">
            Name shown on screen
            <input aria-label={`Step ${stepNo}: name shown on screen`} value={target.name} onChange={(e) => onChange({ ...target, name: e.target.value })} placeholder="Place order" />
          </label>
          <FieldProblem problems={problems} field={`${prefix}:name`} />
        </>
      )}
      {target.by === 'label' && (
        <>
          <label className="tc-grow">
            Label
            <input aria-label={`Step ${stepNo}: label`} value={target.text} onChange={(e) => onChange({ ...target, text: e.target.value })} placeholder="Email" />
          </label>
          <FieldProblem problems={problems} field={`${prefix}:text`} />
        </>
      )}
      {target.by === 'testId' && (
        <>
          <label className="tc-grow">
            Test id
            <input aria-label={`Step ${stepNo}: test id`} value={target.value} onChange={(e) => onChange({ ...target, value: e.target.value })} placeholder="checkout-submit" />
          </label>
          <FieldProblem problems={problems} field={`${prefix}:value`} />
        </>
      )}
      {target.by !== 'testId' && (
        <label className="tc-check">
          <input type="checkbox" checked={!target.exact} onChange={(e) => onChange({ ...target, exact: !e.target.checked })} />
          The text on screen may include more words
        </label>
      )}
      <FieldProblem problems={problems} field={`${prefix}:by`} />
      <FieldProblem problems={problems} field={`${prefix}:role`} />
    </div>
  );
}

export function StepEditor({ step, index, count, problems, onChange, onMove, onDelete }: {
  step: Step; index: number; count: number; problems: DraftProblem[];
  onChange: (s: Step) => void; onMove: (delta: -1 | 1) => void; onDelete: () => void;
}) {
  const n = index + 1;
  const prefix = `step:${index}`;
  const changeKind = (kind: Kind) => kind !== step.type && onChange(newStep(kind, step.id));

  let body: React.ReactNode;
  switch (step.type) {
    case 'navigate':
      body = (
        <>
          <label className="tc-grow">
            Page address on the site
            <input aria-label={`Step ${n}: page address`} value={step.path} onChange={(e) => onChange({ ...step, path: e.target.value })} placeholder="/checkout" />
          </label>
          <FieldProblem problems={problems} field={`${prefix}:path`} />
        </>
      );
      break;
    case 'activate':
      body = <TargetFields target={step.target} roles={CLICK_ROLES} onChange={(target) => onChange({ ...step, target })} problems={problems} prefix={prefix} stepNo={n} />;
      break;
    case 'assertVisible':
      body = <TargetFields target={step.target} roles={VISIBLE_ROLES} onChange={(target) => onChange({ ...step, target })} problems={problems} prefix={prefix} stepNo={n} />;
      break;
    case 'enterText':
      body = (
        <>
          <label>
            Test value to type
            <input
              aria-label={`Step ${n}: test value to type`}
              value={step.valueRef.replace(/^fixture\./, '')}
              onChange={(e) => onChange({ ...step, valueRef: `fixture.${e.target.value.trim()}` })}
              placeholder="email"
            />
          </label>
          <FieldProblem problems={problems} field={`${prefix}:valueRef`} />
          <p className="tc-hint">The value itself stays in the test data file on the API machine; it is never saved here.</p>
          <TargetFields target={step.target} roles={['textbox']} onChange={(target) => onChange({ ...step, target })} problems={problems} prefix={prefix} stepNo={n} />
        </>
      );
      break;
    case 'checkpoint':
      body = (
        <>
          <label className="tc-grow">
            What should be true at this point
            <input aria-label={`Step ${n}: checkpoint description`} value={step.label} onChange={(e) => onChange({ ...step, label: e.target.value })} placeholder="Order ready to submit" />
          </label>
          <FieldProblem problems={problems} field={`${prefix}:label`} />
        </>
      );
      break;
  }

  return (
    <li className="tc-step" aria-label={`Step ${n}`}>
      <div className="tc-step-head">
        <span className="tc-step-no">{n}</span>
        <select aria-label={`Step ${n}: kind of step`} value={step.type} onChange={(e) => changeKind(e.target.value as Kind)}>
          {KINDS.map((k) => <option key={k} value={k}>{STEP_KIND_LABEL[k]}</option>)}
        </select>
        <span className="tc-step-actions">
          <button type="button" className="secondary" onClick={() => onMove(-1)} disabled={index === 0} aria-label={`Move step ${n} up`}>↑</button>
          <button type="button" className="secondary" onClick={() => onMove(1)} disabled={index === count - 1} aria-label={`Move step ${n} down`}>↓</button>
          <button type="button" className="secondary tc-danger" onClick={onDelete} aria-label={`Delete step ${n}`}>Delete</button>
        </span>
      </div>
      <div className="tc-step-body">{body}</div>
      <FieldProblem problems={problems} field={prefix} />
      <FieldProblem problems={problems} field={`${prefix}:id`} />
      <FieldProblem problems={problems} field={`${prefix}:exact`} />
    </li>
  );
}
