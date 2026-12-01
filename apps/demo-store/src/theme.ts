import type { ScenarioId } from '@releaselens/contracts';
import type { Look } from './builds';

// What every version shares. `.place-order` is the last control of each journey, styled exactly like a button
// whatever element renders it. Nothing is loaded from another origin.
const BASE = `
* { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; font: 16px/1.5 var(--font); color: var(--ink); background: var(--page); }
.art { display: block; }
.site-header { display: flex; flex-wrap: wrap; gap: 8px 16px; justify-content: space-between; align-items: center; }
.strip { flex: 1 0 100%; margin: 0; text-align: center; font-weight: 600; font-size: 0.9rem; }
.brand { color: inherit; text-decoration: none; }
main { margin: 0 auto; }
h1 { line-height: 1.15; margin: 0 0 16px; text-wrap: balance; }
h2 { margin: 0; line-height: 1.25; }
.lede { margin: -8px 0 24px; color: var(--soft); }
.grid { display: grid; gap: 20px; }
.blurb, .price { margin: 2px 0 0; }
.lines { list-style: none; margin: 0; padding: 0; }
.lines li { display: flex; align-items: center; gap: 14px; }
.lines .art { width: 56px; height: 56px; flex: none; border-radius: 8px; background: var(--tint); padding: 6px; }
.summary p { margin: 12px 0 0; }
form { margin: 0; }
label { display: block; margin: 16px 0 6px; font-weight: 600; }
label:first-of-type { margin-top: 0; }
input { width: 100%; padding: 12px; font: inherit; color: inherit; background: #fff; border: 1px solid var(--line-strong); border-radius: var(--field); }
button, .place-order, .slot, .link-button { display: inline-block; padding: 12px 22px; font: inherit; font-weight: 600; line-height: 1.25; text-align: center; text-decoration: none; border-radius: var(--round); border: 1px solid var(--action); background: var(--action); color: var(--on-action); cursor: pointer; }
.panel button { margin-top: 22px; }
.finish { margin-top: 22px; }
button:disabled { background: #a3a8ad; border-color: #a3a8ad; color: #fff; cursor: not-allowed; }
:focus-visible { outline: 3px solid #f59e0b; outline-offset: 2px; }
.tick { display: grid; place-items: center; width: 56px; height: 56px; border-radius: 50%; background: var(--action); margin-bottom: 16px; }
.tick::before { content: ''; width: 22px; height: 12px; border: solid var(--on-action); border-width: 0 0 4px 4px; transform: translateY(-3px) rotate(-45deg); }
.slots { display: flex; flex-wrap: wrap; gap: 12px; }
.thanks a { color: var(--link, var(--action)); }`;

// Progress steps and side panels, used only by the redesigns.
const PROGRESS = `
.progress { display: flex; gap: 8px; list-style: none; margin: 0 0 28px; padding: 0; font-size: 0.9rem; font-weight: 600; color: var(--soft); }
.progress li { display: flex; align-items: center; gap: 8px; flex: 1; padding-top: 10px; border-top: 4px solid var(--line); }
.progress li span { font-variant-numeric: tabular-nums; }
.progress .past, .progress [aria-current] { border-color: var(--action); color: var(--ink); }
@media (max-width: 640px) { .progress { margin-bottom: 18px; font-size: 0.82rem; } }`;

const SHOP_CLASSIC = `
:root { --font: "Helvetica Neue", Arial, sans-serif; --ink: #23272b; --soft: #62686e; --page: #f6f5f2; --line: #e2dfd8; --line-strong: #a3a39c; --tint: #efece4; --action: #274690; --on-action: #fff; --round: 6px; --field: 6px; }
.site-header { padding: 16px 32px; background: #fff; border-bottom: 1px solid var(--line); }
.brand { font-weight: 700; font-size: 1.15rem; }
nav a { color: var(--action); } .count { color: var(--soft); }
main { max-width: 1080px; padding: 32px 24px 56px; }
h1 { font-size: 1.75rem; }
.grid { grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); }
.product, .summary, .panel { background: #fff; border: 1px solid var(--line); border-radius: 8px; }
.product { overflow: hidden; } .product .art { width: 100%; height: 170px; padding: 14px; background: var(--tint); }
.about { padding: 16px; } .about h2 { font-size: 1.05rem; } .blurb { color: var(--soft); font-size: 0.92rem; } .price { font-weight: 600; } .about button { margin-top: 12px; }
.soon .art { opacity: 0.55; }
.summary, .panel { padding: 20px 24px; max-width: 640px; } .finish { max-width: 640px; }
.total { padding-top: 12px; border-top: 1px solid var(--line); }
.on-cart main form { margin-top: 20px; }
@media (max-width: 640px) { .site-header { padding: 14px 18px; } main { padding: 22px 18px 40px; } .grid { grid-template-columns: 1fr 1fr; gap: 12px; } .product .art { height: 110px; } .about { padding: 12px; } .about button { padding: 10px 12px; } }`;

