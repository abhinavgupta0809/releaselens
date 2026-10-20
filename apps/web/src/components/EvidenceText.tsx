import { evidenceAnchor } from '../labels';

/** Links to evidence by ID; jumps to the screenshot or timeline row without leaving the page. */
export function EvidenceLinks({ ids, labels }: { ids: string[]; labels: Record<string, string> }) {
  if (!ids.length) return null;
  return (
    <span className="evidence-links">
      {ids.map((id) => (
        <a key={id} href={`#${evidenceAnchor(id)}`} title={id}>
          {labels[id] ?? id}
        </a>
      ))}
    </span>
  );
}

/** Renders text with [id, id] citations turned into evidence links. */
export function CitedText({ text, labels }: { text: string; labels: Record<string, string> }) {
  const parts = text.split(/\[([^\]]+)\]/g);
  return (
    <p>
      {parts.map((part, i) =>
        i % 2 === 1 ? <EvidenceLinks key={i} ids={part.split(/,\s*/)} labels={labels} /> : <span key={i}>{part}</span>,
      )}
    </p>
  );
}
