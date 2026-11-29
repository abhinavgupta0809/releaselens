/** Old and new keep the same name and colour on every screen. */
export function VersionLabel({ side, name }: { side: 'old' | 'new'; name?: string }) {
  return <span className={`version version-${side}`}>{side === 'old' ? 'Live today' : name ?? 'Next release'}</span>;
}
