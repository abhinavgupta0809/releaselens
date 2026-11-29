import { type OptionsView, type ProfileId } from '@releaselens/contracts';
import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { CodeDiffView } from '../components/CodeDiff';
import { FlowStrip } from '../components/FlowStrip';
import { Icon, type IconName } from '../components/Icon';
import { PrototypePair, SizeToggle } from '../components/Prototype';
import { Stepper, type StepId } from '../components/Stepper';
import { PROFILE_PLAIN } from '../labels';
import { findRelease, type Size } from '../prototypes';

const PEOPLE: { id: ProfileId; icon: IconName; who: string }[] = [
  { id: 'standard', icon: 'mouse', who: 'Someone clicking with a mouse on a laptop' },
  { id: 'small_screen', icon: 'phone', who: 'Someone on a phone-sized screen' },
  { id: 'keyboard', icon: 'keyboard', who: 'Someone who can’t use a mouse, so presses Tab and Enter' },
  { id: 'pointer_cancel', icon: 'slip', who: 'Someone whose hand shakes: they press by mistake, slide off and let go' },
];

const TASKS: Record<string, string> = {
  shop: 'Add the Canvas Bag, check out, and place the order.',
  clinic: 'Choose Dr. Rivera, pick 10:30 AM, and confirm the booking.',
  event: 'Get a seat, enter any name and email, and reserve it.',
};

export function Compare({ buildId, step, navigate }: { buildId: string; step: StepId; navigate: (path: string) => void }) {
  const found = findRelease(buildId);
  const [size, setSize] = useState<Size>('laptop');
  const [open, setOpen] = useState({ screen: 'start', jump: 0 });
  const pair = useRef<HTMLDivElement | null>(null);
  const openScreen = (screen: string) => {
    setOpen((o) => ({ screen, jump: o.jump + 1 }));
    pair.current?.scrollIntoView({ block: 'start' });
  };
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
  const at = (s: StepId) => `/compare/${build.id}${s === 'look' ? '' : `?step=${s}`}`;
  const go = (path: string) => (e: React.MouseEvent) => { e.preventDefault(); navigate(path); };
  const order: StepId[] = ['look', 'code', 'test'];
  const done = order.slice(0, order.indexOf(step));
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

  return (
    <div className="compare">
      <nav className="crumbs" aria-label="Breadcrumb"><a href="/" onClick={go('/')}>Start</a> <span aria-hidden="true">/</span> {scenario.name}</nav>
      <header className="compare-head">
        <h1>{scenario.name}: {scenario.task.charAt(0).toLowerCase() + scenario.task.slice(1)}</h1>
        <div className="release-tabs" role="group" aria-label="Which next release">
          {scenario.builds.map((b) => (
            <a key={b.id} href={`/compare/${b.id}`} aria-current={b.id === build.id ? 'true' : undefined} onClick={go(`/compare/${b.id}${step === 'look' ? '' : `?step=${step}`}`)}>{b.label}</a>
          ))}
        </div>
      </header>
      <Stepper current={step} done={done} hrefs={{ look: at('look'), code: at('code'), test: at('test') }} navigate={navigate} />

      {step === 'look' && (
        <section aria-labelledby="look-title">
          <div className="section-bar">
            <div>
              <h2 id="look-title">Click through both versions</h2>
              <p className="section-lede"><strong>{TASKS[scenario.id]}</strong> Do it on both, then switch to the phone, then try with only Tab and Enter.</p>
            </div>
            <SizeToggle size={size} onChange={setSize} />
          </div>
          <div ref={pair}><PrototypePair scenario={scenario} build={build} size={size} start={open.screen} jump={open.jump} /></div>
          <p className="note">Clickable HTML/CSS copies of the two versions, with their real buttons. Nothing is bought, booked or sent.</p>
          <h2 className="spaced">Old flow and new flow, screen by screen</h2>
          <p className="section-lede">Select any screen to open it on both versions above.</p>
          <FlowStrip scenario={scenario} build={build} size={size} onPick={openScreen} />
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
            <span id="run-hint" className="note">{chosen.length === 0 ? 'Choose at least one person.' : 'Usually under a minute. You can cancel.'}</span>
          </p>
        </section>
      )}
    </div>
  );
}