const SHOP_REFRESH = `
:root { --action: #b3391f; --round: 999px; --tint: #fbe9e2; --page: #fffaf6; }
.strip { padding: 8px; margin: -16px -32px 12px; flex-basis: calc(100% + 64px); background: #b3391f; color: #fff; }
.brand { font-size: 1.35rem; letter-spacing: -0.02em; }
.product, .summary, .panel { border-radius: 16px; }
@media (max-width: 640px) { .strip { margin: -14px -18px 8px; flex-basis: calc(100% + 36px); } }`;

const SHOP_REDESIGN = `
:root { --font: "Avenir Next", "Segoe UI", system-ui, sans-serif; --ink: #14241d; --soft: #4b6156; --page: #ffffff; --line: #d5e2da; --line-strong: #7f9488; --tint: #e3efe7; --action: #0f5138; --on-action: #fff; --round: 999px; --field: 12px; }
h1, .brand { font-family: "Iowan Old Style", Palatino, Georgia, serif; }
.site-header { padding: 18px 40px; background: #0f5138; color: #fff; }
.brand { font-size: 1.5rem; } nav { display: flex; gap: 10px; align-items: center; padding: 8px 18px; border-radius: 999px; background: #ffd27a; color: #14241d; font-weight: 700; } nav a { color: inherit; }
main { max-width: 1120px; padding: 32px 32px 64px; }
h1 { font-size: 2.2rem; letter-spacing: -0.01em; margin-bottom: 18px; }
.hero { display: grid; grid-template-columns: 1fr 1.1fr; gap: 24px; align-items: end; margin: -32px 0 28px; padding: 28px 0 0; background: #cfe6d6; box-shadow: 0 0 0 100vmax #cfe6d6; clip-path: inset(0 -100vmax); } .hero > div { padding-bottom: 32px; } .hero h1 { font-size: 2.8rem; } .hero .lede { margin: 0; font-size: 1.1rem; } .hero-art { width: 100%; height: 190px; }
.grid { grid-template-columns: 1.4fr 1.4fr 1fr; grid-template-rows: auto auto; gap: 24px; }
.product .art { width: 100%; height: 190px; padding: 16px; border-radius: 22px; background: var(--tint); } .product:first-child { grid-row: span 2; } .product:nth-child(2) { grid-row: span 2; } .soon .art { height: 84px; }
.about { padding: 14px 4px; } .about h2 { font-size: 1.25rem; } .soon h2 { font-size: 1rem; } .blurb { color: var(--soft); } .price { font-size: 1.15rem; font-weight: 700; } .about button { margin-top: 12px; width: 100%; padding: 14px; }
.summary { background: var(--tint); border-radius: 22px; padding: 26px 28px; } .total { display: flex; justify-content: space-between; padding-top: 14px; border-top: 1px solid #a9c4b4; font-size: 1.1rem; } .lines .art { background: #fff; width: 72px; height: 72px; border-radius: 16px; }
.lines li + li { margin-top: 12px; }
.columns { display: grid; grid-template-columns: 1.3fr 1fr; gap: 48px; align-items: start; } .order h2 { font-size: 1.1rem; margin-bottom: 14px; } .perk { color: var(--soft); font-size: 0.92rem; }
.panel button { width: 100%; padding: 15px; }
.on-cart main { position: relative; max-width: none; min-height: calc(100vh - 80px); padding: 0; overflow: hidden; } .behind { position: absolute; inset: 0; background: #a9c4b4; } .behind .art { width: 60%; height: auto; margin: 80px 0 0 40px; opacity: 0.45; }
.drawer { position: relative; margin-left: auto; width: min(460px, 100%); min-height: calc(100vh - 80px); padding: 32px; background: #fff; } .drawer form { margin-top: 20px; } .drawer button { width: 100%; padding: 15px; }
.finish { display: flex; gap: 24px; justify-content: space-between; align-items: center; margin-top: 24px; padding: 18px 28px; border-radius: 22px; border: 2px solid var(--action); } .due { margin: 0; } .due strong { font-size: 1.3rem; margin-left: 6px; } .finish .place-order { padding: 15px 40px; }
.thanks { max-width: 560px; margin: 40px auto; padding: 40px; border-radius: 28px; background: #cfe6d6; }
@media (max-width: 640px) {
  .site-header { padding: 14px 18px; } .brand { font-size: 1.25rem; } nav { padding: 6px 12px; font-size: 0.88rem; } main { padding: 20px 18px 40px; } h1 { font-size: 1.7rem; }
  .hero { grid-template-columns: 1fr; margin: -20px 0 20px; padding: 22px 0 0; gap: 0; } .hero > div { padding-bottom: 12px; } .hero h1 { font-size: 2rem; } .hero-art { height: 110px; }
  .grid { grid-template-columns: 1fr 1fr; gap: 16px; } .product .art { height: 120px; padding: 10px; } .soon .art { height: 80px; } .about button { padding: 12px 6px; }
  .columns { grid-template-columns: 1fr; gap: 24px; } .drawer { padding: 22px 18px; } .summary { padding: 18px; }
  .finish { margin-top: 18px; padding: 14px 16px; gap: 12px; } .finish .place-order { padding: 13px 20px; }
}${PROGRESS}`;

