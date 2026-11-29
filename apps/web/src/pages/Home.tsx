import { SCENARIOS } from '@releaselens/contracts';
import { Device, Marks, type ScreenMark } from '../components/Device';
import { Icon } from '../components/Icon';
import { VersionLabel } from '../components/VersionLabel';
import { callsChanged, codeDiff, lastControl, linesChanged, liveShot, nextScreens, nextShot, SIZES } from '../prototypes';

const SHOP = SCENARIOS[0]!;

function Phone({ src, alt, marks, tone }: { src: string; alt: string; marks: ScreenMark[]; tone?: 'bad' | 'ok' }) {
  const { width, height } = SIZES.phone;
  return (
    <Device kind="phone" tone={tone}>
      <div className="replay-full"><img src={src} width={width} height={height} alt={alt} /><Marks marks={marks} width={width} height={height} /></div>
    </Device>
  );
}

/** The whole idea in one example: two redesigns a code review can hardly tell apart. */
function TwoRedesigns() {
  const today = lastControl(SHOP, 'phone');
  const markFor = (id: 'cand-08' | 'cand-10'): ScreenMark[] => {
    const box = lastControl(id, 'phone');
    return box ? [{ tone: 'tap', box, label: 'Tap to order' }] : today ? [{ tone: 'ghost', box: today, label: 'The button is here today. Now it’s gone.' }] : [];
  };
  const shown = [{ id: 'cand-08', label: 'Next release A' }, { id: 'cand-10', label: 'Next release C' }] as const;
  return (
    <section className="proof" aria-labelledby="proof-title">
      <h2 id="proof-title">Two redesigns of the same shop, on a phone-sized screen</h2>
      <div className="proof-screens">
        <figure>
          <VersionLabel side="old" />
          <Phone src={liveShot(SHOP, 'phone', 'review')} alt="Live today, reviewing an order: there is a Place order button" marks={today ? [{ tone: 'tap', box: today, label: 'Tap to order' }] : []} />
          <figcaption><b>Today</b><span>You can place the order.</span></figcaption>
        </figure>
        {shown.map((r) => {
          const d = codeDiff(r.id)!;
          const broken = !nextScreens(r.id).every((s) => s.reached.phone); // what the captured walk-through found
          return (
            <figure key={r.id}>
              <VersionLabel side="new" name={r.label} />
              <Phone src={nextShot(r.id, 'phone', 'review')} tone={broken ? 'bad' : 'ok'} marks={markFor(r.id)} alt={`${r.label}, reviewing an order: ${broken ? 'there is no Place order button' : 'there is a Place order button'}`} />
              <figcaption>
                <b>Code difference</b><span>CSS {linesChanged(d.css)}, HTML {linesChanged(d.html)}, API {callsChanged(d.api)}</span>
                <b>For a person</b><span className={broken ? 'bad' : 'good'}><Icon name={broken ? 'cross' : 'check'} size={17} /> {broken ? 'Can’t place the order' : 'Can still place the order'}</span>
              </figcaption>
            </figure>
          );
        })}
      </div>
    </section>
  );
}

export function Home({ navigate }: { navigate: (path: string) => void }) {
  const go = (path: string) => (e: React.MouseEvent) => { e.preventDefault(); navigate(path); };
  return (
    <div className="home">
      <header className="hero">
        <h1>Your code review can’t see who gets stuck</h1>
        <p className="lede">
          AI can already tell you what changed in the HTML, CSS and API. ReleaseLens answers the next question: <strong>can everyone still finish what they came to do?</strong>{' '}
          It uses the old and new version the way different people would, and shows you where they part ways.
        </p>
        <p className="actions">
          <a className="button" href="/compare/cand-08" onClick={go('/compare/cand-08')}>Walk through the shop example <Icon name="right" /></a>
          <a className="button secondary" href="/evals" onClick={go('/evals')}>See how well it works</a>
        </p>
      </header>

      <TwoRedesigns />

      <section aria-labelledby="pick-title">
        <h2 id="pick-title">Pick an app to walk through</h2>
        <p className="section-lede">Each has the version people use today and four possible next releases. Some are broken. Apart from the example above, we won’t say which.</p>
        <ul className="apps">
          {SCENARIOS.map((s) => (
            <li key={s.id}>
              <div className="app-shots">
                <figure><img src={liveShot(s, 'laptop', 'start')} width={1000} height={640} alt="" /><figcaption><VersionLabel side="old" /></figcaption></figure>
                <Icon name="right" size={22} />
                <figure><img src={nextShot(s.builds[0]!.id, 'laptop', 'start')} width={1000} height={640} alt="" /><figcaption><VersionLabel side="new" name={s.builds[0]!.label} /></figcaption></figure>
              </div>
              <div className="app-info">
                <h3>{s.name}: {s.task.charAt(0).toLowerCase() + s.task.slice(1)}</h3>
                <p className="release-links">
                  {s.builds.map((b) => <a key={b.id} href={`/compare/${b.id}`} onClick={go(`/compare/${b.id}`)} aria-label={`${s.name}: ${b.label}`}>{b.label}</a>)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>
      <p className="note">Testing your own app instead? <a href="/advanced" onClick={go('/advanced')}>Enter two web addresses</a>. New to a word here? <a href="/help" onClick={go('/help')}>See what it means</a>.</p>
    </div>
  );
}
