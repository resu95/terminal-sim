// The page: overview, lesson view, mission view and sandbox, switched by the URL hash.

import { Terminal } from './terminal.js';
import { UI } from './i18n.js';
import { PARTS, UNITS, unitById, nextUnit, prevUnit } from './content/index.js';
import { makeCheck, checkGoals } from './content/checks.js';
import { playStep, worldAt } from './content/replay.js';
import { freshShell, loadShell, silentIo } from './shell/world.js';

const lang = document.documentElement.lang.startsWith('en') ? 'en' : 'de';
const L = lang === 'de' ? 0 : 1;
const T = UI[lang];
const STORE_KEY = 'terminal-sim:v1';
const HOME_TITLE = document.title;
const app = document.getElementById('app');

// ---------- storage ----------

function loadStore() {
  try {
    const data = JSON.parse(localStorage.getItem(STORE_KEY));
    if (data && typeof data === 'object') return { done: {}, step: {}, sessions: {}, sandbox: null, ...data };
  } catch {
    // unreadable or blocked storage: start empty
  }
  return { done: {}, step: {}, sessions: {}, sandbox: null };
}

let store = loadStore();

function saveStore() {
  // keep the saved states of the three most recent units only
  const ids = Object.keys(store.sessions).sort((a, b) => (store.sessions[b].at || 0) - (store.sessions[a].at || 0));
  for (const id of ids.slice(3)) delete store.sessions[id];
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    // storage full or blocked: the page still works, it just forgets
  }
}

// ---------- small DOM helpers ----------

function h(tag, attrs, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'hidden') node.hidden = true;
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(child);
  }
  return node;
}

// `code` and **bold** inside a line of text
function inline(text) {
  const frag = document.createDocumentFragment();
  const re = /`([^`]+)`|\*\*([^*]+)\*\*/g;
  let last = 0;
  for (let m; (m = re.exec(text)); ) {
    if (m.index > last) frag.append(text.slice(last, m.index));
    frag.append(m[1] !== undefined ? h('code', null, m[1]) : h('strong', null, m[2]));
    last = re.lastIndex;
  }
  if (last < text.length) frag.append(text.slice(last));
  return frag;
}

// Paragraphs and ``` blocks.
function rich(text) {
  const frag = document.createDocumentFragment();
  const parts = text.split('```');
  parts.forEach((part, i) => {
    if (i % 2 === 1) {
      const code = part.replace(/^\n|\n$/g, '');
      frag.append(h('pre', { class: 'block' }, code));
      return;
    }
    for (const para of part.split('\n\n')) {
      if (para.trim()) frag.append(h('p', null, inline(para.trim())));
    }
  });
  return frag;
}

const fill = (text, values) => text.replace(/\{(\w+)\}/g, (m, k) => values[k]);

// ---------- frame ----------

function frame(active) {
  const other = lang === 'de' ? '/en/' : '/';
  document.querySelector('.top')?.remove();
  const top = h('header', { class: 'top' },
    h('a', { class: 'top-brand', href: '#/', 'aria-label': T.brand },
      h('img', { src: '/assets/img/clav-logo-reversed.svg', alt: 'Clav', width: 85, height: 30 }),
      h('span', null, T.brand)),
    h('nav', { class: 'top-nav', 'aria-label': 'Navigation' },
      h('a', { href: '#/', 'aria-current': active === 'home' ? 'page' : null }, T.navCourse),
      h('a', { href: '#/sandbox', 'aria-current': active === 'sandbox' ? 'page' : null }, T.navSandbox),
      h('a', { class: 'top-lang', href: other + location.hash, hreflang: lang === 'de' ? 'en' : 'de', lang: lang === 'de' ? 'en' : 'de', 'aria-label': T.otherLangLabel }, T.otherLang)));
  document.body.prepend(top);
  document.body.dataset.view = active;
}

let term = null;
let current = null;