const CLINIC_CLASSIC = `
:root { --font: Verdana, "Segoe UI", sans-serif; --ink: #20303c; --soft: #576775; --page: #eef3f6; --line: #d2dde4; --line-strong: #93a5b1; --tint: #e4eef4; --action: #1f6aa5; --on-action: #fff; --round: 4px; --field: 4px; }
body { font-size: 15px; }
.site-header { padding: 16px 32px; background: #fff; border-bottom: 3px solid #1f6aa5; } .brand { font-weight: 700; font-size: 1.1rem; color: #1f6aa5; } .open { color: var(--soft); }
main { max-width: 860px; padding: 32px 24px 56px; } h1 { font-size: 1.55rem; }
.grid { grid-template-columns: 1fr; gap: 14px; max-width: 640px; }
.product { display: flex; gap: 18px; align-items: center; padding: 14px 18px; background: #fff; border: 1px solid var(--line); border-radius: 6px; } .face { width: 72px; height: 72px; border-radius: 6px; } .about { flex: 1; display: grid; grid-template-columns: 1fr auto; gap: 0 12px; align-items: center; } .about h2 { font-size: 1.02rem; } .price { grid-row: 2; color: var(--soft); } .about form { grid-column: 2; grid-row: 1 / span 2; }
.summary, .panel { max-width: 640px; padding: 20px 24px; background: #fff; border: 1px solid var(--line); border-radius: 6px; } .lines li + li { margin-top: 10px; } .lines .art { padding: 0; }
@media (max-width: 640px) { .site-header { padding: 14px 18px; } main { padding: 22px 18px 40px; } .product { padding: 12px; gap: 12px; } .face { width: 56px; height: 56px; } }`;

const CLINIC_REFRESH = `
:root { --action: #0f766e; --round: 999px; --page: #f0f8f6; --tint: #d8efe9; --line: #c6e0d9; }
.site-header { border-bottom-color: #0f766e; } .brand { color: #0f766e; }
.strip { padding: 8px; margin: -16px -32px 12px; flex-basis: calc(100% + 64px); background: #0f766e; color: #fff; }
.product, .summary, .panel { border-radius: 18px; } .face { border-radius: 50%; }
@media (max-width: 640px) { .strip { margin: -14px -18px 8px; flex-basis: calc(100% + 36px); } }`;

