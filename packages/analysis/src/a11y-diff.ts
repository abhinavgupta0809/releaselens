// Accessibility-tree diff (handoff task 3, decision 0010). Compares what the
// browser exposes to assistive technology (Playwright's ariaSnapshot: role,
// name, text) at the same checkpoint, old vs new. Browser-safe: no Node APIs.
//
// This is evidence, never a pass or fail: a tree can change for harmless
// reasons (a copy edit). The wording never says "accessible" and never claims
// that a screen reader was used.

export type TreeDiff = {
  /** Normalized snapshot lines present more often in the old tree than the new one. */
  removed: string[];
  added: string[];
  /** A role that kept its place but lost its name. */
  nameLost: { role: string; name: string }[];
  /** The same name under a different role. */
  roleChanged: { name: string; from: string; to: string }[];
  /** Structural roles that appear fewer times in the new tree (list, heading, table…). */
  structureLost: string[];
};

const STRUCTURAL = new Set([
  'list', 'listitem', 'heading', 'table', 'row', 'cell', 'columnheader', 'rowheader',
  'navigation', 'main', 'banner', 'contentinfo', 'region', 'form', 'article', 'complementary',
]);

type Parsed = { role: string; name: string | null };

// One snapshot line: `role "name" [attrs]: text`, with optional parts. Property lines (`/url: …`) are skipped.
const LINE = /^([a-z][a-z-]*)(?: "((?:[^"\\]|\\.)*)")?(?: \[[^\]]*\])*(?::.*)?$/;

const normalize = (snapshot: string): string[] =>
  snapshot.split('\n')
    .map((l) => l.trim().replace(/^- /, ''))
    .filter((l) => l.length > 0 && !l.startsWith('/'));

function parse(line: string): Parsed | null {
  const m = LINE.exec(line);
  return m ? { role: m[1]!, name: m[2] ?? null } : null;
}

function counts(lines: string[]): Map<string, number> {
  const c = new Map<string, number>();
  for (const l of lines) c.set(l, (c.get(l) ?? 0) + 1);
  return c;
}

/** Lines in `a` beyond their count in `b`, in `a`'s order. */
function surplus(a: string[], b: string[]): string[] {
  const left = counts(b);
  const out: string[] = [];
  for (const l of a) {
    const n = left.get(l) ?? 0;
    if (n > 0) left.set(l, n - 1);
    else out.push(l);
  }
  return out;
}

const roleCounts = (lines: string[]) => {
  const c = new Map<string, number>();
  for (const l of lines) {
    const p = parse(l);
    if (p) c.set(p.role, (c.get(p.role) ?? 0) + 1);
  }
  return c;
};

export function diffAccessibilityTree(baseline: string, candidate: string): TreeDiff {
  const b = normalize(baseline);
  const c = normalize(candidate);
  const removed = surplus(b, c);
  const added = surplus(c, b);

  const addedParsed = added.map(parse);
  const used = new Set<number>();
  const nameLost: TreeDiff['nameLost'] = [];
  const roleChanged: TreeDiff['roleChanged'] = [];
  for (const line of removed) {
    const r = parse(line);
    if (!r?.name) continue;
    const lost = addedParsed.findIndex((a, i) => !used.has(i) && a?.role === r.role && a.name === null);
    if (lost >= 0) {
      used.add(lost);
      nameLost.push({ role: r.role, name: r.name });
      continue;
    }
    const moved = addedParsed.findIndex((a, i) => !used.has(i) && a !== null && a.name === r.name && a.role !== r.role);
    if (moved >= 0) {
      used.add(moved);
      roleChanged.push({ name: r.name, from: r.role, to: addedParsed[moved]!.role });
    }
  }

  const before = roleCounts(b);
  const after = roleCounts(c);
  const structureLost = [...before.keys()].filter((role) => STRUCTURAL.has(role) && (after.get(role) ?? 0) < before.get(role)!);

  return { removed, added, nameLost, roleChanged, structureLost };
}

export type TreeChangeText = { headline: string; points: string[]; caveat: string };

const CAVEAT =
  'This compares the role and name the browser exposes, old vs new, at this checkpoint. ' +
  'It is not a screen-reader test, and a change is not necessarily a problem: check it by hand.';

/** Plain-English summary of a tree diff at one checkpoint, for a PM. */
export function describeTreeChange(diff: TreeDiff, checkpointLabel: string): TreeChangeText {
  const where = `At "${checkpointLabel}"`;
  if (diff.removed.length === 0 && diff.added.length === 0) {
    return { headline: `${where}, what each version tells assistive technology is the same.`, points: [], caveat: CAVEAT };
  }
  const points: string[] = [];
  for (const n of diff.nameLost) {
    points.push(`The ${n.role} "${n.name}" no longer has a name, so a screen reader would announce it only as "${n.role}".`);
  }
  for (const r of diff.roleChanged) {
    points.push(`"${r.name}" changed from a ${r.from} to a ${r.to}, so it is no longer exposed as a ${r.from}.`);
  }
  const lost = new Set(diff.structureLost);
  if (lost.has('list')) {
    points.push('A list was removed: its items are now plain text, so a screen reader no longer announces a list or how many items it has.');
    lost.delete('list');
    lost.delete('listitem');
  }
  for (const role of lost) points.push(`There are fewer "${role}" elements than on the old version.`);
  if (points.length === 0) {
    points.push(`${diff.removed.length} line(s) of the tree were removed and ${diff.added.length} added; the details are under "For engineers".`);
  }
  return { headline: `${where}, what the new version tells assistive technology changed.`, points, caveat: CAVEAT };
}