function newTerminal(root) {
  return new Terminal(root, T.term, {
    theme: store.theme,
    onTheme: (name) => {
      store.theme = name;
      saveStore();
    },
  });
}

function leaveView() {
  term = null;
  current = null;
  app.textContent = '';
  window.scrollTo(0, 0);
}

// ---------- overview ----------

function unitState(unit) {
  if (store.done[unit.id]) return 'done';
  if ((store.step[unit.id] || 0) > 0 || store.sessions[unit.id]) return 'open';
  return 'new';
}

function firstOpenUnit() {
  return UNITS.find((u) => !store.done[u.id]) || UNITS[0];
}

function demoTerminal() {
  const line = (path, cmd) => [h('span', { class: 'c-green' }, 'gast@clav'), ':', h('span', { class: 'c-blue' }, path), '$ ', cmd, '\n'];
  return h('div', { class: 'term demo', 'aria-hidden': 'true' },
    h('div', { class: 'term-bar' }, h('span', { class: 'term-dots' }, h('i'), h('i'), h('i')), h('span', { class: 'term-title' }, 'gast@clav: ~/Documents')),
    h('div', { class: 'term-body' }, h('div', { class: 'term-screen' }, h('div', { class: 'term-out' },
      line('~', 'ls'),
      h('span', { class: 'c-blue' }, 'Desktop'), '  ', h('span', { class: 'c-blue' }, 'Documents'), '  ', h('span', { class: 'c-blue' }, 'Downloads'), '\n',
      line('~', 'cd Documents'),
      line('~/Documents', 'grep -i terminal notes.txt'),
      '- ', h('span', { class: 'c-red' }, 'Terminal'), lang === 'de' ? ' lernen\n' : ' learning\n',
      [h('span', { class: 'c-green' }, 'gast@clav'), ':', h('span', { class: 'c-blue' }, '~/Documents'), '$ ', h('span', { class: 'cursor' })]))));
}

function renderHome() {
  leaveView();
  frame('home');
  document.title = HOME_TITLE;
  const doneCount = UNITS.filter((u) => store.done[u.id]).length;
  const started = doneCount > 0 || Object.keys(store.step).length > 0;
  const target = firstOpenUnit();

  const hero = h('section', { class: 'hero' },
    h('div', { class: 'wrap hero-grid' },
      h('div', { class: 'hero-text' },
        h('p', { class: 'prompt', 'aria-hidden': 'true' }, '$ man terminal', h('span', { class: 'cursor' })),
        h('h1', null, T.heroTitle),
        h('p', { class: 'lead' }, inline(T.heroLead)),
        h('p', { class: 'actions' },
          h('a', { class: 'btn', href: `#/l/${target.id}` }, started ? T.resume : T.start),
          h('a', { class: 'btn btn-ghost', href: '#/sandbox' }, T.toSandbox))),
      demoTerminal()));

  const facts = h('section', { class: 'facts' },
    h('div', { class: 'wrap facts-grid' }, T.facts.map(([title, text]) => h('div', null, h('h3', null, title), h('p', null, text)))));

  let n = 0;
  const parts = PARTS.map((part, p) => h('section', { class: 'part' },
    h('h3', null, h('span', { class: 'part-no' }, `${T.part} ${p + 1}`), part.title[L]),
    h('ol', { class: 'units' }, part.units.map((unit) => {
      n++;
      const state = unitState(unit);
      return h('li', null, h('a', { class: `unit is-${state}${unit.kind === 'mission' ? ' is-mission' : ''}`, href: `#/l/${unit.id}` },
        h('span', { class: 'unit-no' }, unit.kind === 'mission' ? '★' : String(n).padStart(2, '0')),
        h('span', { class: 'unit-text' },
          h('span', { class: 'unit-title' }, unit.title[L], unit.kind === 'mission' ? h('span', { class: 'tag' }, T.mission) : null),
          h('span', { class: 'unit-blurb' }, unit.blurb[L])),
        h('span', { class: 'unit-state' }, state === 'done' ? T.stateDone : state === 'open' ? T.stateOpen : '')));
    }))));

  const bar = h('span', { class: 'meter-fill' });
  bar.style.width = `${Math.round((doneCount / UNITS.length) * 100)}%`;
  const course = h('section', { class: 'course', id: 'kurs' },
    h('div', { class: 'wrap' },
      h('div', { class: 'course-head' },
        h('div', null, h('h2', null, T.courseTitle), h('p', { class: 'muted' }, T.courseLead)),
        h('div', { class: 'course-progress' }, h('span', null, fill(T.progress, { n: doneCount, m: UNITS.length })), h('span', { class: 'meter' }, bar))),
      h('div', { class: 'parts' }, parts),
      h('div', { class: 'sandbox-card' },
        h('div', null, h('h3', null, T.sandboxTitle), h('p', { class: 'muted' }, T.sandboxLead)),
        h('a', { class: 'btn btn-dark', href: '#/sandbox' }, T.sandboxOpen))));

  const foot = h('footer', { class: 'foot' },
    h('div', { class: 'wrap' },
      h('span', null, `© ${new Date().getFullYear()} `, h('a', { href: 'https://getclav.ch/' }, 'Clav'), ', Zuchwil. ', T.footPrivacy),
      h('nav', { 'aria-label': 'Legal' },
        h('a', { href: T.imprintUrl }, T.imprint),
        h('a', { href: T.privacyUrl }, T.privacy),
        started ? h('button', { type: 'button', class: 'link', onclick: resetAll }, T.resetAll) : null)));

  app.append(hero, facts, course, foot);
}

