import { useState } from 'react';
import { Icon } from './Icon';

/** Copies text. When the browser won't allow it, shows the text so it can be copied by hand. */
export function CopyButton({ text, label }: { text: () => string; label: string }) {
  const [state, setState] = useState<'idle' | 'done' | 'manual'>('idle');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text());
      setState('done');
    } catch {
      setState('manual');
    }
  };
  return (
    <div className="copy">
      <button type="button" className="secondary" onClick={copy}><Icon name="copy" size={16} /> {label}</button>
      <span role="status">{state === 'done' && 'Copied. Paste it where you need it.'}{state === 'manual' && 'Your browser blocked copying. Select the text below.'}</span>
      {state === 'manual' && <textarea readOnly rows={10} value={text()} aria-label={`${label}: text`} onFocus={(e) => e.target.select()} />}
    </div>
  );
}
