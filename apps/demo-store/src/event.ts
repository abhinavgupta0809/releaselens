import { RIVER_ART, SKETCH_ART } from './art';
import type { BuildConfig } from './builds';
import { escapeHtml, finalControl, page, progress } from './controls';
import type { Session } from './sessions';

const STEPS = ['Details', 'Check', 'Done'];
const steps = (build: BuildConfig, now: number) => (build.look === 'redesign' ? progress('Sign-up steps', STEPS, now) : '');
const layout = (build: BuildConfig, screen: string, title: string, content: string) =>
  page(build, {
    app: 'event', screen, title, site: 'Riverside Talks', content,
    header: `${build.look === 'refresh' ? '<p class="strip">Only a few seats left for 12 March</p>' : ''}<a class="brand" href="/event">Riverside Talks</a><span class="when">12 March</span>`,
  });

const SPEAKERS = ['Night trains', 'Urban bees', 'Bridges', 'Slow radio', 'Tide mills', 'Letterpress'];

export const eventHome = (build: BuildConfig) =>
  layout(build, 'start', 'Riverside Talks', build.look === 'redesign'
    ? `<section class="poster" aria-label="Poster">${RIVER_ART}<div class="over"><h1>An evening of short talks</h1>
<p class="lede">Six speakers, ten minutes each, by the river.</p>
<p><a class="link-button" href="/event/register">Get a seat</a></p></div></section>
<ul class="speakers" aria-label="Talks">${SPEAKERS.map((s, i) => `<li><b>6:${String(30 + i * 5).padStart(2, '0')}</b> ${s}</li>`).join('')}</ul>`
    : `<h1>An evening of short talks</h1>
<section class="summary">${SKETCH_ART}
<p>Six speakers, ten minutes each, by the river. Doors open at 6:30 PM.</p>
<p><a class="link-button" href="/event/register">Get a seat</a></p>
</section>`);

const stub = (build: BuildConfig, who: string) => (build.look === 'redesign'
  ? `<aside class="stub" aria-label="Your ticket">${RIVER_ART}<div><h2>Riverside Talks</h2><p>12 March, doors 6:30 PM</p><p class="who">${who}</p></div></aside>` : '');

export const eventRegister = (build: BuildConfig) =>
  layout(build, 'details', 'Your details', `${steps(build, 0)}<div class="columns"><div class="work"><h1>Your details</h1>
<form class="panel" method="post" action="/event/details">
<label for="fullName">Full name</label>
<input id="fullName" name="fullName" autocomplete="name" required>
<label for="email">Email</label>
<input id="email" name="email" type="email" autocomplete="email" required>
<button type="submit">Continue</button>
</form></div>${stub(build, 'One seat, free')}</div>`);

export const eventReview = (build: BuildConfig, session: Session) => {
  const details = session.event.details!;
  return layout(build, 'review', 'Check your seat', `${steps(build, 1)}<h1>Check your seat</h1>
<section class="summary ticket">
${build.look === 'redesign' ? RIVER_ART : ''}<div><ul class="lines"><li><span>Riverside Talks, 12 March</span></li><li><span>One seat, free</span></li></ul>
<p class="ship">For: ${escapeHtml(details.fullName)}, ${escapeHtml(details.email)}</p></div>
</section>
<div class="finish"><form method="post" action="/event/reserve">${finalControl(build, 'Reserve my seat', build.disableFinal)}</form></div>`);
};

export const eventDone = (build: BuildConfig) =>
  layout(build, 'done', 'Seat reserved', `${steps(build, 2)}<section class="thanks" aria-label="Receipt"><span class="tick" aria-hidden="true"></span><h1>Seat reserved</h1>
<p>This is a simulated reservation; no email was sent.</p>
<p><a href="/event">Back to the event</a></p></section>`);
