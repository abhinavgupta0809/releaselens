const TERMS: [string, string][] = [
  ['Live today', 'The version people use now. Also called the old version or baseline.'],
  ['Next release', 'The version you are about to ship. Also called the new version or candidate.'],
  ['Regression', 'Something that worked on the live version and no longer works on the next release.'],
  ['Regression test', 'Doing the same task on both versions to find regressions. Comparing code lines is not a regression test.'],
  ['Flow', 'The screens someone goes through to finish a task, such as buying a bag.'],
  ['Check', 'One flow, done on both versions, the way one kind of person would do it.'],
  ['Stuck here', 'The step where the next release stopped someone and the live version did not.'],
  ['No mouse', 'Only real Tab, Enter and Space key presses. It is not a screen-reader test.'],
  ['Zoomed in to 300% or 400%', 'The browser’s own zoom, as someone with low vision would use it. Every run proves the zoom took effect, or it reports no result.'],
  ['Presses twice', 'The task’s last button is pressed twice quickly, and the test counts what the browser sends. It can’t see whether a server ignores the second one. On your own app, use a test account: a second request may be real.'],
  ['Finger or mouse slips off', 'A press that slides off the control before letting go. It should cancel. This matters for people whose hands shake.'],
  ['AI explanation', 'Text written by an AI from the recorded evidence. It cannot change what the browser recorded. If it fails our checks it is withheld.'],
  ['pass@5 and pass^5', 'Ask an AI five times: right at least once (pass@5), or right all five times (pass^5). People see one answer, so pass^5 matters more.'],
];
export function Help() {
  return (
    <div className="help">
      <h1>What the words mean</h1>
      <dl>{TERMS.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>
    </div>
  );
}
