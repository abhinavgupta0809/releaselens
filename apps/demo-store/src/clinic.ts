import type { BuildConfig } from './builds';
import { escapeHtml, finalControl, page } from './controls';
import { DOCTORS, findDoctor, findSlot, type Session, SLOTS } from './sessions';

const layout = (build: BuildConfig, title: string, content: string) =>
  page(build, { title, site: 'Harbor Clinic', header: '<a class="brand" href="/clinic">Harbor Clinic</a><span>Open today</span>', content });

export const clinicHome = (build: BuildConfig) =>
  layout(build, 'Book a visit', `<h1>Book a visit</h1>
<p class="lede">Choose who you would like to see.</p>
<div class="grid">
${DOCTORS.map((d) => `<article class="product"><h2>${d.name}</h2><p class="price">${d.specialty}</p>
<form method="post" action="/clinic/doctor"><input type="hidden" name="doctorId" value="${d.id}"><button type="submit" aria-label="Choose ${d.name}">Choose</button></form></article>`).join('\n')}
</div>`);

export const clinicTimes = (build: BuildConfig, session: Session) =>
  layout(build, 'Pick a time', `<h1>Pick a time</h1>
<p class="lede">${findDoctor(session.clinic.doctorId)!.name}, Tuesday</p>
<div class="slots">
${SLOTS.map((s) => `<form method="post" action="/clinic/slot"><input type="hidden" name="slotId" value="${s.id}">${build.slotsWithoutKeys
    ? `<div role="button" tabindex="0" class="slot" onclick="this.closest('form').submit()">${s.label}</div>`
    : `<button type="submit" class="slot">${s.label}</button>`}</form>`).join('\n')}
</div>`);

export const clinicDetails = (build: BuildConfig) =>
  layout(build, 'Your details', `<h1>Your details</h1>
<form method="post" action="/clinic/details">
<label for="fullName">Full name</label>
<input id="fullName" name="fullName" autocomplete="name" required>
<label for="phone">Phone</label>
<input id="phone" name="phone" autocomplete="tel" required>
<button type="submit">Review booking</button>
</form>`);

export const clinicReview = (build: BuildConfig, session: Session) => {
  const { doctorId, slotId, details } = session.clinic;
  return layout(build, 'Review your booking', `<h1>Review your booking</h1>
<section class="summary">
<ul><li>${findDoctor(doctorId)!.name}</li><li>Tuesday, ${findSlot(slotId)!.label}</li></ul>
<p>For: ${escapeHtml(details!.fullName)}, ${escapeHtml(details!.phone)}</p>
</section>
<form method="post" action="/clinic/book">${finalControl(build, 'Confirm booking', build.disableFinal)}</form>`);
};

export const clinicDone = (build: BuildConfig) =>
  layout(build, 'Booking confirmed', `<h1>Booking confirmed</h1>
<p>This is a simulated booking; nobody was contacted.</p>
<p><a href="/clinic">Book another visit</a></p>`);
