import type { Finding, Review, ReviewAction, ReviewDisposition, ReviewInput } from '@releaselens/contracts';
import { useState } from 'react';
import { api } from '../api';
import { ACTIONS, DISPOSITIONS, formatTime } from '../labels';

type Save = (findingId: string, input: ReviewInput) => Promise<Review>;

/** The reviewer's decision, kept separate from the AI suggestion. */
export function ReviewPanel({ finding, review, save = api.saveReview }: { finding: Finding; review: Review | null; save?: Save }) {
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
    <form className="review" onSubmit={submit} aria-label="Your review">
      <h4>Your review</h4>
      <fieldset>
        <legend>Disposition</legend>
        {DISPOSITIONS.map((d) => (
          <label key={d.value}>
            <input type="radio" name={`${group}-disposition`} value={d.value} checked={disposition === d.value} onChange={() => setDisposition(d.value)} />
            {d.label}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Action</legend>
        {ACTIONS.map((a) => (
          <label key={a.value}>
            <input type="radio" name={`${group}-action`} value={a.value} checked={action === a.value} onChange={() => setAction(a.value)} />
            {a.label}
          </label>
        ))}
      </fieldset>
      <label className="note-field">
        Note
        <textarea value={note} maxLength={2000} rows={3} onChange={(e) => setNote(e.target.value)} />
      </label>
      <button type="submit" disabled={!disposition || !action || saving}>{saving ? 'Saving…' : 'Save review'}</button>
      <div role="status" aria-live="polite">
        {saved && (
          <>
            <p className="saved">Saved revision {saved.revision} at {formatTime(saved.createdAt)}</p>
            {saved.note && <p className="saved-note">{saved.note}</p>}
          </>
        )}
        {error && <p className="error">Could not save: {error}</p>}
      </div>
    </form>
  );
}
