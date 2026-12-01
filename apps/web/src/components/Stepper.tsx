import { Icon } from './Icon';

export type StepId = 'look' | 'code' | 'test' | 'decide' | 'changes';
export const STEPS: { id: StepId; label: string }[] = [
  { id: 'look', label: 'Try both versions' },
  { id: 'code', label: 'See the code difference' },
  { id: 'test', label: 'Test it like people' },
  { id: 'decide', label: 'See the result and decide' },
  { id: 'changes', label: 'See what changed' },
];

/** Where you are, what's done and what's next. A step without a link isn't available yet. */
export function Stepper({ current, done, hrefs, navigate }: {
  current: StepId; done: StepId[]; hrefs: Partial<Record<StepId, string>>; navigate: (path: string) => void;
}) {
  return (
    <nav aria-label="Steps">
      <ol className="stepper">
        {STEPS.map((s, i) => {
          const href = hrefs[s.id];
          const isDone = done.includes(s.id) && s.id !== current;
          const body = (
            <>
              <span className="step-mark">{isDone ? <Icon name="check" size={16} /> : i + 1}</span>
              <span>{s.label}{isDone && <span className="visually-hidden"> (done)</span>}</span>
            </>
          );
          return (
            <li key={s.id} className={s.id === current ? 'step-now' : isDone ? 'step-done' : undefined}>
              {href && s.id !== current
                ? <a href={href} onClick={(e) => { if (href.startsWith('#')) return; e.preventDefault(); navigate(href); }}>{body}</a>
                : <span aria-current={s.id === current ? 'step' : undefined}>{body}</span>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
