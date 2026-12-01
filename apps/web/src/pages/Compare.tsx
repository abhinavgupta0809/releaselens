import { type OptionsView, type ProfileId } from '@releaselens/contracts';
import { useEffect, useState } from 'react';
import { api } from '../api';
import { ChangeViewer, SlideCompare } from '../components/ChangeViewer';
import { CodeDiffView } from '../components/CodeDiff';
import { FlowStrip } from '../components/FlowStrip';
import { Icon, type IconName } from '../components/Icon';
import { PrototypePair, SizeToggle } from '../components/Prototype';
import { Stepper, type StepId } from '../components/Stepper';
import { PROFILE_PLAIN } from '../labels';
import { findRelease, liveScreens, lookSummary, type Size } from '../prototypes';

const PEOPLE: { id: ProfileId; icon: IconName; who: string }[] = [
  { id: 'standard', icon: 'mouse', who: 'Someone clicking with a mouse on a laptop' },
  { id: 'small_screen', icon: 'phone', who: 'Someone on a phone-sized screen' },
  { id: 'keyboard', icon: 'keyboard', who: 'Someone who can’t use a mouse, so presses Tab and Enter' },
  { id: 'zoom300', icon: 'zoom', who: 'Someone with low vision who zooms the browser to 300%' },
  { id: 'zoom400', icon: 'zoom', who: 'Someone with low vision who zooms the browser to 400%' },
  { id: 'double_press', icon: 'twice', who: 'Someone whose hand shakes, or who is impatient: they press the last button twice' },
  { id: 'pointer_cancel', icon: 'slip', who: 'Someone whose hand shakes: they press by mistake, slide off and let go' },
];

const TASKS: Record<string, string> = {
  shop: 'Add the Canvas Bag, check out, and place the order.',
  clinic: 'Choose Dr. Rivera, pick 10:30 AM, and confirm the booking.',
  event: 'Get a seat, enter any name and email, and reserve it.',
};