const CLINIC_REDESIGN = `
:root { --font: "Avenir Next", "Segoe UI", system-ui, sans-serif; --ink: #241a35; --soft: #63567a; --page: #f7f4fb; --line: #ddd3ea; --line-strong: #8f80a8; --tint: #e9e0f5; --action: #54298c; --on-action: #fff; --round: 14px; --field: 12px; }
.site-header { padding: 18px 40px; background: #2f1754; color: #fff; } .brand { font-weight: 800; font-size: 1.3rem; letter-spacing: -0.02em; } .open { padding: 5px 14px; border-radius: 999px; background: #c8f0c9; color: #14361a; font-weight: 700; font-size: 0.88rem; }
main { max-width: 1040px; padding: 32px 32px 64px; } h1 { font-size: 2.1rem; letter-spacing: -0.02em; } h1 + .lede { font-size: 1.05rem; }
.grid { grid-template-columns: 1fr 1fr; gap: 28px; }
.product { overflow: hidden; border-radius: 24px; background: #fff; box-shadow: 0 10px 30px rgb(47 23 84 / 0.1); } .grid .face { width: 100%; height: 190px; background: var(--tint); } .about { padding: 22px 24px 24px; } .about h2 { font-size: 1.35rem; } .price { color: var(--soft); } .free { margin: 10px 0 0; font-weight: 600; color: #1d6b34; } .about button { width: 100%; margin-top: 16px; padding: 14px; }
.columns { display: grid; grid-template-columns: 260px 1fr; gap: 40px; align-items: start; } .chosen { text-align: center; } .chosen .face { width: 120px; height: 120px; margin: 0 auto 14px; border-radius: 50%; }
.summary, .panel { border-radius: 24px; padding: 28px; background: #fff; box-shadow: 0 10px 30px rgb(47 23 84 / 0.1); } .panel { max-width: 560px; } .panel button { width: 100%; padding: 15px; }
.week { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; list-style: none; padding: 0; margin: 12px 0 24px; } .week li { padding: 10px 4px; border-radius: 14px; background: #fff; text-align: center; color: var(--soft); } .week span, .week b { display: block; } .week b { font-size: 1.35rem; color: var(--ink); } .week [aria-current] { background: var(--action); color: #fff; } .week [aria-current] b { color: #fff; }
.part { font-size: 1.02rem; margin: 18px 0 10px; } .slot { background: #fff; color: var(--action); border: 2px solid var(--action); padding: 14px 30px; font-size: 1.1rem; }
.ticket { display: flex; gap: 28px; align-items: center; max-width: 640px; } .date { flex: none; width: 104px; margin: 0 !important; padding: 16px 0; border-radius: 20px; background: var(--action); color: #fff; text-align: center; } .date span, .date b { display: block; } .date b { font-size: 2.6rem; line-height: 1; } .lines { font-size: 1.15rem; font-weight: 600; } .lines .art { padding: 0; } .lines li + li { margin-top: 8px; }
.finish { max-width: 640px; } .finish .place-order { width: 100%; padding: 17px; font-size: 1.08rem; }
.thanks { max-width: 560px; margin: 40px auto; padding: 40px; border-radius: 28px; background: #fff; box-shadow: 0 10px 30px rgb(47 23 84 / 0.1); }
@media (max-width: 640px) { .site-header { padding: 14px 18px; } main { padding: 20px 18px 40px; } h1 { font-size: 1.6rem; } .grid { grid-template-columns: 1fr; gap: 14px; } .product { display: flex; } .grid .face { width: 112px; height: auto; } .about { flex: 1; padding: 14px; } .columns { grid-template-columns: 1fr; gap: 18px; } .chosen { display: flex; gap: 14px; align-items: center; text-align: left; padding: 14px; } .chosen .face { width: 56px; height: 56px; margin: 0; } .chosen p { margin: 0; } .ticket { padding: 18px; gap: 16px; } .date { width: 76px; } .date b { font-size: 2rem; } .lines { font-size: 1rem; } .slot { padding: 12px 20px; } }${PROGRESS}`;

const EVENT_CLASSIC = `
:root { --font: Georgia, "Times New Roman", serif; --ink: #2a2a2a; --soft: #666; --page: #fbfbf9; --line: #dcdcd6; --line-strong: #9c9c94; --tint: #eeeeea; --action: #2f4858; --on-action: #fff; --round: 3px; --field: 3px; }
.site-header { max-width: 760px; margin: 0 auto; padding: 22px 24px 14px; border-bottom: 1px solid var(--line); } .brand { font-weight: 700; font-size: 1.15rem; } .when { color: var(--soft); }
main { max-width: 760px; padding: 30px 24px 56px; } h1 { font-size: 1.8rem; margin-bottom: 16px; }
.summary, .panel { padding: 22px 24px; background: #fff; border: 1px solid var(--line); border-radius: 4px; } .summary > .river { width: calc(100% + 48px); height: 260px; margin: -22px -24px 18px; }
.lines li + li { margin-top: 8px; }
@media (max-width: 640px) { .site-header { padding: 16px 18px 12px; } main { padding: 22px 18px 40px; } .summary > .river { height: 170px; } }`;

const EVENT_REFRESH = `
:root { --action: #a1303c; --round: 999px; --page: #fdf5f1; --line: #ecd3ca; }
.site-header { max-width: none; padding: 0 32px 16px; background: #fff; }
.strip { padding: 8px; margin: 0 -32px 8px; flex-basis: calc(100% + 64px); background: #a1303c; color: #fff; }
.brand { font-size: 1.4rem; font-style: italic; } .summary, .panel { border-radius: 18px; overflow: hidden; }
@media (max-width: 640px) { .site-header { padding: 0 18px 12px; } .strip { margin: 0 -18px 6px; flex-basis: calc(100% + 36px); } }`;

