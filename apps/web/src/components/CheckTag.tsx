import type { CheckState } from '@releaselens/analysis/plain-english';
import { CHECK_TAG } from '../labels';
import { Icon } from './Icon';

/** A check's state: words and an icon shape, with colour only as reinforcement. */
export function CheckTag({ state }: { state: CheckState }) {
  const t = CHECK_TAG[state];
  return <span className={`check-tag check-${state}`}><span className="check-icon"><Icon name={t.icon} size={14} /></span>{t.label}</span>;
}