function resetAll() {
  if (!window.confirm(T.resetAllAsk)) return;
  store = { done: {}, step: {}, sessions: {}, sandbox: null, theme: store.theme };
  saveStore();
  renderHome();
}

// ---------- lessons and missions ----------

async function startShell(unit, fresh) {
  const saved = store.sessions[unit.id];
  if (saved && !fresh && saved.lang === lang) {
    try {
      return { sh: loadShell({ io: silentIo, lang, data: saved.shell }), memo: saved.memo || {}, goals: saved.goals || [] };
    } catch (e) {
      console.error(e);
    }
  }
  const { sh, b, t } = freshShell({ io: silentIo, lang });
  if (unit.setup) await unit.setup(b, t, sh);
  sh.status = 0;
  sh.sys.history.length = 0;
  sh.sys.notices.length = 0;
  store.step[unit.id] = 0;
  return { sh, memo: {}, goals: [] };
}

async function renderUnit(id, fresh = false) {
  leaveView();
  const unit = unitById(id);
  if (!unit) {
    frame('home');
    app.append(h('div', { class: 'wrap empty' }, h('p', null, T.notFound), h('a', { class: 'btn btn-dark', href: '#/' }, T.back)));
    return;
  }
  frame('unit');
  document.title = `${unit.title[L]} – ${T.brand}`;
  const guide = h('aside', { class: 'guide', 'aria-live': 'polite' });
  const termEl = h('div');
  app.append(h('main', { class: 'work' }, guide, h('div', { class: 'work-term' }, termEl)));

  const session = await startShell(unit, fresh || !!store.done[unit.id] && !store.sessions[unit.id]);
  term = newTerminal(termEl);
  term.attach(session.sh);
  const state = { unit, guide, sh: session.sh, memo: session.memo, goals: session.goals, hint: 0, flash: false };
  current = state;
  if (unit.kind === 'mission') state.goals = checkGoals(unit, { sh: state.sh, memo: state.memo }, state.goals);

  term.onCommand = (result) => {
    if (current !== state) return;
    if (unit.kind === 'mission') {
      state.goals = checkGoals(unit, { sh: state.sh, ...result, memo: state.memo }, state.goals);
      if (state.goals.every(Boolean)) store.done[unit.id] = true;
    } else {
      const i = store.step[unit.id] || 0;
      const step = unit.steps[i];
      let ok = false;
      try {
        ok = !!step && !!step.ok(makeCheck({ sh: state.sh, ...result, memo: state.memo }));
      } catch (e) {
        console.error(e);
      }
      if (ok) {
        store.step[unit.id] = i + 1;
        state.hint = 0;
        state.flash = true;
        if (i + 1 >= unit.steps.length) store.done[unit.id] = true;
      }
    }
    keepSession(state);
    drawGuide(state);
  };
  drawGuide(state);
  if (wide()) term.focus();
}

