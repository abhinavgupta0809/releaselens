import type { Finding, Review, ReviewInput } from '@releaselens/contracts';
import { useState } from 'react';
import { api } from '../api';
import { ACTIONS, DISPOSITIONS, formatTime } from '../labels';
import { decisionOf, DECISIONS } from '../problems';
import { Icon } from './Icon';

type Save = (findingId: string, input: ReviewInput) => Promise<Review>;

const inWords = (r: Review) => decisionOf(r)?.label
  ?? `${DISPOSITIONS.find((d) => d.value === r.disposition)?.label ?? r.disposition}, ${ACTIONS.find((a) => a.value === r.action)?.label ?? r.action}`;

/** The person's decision about one problem, saved against every check that saw it, apart from the AI's words. */
export function ReviewPanel({ findings, reviews, save = api.saveReview, onSaved }: { findings: Finding[]; reviews: Review[]; save?: Save; onSaved?: (reviews: Review[]) => void }) {
  const mine = reviews.filter((r) => findings.some((f) => f.id === r.findingId));
  const latest = [...mine].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
  const [choice, setChoice] = useState<string | null>(decisionOf(latest)?.id ?? null);
  const [note, setNote] = useState(latest?.note ?? '');
  const [saved, setSaved] = useState<Review | null>(latest);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const picked = DECISIONS.find((d) => d.id === choice) ?? null;
  const group = `decision-${findings[0]?.id}`;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!picked) return;
    setSaving(true);
    setError(null);
    const done: Review[] = [];
    try {
      for (const f of findings) done.push(await save(f.id, { disposition: picked.disposition, action: picked.action, note }));
      setSaved(done.at(-1)!);
    } catch (err) {
      const why = err instanceof Error ? err.message : 'Saving failed.';
      setError(done.length ? `Saved for ${done.length} of ${findings.length} checks, then stopped: ${why} Save again to finish.` : why);
    } finally {
      setSaving(false);
      if (done.length) onSaved?.(done);
    }
  };

  return (
    <form className="decide" onSubmit={submit} aria-label="Your decision">
      <fieldset>
        <legend>Your decision</legend>
        <div className="decide-options">
          {DECISIONS.map((d) => (
            <label key={d.id} className={choice === d.id ? 'decide-option decide-on' : 'decide-option'}>
              <input type="radio" name={group} value={d.id} checked={choice === d.id} onChange={() => setChoice(d.id)} aria-describedby={`${group}-${d.id}`} aria-label={d.label} />
              <span><strong>{d.label}</strong><span id={`${group}-${d.id}`}>{d.hint}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="note-field">Why (optional)<textarea value={note} maxLength={2000} rows={2} onChange={(e) => setNote(e.target.value)} aria-label="Note" /></label>
      <div className="decide-foot">
        <button type="submit" disabled={!picked || saving}>{saving ? 'Saving…' : 'Save decision'}</button>
        <div role="status" aria-live="polite">
          {saved && <p className="saved"><Icon name="check" size={16} /> {inWords(saved)}. Saved revision {saved.revision} at {formatTime(saved.createdAt)}</p>}
          {saved?.note && <p className="saved-note">{saved.note}</p>}
          {error && <p className="error">Could not save: {error}</p>}
        </div>
      </div>
    </form>
  );
}