const EVENT_REDESIGN = `
:root { --font: "Avenir Next", "Segoe UI", system-ui, sans-serif; --ink: #f6efe6; --soft: #c9c1dc; --page: #15142d; --line: #3a3768; --line-strong: #6b66a3; --tint: #25234a; --action: #ffb86b; --on-action: #251503; --round: 10px; --field: 10px; --link: #ffb86b; }
.site-header { padding: 18px 40px; } .brand { font-weight: 800; font-size: 1.2rem; letter-spacing: -0.01em; } .when { padding: 5px 14px; border: 1px solid #ffb86b; border-radius: 999px; color: #ffb86b; font-weight: 700; }
main { max-width: 1120px; padding: 12px 32px 64px; } h1 { font-size: 2.2rem; letter-spacing: -0.02em; margin-bottom: 18px; }
.poster { position: relative; border-radius: 20px; overflow: hidden; } .poster .river { width: 100%; height: 400px; object-fit: cover; } .over { position: absolute; left: 44px; top: 44px; max-width: 420px; } .over h1 { font-size: 3.2rem; line-height: 1.02; } .over .lede { font-size: 1.1rem; color: #f6efe6; } .link-button { padding: 15px 34px; font-size: 1.08rem; }
.speakers { display: grid; grid-template-columns: repeat(6, 1fr); gap: 1px; list-style: none; margin: 22px 0 0; padding: 0; } .speakers li { padding: 10px 12px; border-top: 2px solid #ffb86b; font-size: 0.95rem; } .speakers b { display: block; color: #ffb86b; font-variant-numeric: tabular-nums; }
.columns { display: grid; grid-template-columns: 1.2fr 1fr; gap: 48px; align-items: start; } label { color: #f6efe6; } input { background: #25234a; border-color: #6b66a3; } .panel button { width: 100%; padding: 15px; }
.stub, .ticket { overflow: hidden; border-radius: 20px; background: #f6efe6; color: #251a3d; } .stub .river { width: 100%; } .stub > div { padding: 20px 24px; border-top: 3px dashed #15142d; } .stub p { margin: 4px 0 0; } .who { font-weight: 700; }
.ticket { display: grid; grid-template-columns: 240px 1fr; max-width: 760px; } .ticket .river { width: 100%; height: 100%; min-height: 150px; } .ticket > div { padding: 26px 30px; border-left: 3px dashed #15142d; } .ticket .lines { font-size: 1.15rem; font-weight: 700; }
.finish { max-width: 760px; } .finish .place-order { width: 100%; padding: 17px; font-size: 1.1rem; }
.thanks { max-width: 560px; margin: 24px auto; padding: 40px; border-radius: 20px; background: #25234a; }
@media (max-width: 640px) { .site-header { padding: 14px 18px; } main { padding: 8px 18px 40px; } h1 { font-size: 1.6rem; } .poster .river { height: 400px; } .over { left: 20px; right: 20px; top: 22px; } .over h1 { font-size: 2.1rem; max-width: 8ch; } .over .lede { max-width: 20ch; } .speakers { grid-template-columns: 1fr 1fr 1fr; } .columns { grid-template-columns: 1fr; gap: 18px; } .stub .river { display: none; } .stub > div { padding: 14px 18px; border-top: 0; } .ticket { grid-template-columns: 1fr; } .ticket .river { height: 96px; min-height: 0; } .ticket > div { padding: 16px 20px; border-left: 0; border-top: 3px dashed #15142d; } }${PROGRESS}`;

const CLASSIC: Record<ScenarioId, string> = { shop: SHOP_CLASSIC, clinic: CLINIC_CLASSIC, event: EVENT_CLASSIC };
const REFRESH: Record<ScenarioId, string> = { shop: SHOP_REFRESH, clinic: CLINIC_REFRESH, event: EVENT_REFRESH };
const REDESIGN: Record<ScenarioId, string> = { shop: SHOP_REDESIGN, clinic: CLINIC_REDESIGN, event: EVENT_REDESIGN };

/** The refresh sits on top of today's design; the redesign replaces it. */
export const themeCss = (app: ScenarioId, look: Look): string =>
  BASE + (look === 'redesign' ? REDESIGN[app] : CLASSIC[app] + (look === 'refresh' ? REFRESH[app] : ''));

/** Decision 0017: a header and a notice that stay put. Harmless with height to spare. */
export const FIXED_NOTICE = `
.on-review .site-header { position: sticky; top: 0; z-index: 2; }
.notice { position: fixed; left: 0; right: 0; bottom: 0; z-index: 2; padding: 14px 24px; background: #fff3d6; color: #3d2a00; border-top: 2px solid #e0a100; font-size: 0.95rem; }`;

export const HIDE_FINAL_NARROW = `
@media (max-width: 480px) { .place-order { display: none; } }`;