// Back and forward: through the tasks of a lesson, and on to the neighbouring unit at either end.
function stepNav(state) {
  const { unit } = state;
  const lesson = unit.kind !== 'mission';
  const i = lesson ? Math.min(store.step[unit.id] || 0, unit.steps.length) : 0;
  const side = (label, arrowFirst, stepAction, stepTitle, other, unitTitle) => {
    const content = arrowFirst ? ['‹ ', label] : [label, ' ›'];
    if (stepAction) return h('button', { type: 'button', class: 'nav-btn', title: stepTitle, onclick: stepAction }, content);
    if (other) return h('a', { class: 'nav-btn', href: `#/l/${other.id}`, title: fill(unitTitle, { t: other.title[L] }) }, content);
    return h('button', { type: 'button', class: 'nav-btn', disabled: true }, content);
  };
  return h('nav', { class: 'step-nav', 'aria-label': T.navLabel },
    side(T.navBack, true, lesson && i > 0 ? () => goBack(state) : null, T.navBackStep, prevUnit(unit.id), T.navBackUnit),
    side(T.navNext, false, lesson && i < unit.steps.length ? () => goForward(state) : null, T.navNextStep, nextUnit(unit.id), T.navNextUnit));
}

function idle(state) {
  return current === state && !state.moving && term && !term.busy && !term.closeOverlay;
}

function keepSession(state) {
  store.sessions[state.unit.id] = { shell: state.sh.toJSON(), memo: state.memo, goals: state.goals, lang, at: Date.now() };
  saveStore();
}

// One task back: the world is rebuilt as it was when that task began, so it can be solved again.
async function goBack(state) {
  if (!idle(state)) return;
  state.moving = true;
  const { unit } = state;
  const k = Math.min(store.step[unit.id] || 0, unit.steps.length) - 1;
  const sh = await worldAt(unit, k, lang, silentIo);
  state.moving = false;
  if (current !== state) return;
  state.sh = sh;
  state.memo = {};
  state.hint = 0;
  state.flash = false;
  store.step[unit.id] = k;
  term.clear();
  term.note(fill(T.wentBack, { n: k + 1 }));
  term.attach(sh);
  keepSession(state);
  drawGuide(state);
  if (wide()) term.focus();
}

// One task forward without solving it: the model solution runs in the user's own world.
async function goForward(state) {
  if (!idle(state)) return;
  state.moving = true;
  const { unit } = state;
  const i = store.step[unit.id] || 0;
  const played = await playStep(state.sh, unit, i, lang);
  // The user's world may have drifted too far for the solution to work: then take the model world.
  const sh = played.ok ? state.sh : await worldAt(unit, i + 1, lang, silentIo);
  state.moving = false;
  if (current !== state) return;
  state.sh = sh;
  state.hint = 0;
  state.flash = false;
  store.step[unit.id] = i + 1;
  if (i + 1 >= unit.steps.length) store.done[unit.id] = true;
  term.note(fill(T.skipped, { n: i + 1 }));
  for (const line of played.lines) term.note(`  $ ${line}`);
  term.attach(sh);
  keepSession(state);
  drawGuide(state);
  if (wide()) term.focus();
}

