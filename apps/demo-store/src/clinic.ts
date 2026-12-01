import { DOCTOR_ART } from './art';
import type { BuildConfig } from './builds';
import { escapeHtml, finish, page, progress } from './controls';
import { DOCTORS, findDoctor, findSlot, type Session, SLOTS } from './sessions';

const STEPS = ['Doctor', 'Time', 'Details', 'Confirm'];
const steps = (build: BuildConfig, now: number) => (build.look === 'redesign' ? progress('Booking steps', STEPS, now) : '');
const layout = (build: BuildConfig, screen: string, title: string, content: string) =>
  page(build, {
    app: 'clinic', screen, title, site: 'Harbor Clinic', content,
    header: `${build.look === 'refresh' ? '<p class="strip">Flu shots now available. Ask at the front desk.</p>' : ''}<a class="brand" href="/clinic">Harbor Clinic</a><span class="open">Open today</span>`,
  });

const NEXT_FREE: Record<string, string> = { rivera: 'Next free Tuesday, 9:00 AM', okafor: 'Next free Tuesday, 9:00 AM' };

export const clinicHome = (build: BuildConfig) =>
  layout(build, 'start', 'Book a visit', `${steps(build, 0)}<h1>${build.look === 'redesign' ? 'Who would you like to see?' : 'Book a visit'}</h1>
<p class="lede">${build.look === 'redesign' ? 'Pick a doctor to see this week’s open times.' : 'Choose who you would like to see.'}</p>
<div class="grid">
${DOCTORS.map((d) => `<article class="product">${DOCTOR_ART[d.id] ?? ''}<div class="about"><h2>${d.name}</h2><p class="price">${d.specialty}</p>${build.look === 'redesign' ? `<p class="free">${NEXT_FREE[d.id]}</p>` : ''}
<form method="post" action="/clinic/doctor"><input type="hidden" name="doctorId" value="${d.id}"><button type="submit" aria-label="Choose ${d.name}">Choose</button></form></div></article>`).join('\n')}
</div>`);

const slotForm = (build: BuildConfig, s: (typeof SLOTS)[number]) => `<form method="post" action="/clinic/slot"><input type="hidden" name="slotId" value="${s.id}">${build.slotsWithoutKeys
  ? `<div role="button" tabindex="0" class="slot" onclick="this.closest('form').submit()">${s.label}</div>`
  : `<button type="submit" class="slot">${s.label}</button>`}</form>`;

const WEEK = ['Mon 11', 'Tue 12', 'Wed 13', 'Thu 14', 'Fri 15'];

export const clinicTimes = (build: BuildConfig, session: Session) => {
  const doctor = findDoctor(session.clinic.doctorId)!;
  if (build.look !== 'redesign') {
    return layout(build, 'times', 'Pick a time', `<h1>Pick a time</h1>
<p class="lede">${doctor.name}, Tuesday</p>
<div class="slots">
${SLOTS.map((s) => slotForm(build, s)).join('\n')}
</div>`);
  }
  const [morning, afternoon] = [SLOTS.filter((s) => s.label.endsWith('AM')), SLOTS.filter((s) => s.label.endsWith('PM'))];
  return layout(build, 'times', 'Pick a time', `${steps(build, 1)}<div class="columns"><aside class="summary chosen" aria-label="Chosen doctor">${DOCTOR_ART[doctor.id] ?? ''}<h2>${doctor.name}</h2><p class="price">${doctor.specialty}</p></aside>
<div class="work"><h1>Pick a time</h1>
<ol class="week" aria-label="This week">${WEEK.map((d, i) => `<li${i === 1 ? ' aria-current="date"' : ''}><span>${d.split(' ')[0]}</span><b>${d.split(' ')[1]}</b></li>`).join('')}</ol>
<h2 class="part">Morning</h2><div class="slots">
${morning.map((s) => slotForm(build, s)).join('\n')}
</div>
<h2 class="part">Afternoon</h2><div class="slots">
${afternoon.map((s) => slotForm(build, s)).join('\n')}
</div></div></div>`);
};

export const clinicDetails = (build: BuildConfig) =>
  layout(build, 'details', 'Your details', `${steps(build, 2)}<h1>Your details</h1>
<form class="panel" method="post" action="/clinic/details">
<label for="fullName">Full name</label>
<input id="fullName" name="fullName" autocomplete="name" required>
<label for="phone">Phone</label>
<input id="phone" name="phone" autocomplete="tel" required>
<button type="submit">Review booking</button>
</form>`);

// Fits on a laptop and a phone. Zoomed in, it wraps until it and the fixed header leave no room for the button.
const NOTICE = `<aside class="notice" aria-label="Before you confirm"><strong>Before you confirm.</strong> Please arrive ten minutes early and bring a photo ID, your insurance card and a list of any medicines you take. If you need to change or cancel, tell us at least one day ahead so that someone else can have the time. Visits that are missed without notice may carry a small fee. If you feel unwell on the day, or have a fever or a cough, call us before you travel and we will find another way to see you.</aside>`;

export const clinicReview = (build: BuildConfig, session: Session) => {
  const { doctorId, slotId, details } = session.clinic;
  const badge = build.look === 'redesign' ? '<p class="date" aria-hidden="true"><span>Tue</span><b>12</b></p>' : '';
  return layout(build, 'review', 'Review your booking', `${steps(build, 3)}<h1>Review your booking</h1>
<section class="summary ticket">
${badge}<div><ul class="lines"><li>${DOCTOR_ART[doctorId ?? ''] ?? ''}<span>${findDoctor(doctorId)!.name}</span></li><li><span>Tuesday, ${findSlot(slotId)!.label}</span></li></ul>
<p class="ship">For: ${escapeHtml(details!.fullName)}, ${escapeHtml(details!.phone)}</p></div>
</section>
${finish(build, { action: '/clinic/book', label: 'Confirm booking', disabled: build.disableFinal })}${build.fixedNotice ? NOTICE : ''}`);
};

export const clinicDone = (build: BuildConfig) =>
  layout(build, 'done', 'Booking confirmed', `<section class="thanks" aria-label="Receipt"><span class="tick" aria-hidden="true"></span><h1>Booking confirmed</h1>
<p>This is a simulated booking; nobody was contacted.</p>
<p><a href="/clinic">Book another visit</a></p></section>`);
