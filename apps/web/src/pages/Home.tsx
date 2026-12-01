import { SCENARIOS } from '@releaselens/contracts';
import { SlideCompare } from '../components/ChangeViewer';
import type { ScreenMark } from '../components/Device';
import { Prototype } from '../components/Prototype';
import { Icon } from '../components/Icon';
import { callsChanged, codeDiff, lastControl, linesChanged, lookSummary, nextScreens } from '../prototypes';

const SHOP = SCENARIOS[0]!;

/** The whole idea in one example: two redesigns a code review can hardly tell apart. */
function TwoRedesigns() {
  const today = lastControl(SHOP, 'phone');
  const markFor = (id: 'cand-08' | 'cand-10'): ScreenMark[] => {
    const box = lastControl(id, 'phone');
    return box ? [{ tone: 'tap', box, label: 'Tap it' }] : today ? [{ tone: 'ghost', box: today, label: 'The button is here today. Now it’s gone.' }] : [];
  };
  const shown = [{ id: 'cand-08', label: 'Next release A' }, { id: 'cand-10', label: 'Next release C' }] as const;
  return (
    <section className="proof" aria-labelledby="proof-title">
      <h2 id="proof-title">Two redesigns of the same shop. Try to place the order on each phone.</h2>
      <div className="proof-screens">
        <figure>
          <Prototype scenario={SHOP} version={SHOP} size="phone" start="review" marks={today ? [{ tone: 'tap', box: today, label: 'Tap it' }] : []} />
          <figcaption><b>Today</b><span>You can place the order.</span></figcaption>
        </figure>
        {shown.map((r) => {
          const d = codeDiff(r.id)!;
          const broken = !nextScreens(r.id).every((s) => s.reached.phone); // what the captured walk-through found
          return (
            <figure key={r.id}>
              <Prototype scenario={SHOP} version={r.id} size="phone" start="review" tone={broken ? 'bad' : 'ok'} marks={markFor(r.id)} />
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
       <div className="hero-words">
        <h1>Your code review can’t see who gets stuck</h1>
        <p className="lede">
          AI can already tell you what changed in the HTML, CSS and API. ReleaseLens answers the next question: <strong>can everyone still finish what they came to do?</strong>{' '}
          It uses the old and new version the way different people would, and shows you where they part ways.
        </p>
        <p className="actions">
          <a className="button" href="/compare/cand-08" onClick={go('/compare/cand-08')}>Walk through the shop example <Icon name="right" /></a>
          <a className="button secondary" href="/evals" onClick={go('/evals')}>See how well it works</a>
        </p>
       </div>
       <SlideCompare scenario={SHOP} build={SHOP.builds[0]!} size="laptop" screen="start" from={46} />
      </header>

      <TwoRedesigns />

      <section aria-labelledby="pick-title">
        <h2 id="pick-title">Three apps, old and new. Click around, then pick a release to test.</h2>
        <p className="section-lede">Each has the version people use today and four possible next releases. Some stop people from finishing. Open one to see every change marked, then test it.</p>
        <ul className="apps">
          {SCENARIOS.map((s) => (
            <li key={s.id}>
              <div className="app-info">
                <h3>{s.name}: {s.task.charAt(0).toLowerCase() + s.task.slice(1)}</h3>
                <p className="release-links">
                  {s.builds.map((b) => <a key={b.id} href={`/compare/${b.id}`} onClick={go(`/compare/${b.id}`)} aria-label={`${s.name}: ${b.label}`}><strong>{b.label}</strong><span>{lookSummary(b.id)}</span></a>)}
                </p>
              </div>
              <div className="live-pair">
                <Prototype scenario={s} version={s} size="laptop" />
                <Prototype scenario={s} version={s.builds[0]!.id} size="laptop" />
              </div>
            </li>
          ))}
        </ul>
      </section>
      <p className="note">Testing your own app instead? <a href="/advanced" onClick={go('/advanced')}>Enter two web addresses</a>. New to a word here? <a href="/help" onClick={go('/help')}>See what it means</a>.</p>
    </div>
  );
}
