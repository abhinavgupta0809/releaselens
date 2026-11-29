import type { Finding, Review, ReviewAction, ReviewDisposition, ReviewInput } from '@releaselens/contracts';
import { useState } from 'react';
import { Icon } from './Icon';
import { api } from '../api';
import { ACTIONS, DISPOSITIONS, formatTime } from '../labels';

type Save = (findingId: string, input: ReviewInput) => Promise<Review>;

/**
 * The PM's release decision for one finding, kept separate from the AI
 * suggestion. Contract values are unchanged; only the wording is PM-facing.
 */
export function ReviewPanel({ finding, review, save = api.saveReview, title }: { finding: Finding; review: Review | null; save?: Save; title?: string }) {
  const [disposition, setDisposition] = useState<ReviewDisposition | null>(review?.disposition ?? null);
  const [action, setAction] = useState<ReviewAction | null>(review?.action ?? null);
  const [note, setNote] = useState(review?.note ?? '');
  const [saved, setSaved] = useState<Review | null>(review);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!disposition || !action) return;
    setSaving(true);
    setError(null);
    try {
      setSaved(await save(finding.id, { disposition, action, note }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Saving failed.');
    } finally {
      setSaving(false);
    }
  };

  const group = `review-${finding.id}`;
  return (
    <form className="review" onSubmit={submit} aria-label={title ? `Your release decision: ${title}` : 'Your release decision'}>
      <h3 className="review-title">{title ?? 'Your release decision'}</h3>
      <p className="note">ReleaseLens records what the test saw. You decide what it means for the release; your decision is saved as a new revision each time.</p>
      <div className="review-groups">
        <fieldset>
          <legend>Is this a real problem?</legend>
          {DISPOSITIONS.map((d) => (
            <div key={d.value} className="choice">
              <label>
                <input type="radio" name={`${group}-disposition`} value={d.value} checked={disposition === d.value}
                  onChange={() => setDisposition(d.value)} aria-describedby={`${group}-${d.value}-hint`} />
                {d.label}
              </label>
              <span id={`${group}-${d.value}-hint`} className="choice-hint">{d.hint}</span>
            </div>
          ))}
        </fieldset>
        <fieldset>
          <legend>What should happen next?</legend>
          {ACTIONS.map((a) => (
            <div key={a.value} className="choice">
              <label>
                <input type="radio" name={`${group}-action`} value={a.value} checked={action === a.value}
                  onChange={() => setAction(a.value)} aria-describedby={`${group}-${a.value}-hint`} />
                {a.label}
              </label>
              <span id={`${group}-${a.value}-hint`} className="choice-hint">{a.hint}</span>
            </div>
          ))}
        </fieldset>
      </div>
      <label className="note-field">
        Note
        <textarea value={note} maxLength={2000} rows={3} onChange={(e) => setNote(e.target.value)} />
      </label>
      <button type="submit" disabled={!disposition || !action || saving}>{saving ? 'Saving…' : 'Save review'}</button>
      <div role="status" aria-live="polite">
        {saved && (
          <>
            <p className="saved"><Icon name="check" size={16} /> Saved revision {saved.revision} at {formatTime(saved.createdAt)}</p>
            {saved.note && <p className="saved-note">{saved.note}</p>}
          </>
        )}
        {error && <p className="error">Could not save: {error}</p>}
      </div>
    </form>
  );
}
