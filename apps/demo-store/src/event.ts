import type { BuildConfig } from './builds';
import { escapeHtml, finalControl, page } from './controls';
import type { Session } from './sessions';

const layout = (build: BuildConfig, title: string, content: string) =>
  page(build, { title, site: 'Riverside Talks', header: '<a class="brand" href="/event">Riverside Talks</a><span>12 March</span>', content });

export const eventHome = (build: BuildConfig) =>
  layout(build, 'Riverside Talks', `<h1>An evening of short talks</h1>
<section class="summary">
<p>Six speakers, ten minutes each, by the river. Doors open at 6:30 PM.</p>
<p><a class="link-button" href="/event/register">Get a seat</a></p>
</section>`);

export const eventRegister = (build: BuildConfig) =>
  layout(build, 'Your details', `<h1>Your details</h1>
<form method="post" action="/event/details">
<label for="fullName">Full name</label>
<input id="fullName" name="fullName" autocomplete="name" required>
<label for="email">Email</label>
<input id="email" name="email" type="email" autocomplete="email" required>
<button type="submit">Continue</button>
</form>`);

export const eventReview = (build: BuildConfig, session: Session) => {
  const details = session.event.details!;
  return layout(build, 'Check your seat', `<h1>Check your seat</h1>
<section class="summary">
<ul><li>Riverside Talks, 12 March</li><li>One seat, free</li></ul>
<p>For: ${escapeHtml(details.fullName)}, ${escapeHtml(details.email)}</p>
</section>
<form method="post" action="/event/reserve">${finalControl(build, 'Reserve my seat', build.disableFinal)}</form>`);
};

export const eventDone = (build: BuildConfig) =>
  layout(build, 'Seat reserved', `<h1>Seat reserved</h1>
<p>This is a simulated reservation; no email was sent.</p>
<p><a href="/event">Back to the event</a></p>`);
