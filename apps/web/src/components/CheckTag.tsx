import type { CheckState } from '@releaselens/analysis/plain-english';
import { CHECK_TAG } from '../labels';

/** A check's state as text plus an icon shape; colour only reinforces it. */
export function CheckTag({ state }: { state: CheckState }) {
  const { icon, label } = CHECK_TAG[state];
  return (
    <span className={`check-tag check-${state}`}>
      <span className="check-icon" aria-hidden="true">{icon}</span>
      {label}
    </span>
  );
}