export function Compare({ buildId, step, runId, navigate }: { buildId: string; step: StepId; /** The test that led here, so its result is one step back. */ runId: string | null; navigate: (path: string) => void }) {
  const found = findRelease(buildId);
  const [size, setSize] = useState<Size>('laptop');
  const [open, setOpen] = useState({ screen: 'start', jump: 0 });
  const [mode, setMode] = useState<'marks' | 'slide' | 'try'>('marks');
  const openScreen = (screen: string) => setOpen((o) => ({ screen, jump: o.jump + 1 }));
  const [chosen, setChosen] = useState<ProfileId[]>(PEOPLE.map((p) => p.id));
  const [options, setOptions] = useState<OptionsView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  useEffect(() => { api.getOptions().then(setOptions).catch(() => undefined); }, []);

  if (!found) {
    return (
      <>
        <h1>We don’t have that release</h1>
        <p>The link may be old. <a href="/" onClick={(e) => { e.preventDefault(); navigate('/'); }}>Choose an app from the start page</a>.</p>
      </>
    );
  }
  const { scenario, build } = found;
  const screens = liveScreens(scenario);
  const nth = screens.findIndex((s) => s.id === open.screen);
  const at = (s: StepId) => `/compare/${build.id}${s === 'look' ? '' : `?step=${s}`}`;
  const go = (path: string) => (e: React.MouseEvent) => { e.preventDefault(); navigate(path); };
  const order: StepId[] = ['look', 'code', 'test'];
  const done: StepId[] = step === 'changes' ? (runId ? [...order, 'decide'] : order.slice(0, 2)) : order.slice(0, order.indexOf(step));
  const toggle = (id: ProfileId) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));

  const run = async () => {
    setStarting(true);
    setError(null);
    try {
      const { runId } = await api.createRun({ candidateBuild: build.id, flowId: scenario.flowId, profiles: PEOPLE.map((p) => p.id).filter((id) => chosen.includes(id)) });
      navigate(`/runs/${runId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The test could not start.');
      setStarting(false);
    }
  };

  const screenStep = (
    <div className="screen-step">
      <button type="button" className="quiet" disabled={nth === 0} onClick={() => openScreen(screens[nth - 1]!.id)}><Icon name="left" size={16} /> Previous screen</button>
      <span role="status">{step === 'look' ? 'Both start at screen' : 'Screen'} {nth + 1} of {screens.length}: {screens[nth]?.label}</span>
      <button type="button" className="quiet" disabled={nth === screens.length - 1} onClick={() => openScreen(screens[nth + 1]!.id)}>Next screen <Icon name="right" size={16} /></button>
    </div>
  );

  return (
    <div className="compare">
      <nav className="crumbs" aria-label="Breadcrumb"><a href="/" onClick={go('/')}>Start</a> <span aria-hidden="true">/</span> {scenario.name}</nav>
      <header className="compare-head">
        <h1>{scenario.name}: {scenario.task.charAt(0).toLowerCase() + scenario.task.slice(1)}</h1>
        <div className="release-tabs" role="group" aria-label="Which next release">
          {scenario.builds.map((b) => (
            <a key={b.id} href={`/compare/${b.id}`} aria-current={b.id === build.id ? 'true' : undefined} onClick={go(`/compare/${b.id}${step === 'look' ? '' : `?step=${step}`}`)}><strong>{b.label}</strong>{step === 'changes' && <span>{lookSummary(b.id)}</span>}</a>
          ))}
        </div>
      </header>
      <Stepper current={step} done={done} hrefs={{ look: at('look'), code: at('code'), test: at('test'), ...(runId && { decide: `/runs/${runId}` }), ...((runId || step === 'changes') && { changes: `${at('changes')}${runId ? `&run=${runId}` : ''}` }) }} navigate={navigate} />

      {step === 'look' && (
        <section aria-labelledby="look-title">
          <div className="section-bar">
            <div>
              <h2 id="look-title">Click through both versions</h2>
              <p className="section-lede"><strong>{TASKS[scenario.id]}</strong> Do it on both, then switch to the phone, then try with only Tab and Enter.</p>
            </div>
            <SizeToggle size={size} onChange={setSize} />
          </div>
          <div className="viewer-bar">{screenStep}</div>
          <PrototypePair scenario={scenario} build={build} size={size} start={open.screen} jump={open.jump} />
          <p className="note">Clickable HTML/CSS copies of the two versions, with their real buttons. Nothing is bought, booked or sent.</p>
          <p className="actions"><a className="button" href={at('code')} onClick={go(at('code'))}>Next: see the code difference <Icon name="right" /></a></p>
        </section>
      )}

      {step === 'code' && (
        <section aria-labelledby="code-title">
          <h2 id="code-title">What a code review would show you</h2>
          <CodeDiffView scenario={scenario} build={build} />
          <p className="actions">
            <a className="button secondary" href={at('look')} onClick={go(at('look'))}><Icon name="left" /> Back</a>
            <a className="button" href={at('test')} onClick={go(at('test'))}>Next: test it like people <Icon name="right" /></a>
          </p>
        </section>
      )}

      {step === 'test' && (
        <section aria-labelledby="test-title">
          <h2 id="test-title">Who should try it?</h2>
          <p className="section-lede">A real browser does the same task on <strong>Live today</strong> and <strong>{build.label}</strong>, once for each person you choose.</p>
          <fieldset className="people">
            <legend className="visually-hidden">People to test as</legend>
            {PEOPLE.map((p) => (
              <label key={p.id} className={chosen.includes(p.id) ? 'person person-on' : 'person'}>
                <input type="checkbox" checked={chosen.includes(p.id)} onChange={() => toggle(p.id)} />
                <Icon name={p.icon} size={26} />
                <span><strong>{PROFILE_PLAIN[p.id]!.name}</strong><span>{p.who}</span></span>
              </label>
            ))}
          </fieldset>
          {options && (
            <details className="fold"><summary>Exactly how each check runs</summary>
              <ul>{PEOPLE.map((p) => <li key={p.id}>{options.profiles.find((x) => x.id === p.id)?.label}</li>)}</ul>
              <p className="note">These are browser checks. They aren’t studies with people who have a disability, and they aren’t screen-reader tests.</p>
            </details>
          )}
          {error && <p className="error" role="alert">The test didn’t start: {error} Check that the app’s terminal is still running, then try again.</p>}
          <p className="actions">
            <a className="button secondary" href={at('code')} onClick={go(at('code'))}><Icon name="left" /> Back</a>
            <button type="button" onClick={run} disabled={chosen.length === 0 || starting} aria-describedby="run-hint">{starting ? 'Starting…' : 'Run the test'}</button>
            <span id="run-hint" className="note">{chosen.length === 0 ? 'Choose at least one person.' : 'A minute or two with everyone. You can cancel.'}</span>
          </p>
        </section>
      )}

      {step === 'changes' && (
        <section aria-labelledby="changes-title">
          <div className="section-bar">
            <div>
              <h2 id="changes-title">What changed, screen by screen</h2>
              <p className="section-lede">Choose a screen. Each number marks something the browser measured as different.</p>
            </div>
            <SizeToggle size={size} onChange={setSize} />
          </div>
          <FlowStrip scenario={scenario} build={build} size={size} screen={open.screen} onPick={openScreen} />
          <div className="viewer-bar">
          <div className="segmented mode-switch" role="group" aria-label="How to compare">
            {([['marks', 'Show changes'], ['slide', 'Slide to compare'], ['try', 'Try it yourself']] as const).map(([id, name]) => (
              <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)}>{name}</button>
            ))}
          </div>
          {screenStep}
          </div>
          {mode === 'marks' && <ChangeViewer key={`${build.id}-${size}-${open.screen}`} scenario={scenario} build={build} size={size} screen={open.screen} />}
          {mode === 'slide' && <SlideCompare scenario={scenario} build={build} size={size} screen={open.screen} />}
          {mode === 'try' && (
            <>
              <p className="section-lede"><strong>{TASKS[scenario.id]}</strong> Do it on both, then switch to the phone, then try with only Tab and Enter.</p>
              <PrototypePair scenario={scenario} build={build} size={size} start={open.screen} jump={open.jump} />
              <p className="note">Clickable HTML/CSS copies of the two versions, with their real buttons. Nothing is bought, booked or sent.</p>
            </>
          )}
          <p className="actions">
            {runId && <a className="button secondary" href={`/runs/${runId}`} onClick={go(`/runs/${runId}`)}><Icon name="left" /> Back to the result</a>}
            <a className="button" href="/" onClick={go('/')}>Choose another release <Icon name="right" /></a>
          </p>
        </section>
      )}
    </div>
  );
}