const wide = () => window.matchMedia('(min-width: 860px)').matches;

function guideHead(state) {
  const { unit } = state;
  const number = UNITS.filter((u) => u.kind !== 'mission').indexOf(unit) + 1;
  return [
    h('div', { class: 'guide-top' }, h('a', { class: 'guide-back', href: '#/' }, '← ', T.back), stepNav(state)),
    h('p', { class: 'guide-kicker' }, `${T.part} ${unit.part + 1} · ${unit.kind === 'mission' ? T.mission : `${T.lesson} ${number}`}`),
    h('h1', null, unit.title[L]),
  ];
}

function restartButton(unit, label = T.restart) {
  return h('button', {
    type: 'button',
    class: 'btn btn-quiet',
    onclick: () => {
      if (!store.done[unit.id] && !window.confirm(T.restartAsk)) return;
      delete store.sessions[unit.id];
      store.step[unit.id] = 0;
      saveStore();
      renderUnit(unit.id, true);
    },
  }, label);
}

function doneCard(unit) {
  const next = nextUnit(unit.id);
  return h('div', { class: 'card card-done' },
    h('p', { class: 'card-label' }, unit.kind === 'mission' ? T.missionDone : T.lessonDone),
    rich(unit.done[L]),
    !next ? h('p', null, h('strong', null, T.courseDone)) : null,
    h('p', { class: 'card-actions' },
      next ? h('a', { class: 'btn btn-dark', href: `#/l/${next.id}` }, `${T.next}: ${next.title[L]}`) : h('a', { class: 'btn btn-dark', href: '#/sandbox' }, T.navSandbox),
      restartButton(unit, T.again)));
}

function commandClicks(node) {
  node.addEventListener('click', (e) => {
    const button = e.target.closest('button[data-cmd]');
    if (!button || !term) return;
    term.type(button.dataset.cmd);
  });
}

function drawGuide(state) {
  const { unit, guide } = state;
  guide.textContent = '';
  guide.append(...guideHead(state));
  if (unit.kind === 'mission') drawMission(state);
  else drawLesson(state);
  guide.scrollTop = 0;
}

function drawLesson(state) {
  const { unit, guide } = state;
  const i = store.step[unit.id] || 0;
  const total = unit.steps.length;
  const dots = h('ol', { class: 'dots', 'aria-label': fill(T.step, { n: Math.min(i + 1, total), m: total }) },
    unit.steps.map((_, k) => h('li', { class: k < i ? 'is-done' : k === i ? 'is-now' : '' })));
  guide.append(dots);

  if (i >= total) {
    guide.append(doneCard(unit));
    return;
  }
  const step = unit.steps[i];
  if (i === 0 && unit.intro) guide.append(h('div', { class: 'intro' }, rich(unit.intro[L])));
  const body = h('div', { class: 'step' });
  if (state.flash) body.append(h('p', { class: 'ok-note' }, '✓ ', T.correct));
  state.flash = false;
  if (step.say) body.append(h('div', { class: 'say' }, rich(step.say[L])));
  body.append(h('div', { class: 'card card-task' },
    h('p', { class: 'card-label' }, `${T.task} · ${fill(T.step, { n: i + 1, m: total })}`),
    rich(step.task[L])));

  const lines = Array.isArray(step.sol) ? step.sol : step.sol[lang];
  const help = h('div', { class: 'help' });
  const showSolution = () => h('div', { class: 'help-box' },
    h('p', { class: 'card-label' }, T.solutionTitle),
    lines.map((cmd) => h('button', { type: 'button', class: 'cmd', 'data-cmd': cmd, title: T.insert }, cmd)));
  if (step.hint && state.hint === 0) {
    help.append(h('button', { type: 'button', class: 'btn btn-quiet', onclick: () => { state.hint = 1; drawGuide(state); } }, T.hint));
  } else if (state.hint < 2) {
    if (step.hint) help.append(h('div', { class: 'help-box' }, rich(step.hint[L])));
    help.append(h('button', { type: 'button', class: 'btn btn-quiet', onclick: () => { state.hint = 2; drawGuide(state); } }, T.solution));
  } else {
    if (step.hint) help.append(h('div', { class: 'help-box' }, rich(step.hint[L])));
    help.append(showSolution());
  }
  help.append(restartButton(unit));
  commandClicks(help);
  guide.append(body, help);
}

