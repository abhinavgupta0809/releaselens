import type { ReactNode } from 'react';

export type Box = { x: number; y: number; width: number; height: number };
export type MarkTone = 'tap' | 'ghost' | 'stop';
export type ScreenMark = { tone: MarkTone; box: Box; label: string };

export const deviceFor = (width: number): 'phone' | 'laptop' => (width < 500 ? 'phone' : 'laptop');

/** A simulated phone or laptop around a screen. The screen's own pixels are never changed. */
export function Device({ kind, tone, children }: { kind: 'phone' | 'laptop'; tone?: 'bad' | 'ok'; children: ReactNode }) {
  return (
    <div className={`sim sim-${kind}${tone ? ` sim-${tone}` : ''}`}>
      <div className="sim-body">
        {kind === 'phone' && <span className="sim-island" aria-hidden="true" />}
        <div className="sim-screen">{children}</div>
        {kind === 'phone' && <span className="sim-home" aria-hidden="true" />}
      </div>
      {kind === 'laptop' && <span className="sim-base" aria-hidden="true" />}
    </div>
  );
}

/** Marks drawn over a screenshot from recorded positions, with words. */
export function Marks({ marks, width, height }: { marks: ScreenMark[]; width: number; height: number }) {
  const pct = (n: number, of: number) => `${(n / of) * 100}%`;
  return (
    <>
      {marks.filter(({ box: b }) => b.x >= 0 && b.y >= 0 && b.x < width && b.y < height).map((m) => (
        <span key={m.label} className={`mark mark-${m.tone}`} style={{ left: pct(m.box.x, width), top: pct(m.box.y, height), width: pct(m.box.width, width), height: pct(m.box.height, height) }}>
          <span className={`mark-label${m.box.x > width * 0.55 ? ' mark-label-left' : ''}`}>{m.label}</span>
        </span>
      ))}
    </>
  );
}
