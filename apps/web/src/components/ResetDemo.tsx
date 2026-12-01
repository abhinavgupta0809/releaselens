import { useRef, useState } from 'react';
import { api } from '../api';
import { Icon } from './Icon';

/** Puts the demo back to its start, after saying exactly what that does. */
export function ResetDemo({ onReset }: { onReset: (message: string) => void }) {
  const dialog = useRef<HTMLDialogElement | null>(null);
  const [results, setResults] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = () => { setResults(true); setError(null); dialog.current?.showModal(); };
  const reset = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api.resetDemo({ results });
      dialog.current?.close();
      const missing = r.storesReached < 2 ? ' One of the demo apps isn’t running; it will start empty.' : '';
      onReset(`Demo reset. ${results ? `${r.archivedRuns} past ${r.archivedRuns === 1 ? 'result' : 'results'} moved to data/${r.archive}.` : 'Past results kept.'}${missing}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The reset failed.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button type="button" className="quiet reset-open" onClick={open}><Icon name="restart" size={16} /> Reset demo</button>
      <dialog ref={dialog} className="reset" aria-labelledby="reset-title">
        <h2 id="reset-title">Reset the demo?</h2>
        <p>This empties every cart, booking and seat in the demo apps and starts them again.</p>
        <label><input type="checkbox" checked={results} onChange={(e) => setResults(e.target.checked)} /> <span>Also clear past results and decisions. They’re moved to <code>data/archive</code> on this computer, not deleted.</span></label>
        <p className="note">Kept: your test cases, the evaluation results and the AI spending record.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <p className="actions">
          <button type="button" className="secondary" onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="button" onClick={reset} disabled={busy}>{busy ? 'Resetting…' : 'Reset demo'}</button>
        </p>
      </dialog>
    </>
  );
}