function drawMission(state) {
  const { unit, guide } = state;
  const all = state.goals.every(Boolean);
  guide.append(h('div', { class: 'intro' }, rich(unit.intro[L])));
  const list = h('ul', { class: 'goals' }, unit.goals.map((goal, i) => {
    const open = state.memo.hints && state.memo.hints[i];
    return h('li', { class: state.goals[i] ? 'is-done' : '' },
      h('span', { class: 'goal-mark', 'aria-hidden': 'true' }, state.goals[i] ? '✓' : ''),
      h('div', null,
        h('p', null, inline(goal.text[L])),
        goal.hint && !state.goals[i]
          ? open
            ? h('div', { class: 'help-box' }, rich(goal.hint[L]))
            : h('button', { type: 'button', class: 'link', onclick: () => { (state.memo.hints ||= {})[i] = true; drawGuide(state); } }, T.showHint)
          : null));
  }));
  guide.append(h('div', { class: 'card card-task' }, h('p', { class: 'card-label' }, T.goals), h('p', { class: 'muted small' }, T.goalsLead), list));
  if (all) guide.append(doneCard(unit));
  else guide.append(h('div', { class: 'help' }, restartButton(unit)));
}

// ---------- sandbox ----------

function renderSandbox(fresh = false) {
  leaveView();
  frame('sandbox');
  document.title = `${T.sandboxTitle} – ${T.brand}`;
  const guide = h('aside', { class: 'guide' },
    h('a', { class: 'guide-back', href: '#/' }, '← ', T.back),
    h('h1', null, T.sandboxTitle),
    h('div', { class: 'intro' }, rich(T.sandboxLead), rich(T.cheatLead)),
    h('div', { class: 'cheats' }, T.cheats.map(([title, cmds]) => h('section', null,
      h('h2', null, title),
      h('div', { class: 'cmds' }, cmds.map((cmd) => h('button', { type: 'button', class: 'cmd', 'data-cmd': cmd, title: T.insert }, cmd)))))),
    h('div', { class: 'help' }, h('button', {
      type: 'button',
      class: 'btn btn-quiet',
      onclick: () => {
        if (!window.confirm(T.sandboxResetAsk)) return;
        store.sandbox = null;
        saveStore();
        renderSandbox(true);
      },
    }, T.sandboxReset)));
  commandClicks(guide);
  const termEl = h('div');
  app.append(h('main', { class: 'work' }, guide, h('div', { class: 'work-term' }, termEl)));

  let sh = null;
  if (store.sandbox && !fresh) {
    try {
      sh = loadShell({ io: silentIo, lang, data: store.sandbox });
    } catch (e) {
      console.error(e);
    }
  }
  if (!sh) sh = freshShell({ io: silentIo, lang }).sh;
  term = newTerminal(termEl);
  term.attach(sh);
  term.note(T.welcomeSandbox);
  const state = { sandbox: true };
  current = state;
  term.onCommand = () => {
    if (current !== state) return;
    store.sandbox = sh.toJSON();
    saveStore();
  };
  if (wide()) term.focus();
}

// ---------- routing ----------

function route() {
  const hash = location.hash.replace(/^#\/?/, '');
  if (hash.startsWith('l/')) renderUnit(decodeURIComponent(hash.slice(2)));
  else if (hash === 'sandbox') renderSandbox();
  else renderHome();
}

window.addEventListener('hashchange', route);
route();
