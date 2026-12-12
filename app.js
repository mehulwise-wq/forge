'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const KEY = 'forge.v1';
const N = window.ForgeNative; // present only inside the Android app
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const EX = {
  squat: { name: 'Squat', how: 'Feet shoulder-width. Sit back, then stand tall.' },
  pushup: { name: 'Incline push-up', how: 'Hands on a wall or sturdy table. Body straight.' },
  bridge: { name: 'Glute bridge', how: 'Lie on your back, knees bent. Lift your hips.' },
  row: { name: 'Backpack row', how: 'Hinge forward. Pull a light backpack to your ribs.' },
  plank: { name: 'Plank', how: 'On forearms. Hold one straight line. Breathe.' }
};
const MEALS = [
  ['breakfast', 'Breakfast', 'Poha, idli or paratha with curd or milk', 'Eggs and roti with fruit'],
  ['snack1', 'Mid-morning snack', 'Banana and a handful of peanuts', 'Boiled egg and fruit'],
  ['lunch', 'Lunch', 'Roti or rice, dal or rajma, sabzi, curd', 'Roti or rice, chicken or fish, sabzi, curd'],
  ['snack2', 'Evening snack', 'Milk with roasted chana or a paneer roll', 'Milk and an egg roll'],
  ['dinner', 'Dinner', 'Roti, paneer or dal, vegetables', 'Roti, egg curry or chicken, vegetables']
];
const DEFAULTS = {
  name: '', theme: '', nonveg: false, voice: true, notify: false, days: {}, best: {},
  workoutDays: [0, 2, 4],
  times: { breakfast: '08:00', snack1: '11:00', lunch: '13:30', snack2: '17:00', dinner: '20:30', workout: '18:00', bed: '22:00' }
};
let S = load();
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); return { ...DEFAULTS, ...s, times: { ...DEFAULTS.times, ...(s && s.times) } }; }
  catch (e) { return structuredClone(DEFAULTS); }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Could not save on this device'); }
  if (N) syncReminders();
}
// The Android app rings reminders itself, so hand it the times and what is already done.
let syncT;
function syncReminders() {
  clearTimeout(syncT);
  syncT = setTimeout(() => {
    const d = peek(dkey()), every = [0, 1, 2, 3, 4, 5, 6];
    const items = MEALS.map(m => ({ id: m[0], time: S.times[m[0]], days: every, title: m[1], body: 'Time to eat. Do not skip it.' }));
    items.push({ id: 'workout', time: S.times.workout, days: S.workoutDays, title: 'Training time', body: 'Warm up first.' });
    items.push({ id: 'bed', time: S.times.bed, days: every, title: 'Wind down', body: 'Start Sleep Mode.' });
    for (let h = 9; h <= 19; h += 2) items.push({ id: 'water' + h, time: `${String(h).padStart(2, '0')}:00`, days: every, title: 'Water', body: 'Have a glass.' });
    const done = items.map(i => i.id).filter(id => d.meals[id] || (id === 'workout' && d.workouts.some(w => w.complete)) || (id.startsWith('water') && d.water >= 8));
    N.reminders(JSON.stringify({ on: S.notify, items, done }));
  }, 300);
}
const dkey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const day = (k = dkey()) => (S.days[k] ||= { meals: {}, water: 0, sleep: 0, workouts: [] });
const peek = k => S.days[k] || { meals: {}, water: 0, sleep: 0, workouts: [] };
const weekDates = () => { const n = new Date(); const m = (n.getDay() + 6) % 7; return DAYS.map((_, i) => new Date(n.getFullYear(), n.getMonth(), n.getDate() - m + i)); };
const todayIdx = () => (new Date().getDay() + 6) % 7;
const allWorkouts = () => Object.keys(S.days).sort().flatMap(k => S.days[k].workouts || []);
// Targets rise slowly and stop: more is not the goal.
const level = () => Math.min(2, Math.floor(allWorkouts().filter(w => w.complete).length / 6));
const target = id => id === 'plank' ? [20, 25, 30][level()] : [8, 10, 12][level()];

let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 5000); }

/* ---------- screens ---------- */
let tab = 'today';
const TABS = [['today', 'Today'], ['train', 'Train'], ['food', 'Food'], ['progress', 'Progress'], ['settings', 'Alerts']];
function render() {
  if (S.theme) document.documentElement.dataset.theme = S.theme; else delete document.documentElement.dataset.theme;
  $('#tabs').innerHTML = TABS.map(([id, n]) => `<button data-a="tab" data-v="${id}" ${tab === id ? 'aria-current="page"' : ''}>${n}</button>`).join('');
  $('#view').innerHTML = VIEWS[tab]();
  const t = $('#tank'); if (t) waterTank(t);
}
const check = (on, label, sub, a, v) => `<button class="check" data-a="${a}" data-v="${v}" aria-pressed="${on}"><span class="box">${on ? '✓' : ''}</span><span class="t">${label}${sub ? `<br><small class="muted">${sub}</small>` : ''}</span></button>`;
const weekStrip = () => `<div class="week">${weekDates().map((d, i) => {
  const done = peek(dkey(d)).workouts?.some(w => w.complete);
  return `<div class="${done ? 'done' : ''} ${i === todayIdx() ? 'today' : ''}">${DAYS[i][0]}<br>${done ? '✓' : S.workoutDays.includes(i) ? '•' : '–'}</div>`;
}).join('')}</div>`;

const VIEWS = {
  today() {
    const d = peek(dkey()), done = d.workouts.some(w => w.complete), train = S.workoutDays.includes(todayIdx());
    const hr = new Date().getHours();
    const hello = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
    const meals = MEALS.filter(m => d.meals[m[0]]).length;
    return `<h1>${hello}${S.name ? ', ' + esc(S.name) : ''}.</h1>
    <section class="card hero">
      <h2>${done ? 'Workout done' : train ? 'Training day' : 'Rest day'}</h2>
      <p class="muted">${done ? 'Now eat well and sleep. That is when you get stronger.' : train ? '5 moves, 2 rounds, about 25 minutes.' : 'Muscles grow while you rest. A walk or a game is plenty.'}</p>
      ${!done && train ? '<button class="btn" data-a="start">Start workout</button>' : ''}
    </section>
    ${weekStrip()}
    <div class="stats"><div class="stat"><span class="num">${meals}/5</span><small>meals</small></div><div class="stat"><span class="num" id="waterNum">${d.water}</span><small>glasses</small></div><div class="stat"><span class="num">${d.sleep || '–'}</span><small>hours slept</small></div></div>
    <section class="card"><div class="row"><h2>Water</h2><small class="muted" id="waterText">${glasses(d.water)} today</small></div>
      <canvas class="tank" id="tank" role="img" aria-label="One glass"></canvas>
      <div class="row"><button class="btn pour" id="pour">Hold to pour</button><button class="btn ghost" data-a="unwater" ${d.last ? '' : 'disabled'} id="undo">Undo</button></div>
      <small class="muted">The tank is 1 glass. Tap for a full glass, or hold and let go at ¼, ½ or ¾.</small></section>
    <section class="card"><div class="row"><h2>Sleep last night</h2><small class="muted">Aim for 8 to 10 hours</small></div>
      <div class="step" style="justify-content:center"><button data-a="sleep" data-v="-0.5" aria-label="Less sleep">−</button><span class="num">${d.sleep || '–'}</span><button data-a="sleep" data-v="0.5" aria-label="More sleep">+</button></div><button class="btn" data-a="sleepmode">Sleep Mode</button></section>`;
  },
  train() {
    return `<h1>Train</h1>
    <section class="card"><h2>Today's plan</h2>
      <p class="muted">2 rounds with 60 seconds rest. Good form matters more than speed.</p>
      ${Object.entries(EX).map(([id, e]) => `<button class="check" data-a="practice" data-v="${id}"><span class="t">${e.name}<br><small class="muted">${e.how}</small></span><span class="num">${target(id)}${id === 'plank' ? ' s' : ''}</span></button>`).join('')}
      <button class="btn" data-a="start">Start workout</button>
      <small class="muted">Tap a move to see it and practise with the form check.</small></section>
    <section class="card"><h2>Training days</h2><div class="wrap">${DAYS.map((n, i) => `<button class="chip" data-a="wday" data-v="${i}" aria-pressed="${S.workoutDays.includes(i)}">${n}</button>`).join('')}</div>
      <small class="muted">Up to 3 days, never two in a row.</small></section>`;
  },
  food() {
    const d = peek(dkey());
    return `<h1>Eat regularly</h1><p class="muted">No counting. Just don't skip.</p>
    <div class="wrap"><button class="chip" data-a="diet" data-v="0" aria-pressed="${!S.nonveg}">Vegetarian</button><button class="chip" data-a="diet" data-v="1" aria-pressed="${S.nonveg}">Eggs and meat too</button></div>
    <section class="card"><h2>Today</h2>${MEALS.map(m => check(!!d.meals[m[0]], `${m[1]} · ${S.times[m[0]]}`, m[S.nonveg ? 3 : 2], 'meal', m[0])).join('')}</section>`;
  },
  progress() {
    const ws = allWorkouts().slice(-10), totals = ws.map(w => Object.entries(w.reps).reduce((s, [k, v]) => s + (k === 'plank' ? 0 : v), 0));
    const max = Math.max(1, ...totals);
    return `<h1>Your progress</h1>
    <section class="card"><h2>Reps per workout</h2>${ws.length ? `<div class="bars">${totals.map(t => `<i style="height:${t / max * 100}%" title="${t} reps"></i>`).join('')}</div><small class="muted">Last ${ws.length}. Latest: ${totals.at(-1)} reps.</small>` : '<p class="muted">Finish your first workout and it shows here.</p>'}</section>
    ${calendarCard()}
    <section class="card"><h2>Best set</h2>${Object.entries(EX).map(([id, e]) => `<div class="field"><span>${e.name}</span><span class="num">${S.best[id] ? S.best[id] + (id === 'plank' ? ' s' : ' reps') : '–'}</span></div>`).join('')}</section>
    <section class="card"><h2>This week, for you and your parents</h2><pre style="white-space:pre-wrap;font:inherit" id="summary">${esc(summary())}</pre><button class="btn ghost" data-a="share">Share summary</button></section>`;
  },
  settings() {
    const names = { breakfast: 'Breakfast', snack1: 'Mid-morning snack', lunch: 'Lunch', snack2: 'Evening snack', dinner: 'Dinner', workout: 'Workout', bed: 'Bedtime' };
    return `<h1>Reminders</h1>
    <section class="card"><h2>Notifications</h2><p class="muted">${N ? 'These arrive even when Forge is closed.' : 'These arrive while Forge is open or recently used.'} Water reminders come every 2 hours from 9 to 7.</p>
      <button class="btn ${S.notify ? 'ghost' : ''}" data-a="notify">${S.notify ? 'Turn notifications off' : 'Turn on notifications'}</button>
      ${S.notify && !N ? '<button class="btn ghost" data-a="test">Send a test</button>' : ''}</section>
    <section class="card" ${N ? 'hidden' : ''}><h2>Ring even when the app is closed</h2><p class="muted">Add meals, workouts and bedtime to your phone's calendar. Download again if you change a time.</p><button class="btn" data-a="ics">Add to calendar</button></section>
    <section class="card"><h2>Times</h2>${Object.entries(names).map(([k, n]) => `<div class="field"><label for="t_${k}">${n}</label><input type="time" id="t_${k}" data-time="${k}" value="${S.times[k]}"></div>`).join('')}</section>
    <section class="card"><h2>You</h2><div class="field"><label for="name">Name</label><input type="text" id="name" maxlength="20" value="${esc(S.name)}"></div>
      <div class="field"><span>Spoken form cues</span><button class="chip" data-a="voice" aria-pressed="${S.voice}">${S.voice ? 'On' : 'Off'}</button></div></section>`;
  }
};

function summary() {
  const days = weekDates().slice(0, todayIdx() + 1).map(d => peek(dkey(d)));
  const done = days.filter(d => d.workouts?.some(w => w.complete)).length;
  const logged = days.filter(d => Object.values(d.meals).some(Boolean));
  const missed = logged.reduce((s, d, i) => s + (d === days.at(-1) ? 0 : 5 - Object.values(d.meals).filter(Boolean).length), 0);
  const sl = days.filter(d => d.sleep).map(d => d.sleep);
  const pain = days.flatMap(d => (d.workouts || []).map(w => w.pain)).filter(Boolean);
  return [`Workouts: ${done} of ${S.workoutDays.length}`,
    `Meals not ticked on earlier days: ${logged.length ? missed : 'nothing logged yet'}`,
    `Average sleep: ${sl.length ? (sl.reduce((a, b) => a + b) / sl.length).toFixed(1) + ' h' : 'not logged'}`,
    `Water today: ${peek(dkey()).water} glasses`,
    `Pain noted: ${pain.length ? pain.join(', ') + '. Tell a parent.' : 'none'}`].join('\n');
}

/* ---------- water ---------- */
const glasses = n => `${n} ${n === 1 ? 'glass' : 'glasses'}`;
const part = n => ({ 0.25: '¼', 0.5: '½', 0.75: '¾', 1: '1' }[n] || '0');
const FILL_MS = 3200; // time to pour one whole glass
function waterTank(canvas) {
  const x = canvas.getContext('2d'), r = devicePixelRatio || 1, btn = $('#pour'), still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const W = canvas.width = Math.round(canvas.clientWidth * r), H = canvas.height = Math.round(canvas.clientHeight * r);
  // amount is only the glass being poured now, from 0 to 1.
  let amount = 0, shown = 0, held = null, flow = 0, drain = 0, last = 0;
  const draw = t => {
    if (!canvas.isConnected) return;
    const dt = Math.min(50, t - (last || t)); last = t;
    if (held) {
      const ms = performance.now() - held;
      // The first quarter second is a tap; after that the water keeps coming.
      if (ms > 250) { amount = Math.min(1, (ms - 250) / FILL_MS); btn.textContent = amount >= 1 ? 'Glass full. Let go.' : 'Pouring…'; }
    }
    shown += (amount - shown) * (still ? 1 : Math.min(1, dt / 280));
    flow += ((held ? 1 : 0) - flow) * Math.min(1, dt / 500);
    const k = still ? 0 : t / 1000, level = W * shown;
    x.clearRect(0, 0, W, H);
    // Two layers of black water, moving in from the left with a slow ripple.
    for (const [alpha, lag, speed] of [[.7, 7, .7], [1, 0, 1.1]]) {
      if (shown < .01) break;
      const amp = (3 + 4 * flow) * r * Math.min(1, shown * 6) * Math.min(1, (1 - shown) * 12);
      x.beginPath(); x.moveTo(0, 0);
      for (let y = 0; y <= H; y += 3) x.lineTo(level + lag * r * Math.min(1, shown * 6) + amp * Math.sin(y / (15 * r) + k * speed * 1.6 + lag), y);
      x.lineTo(0, H); x.closePath(); x.globalAlpha = alpha; x.fillStyle = '#000'; x.fill();
    }
    x.globalAlpha = 1;
    if (level > 20 * r) {
      x.save(); x.beginPath(); x.rect(0, 0, level - 8 * r, H); x.clip();
      x.strokeStyle = 'rgba(255,255,255,.22)'; x.lineWidth = 1.5 * r;
      for (let n = 0; n < 3; n++) {
        x.beginPath();
        for (let px = 0; px <= level; px += 4) {
          const y = H * (.28 + .23 * n) + Math.sin(px / (30 * r) - k * (.9 + .6 * flow) + n * 2) * 4 * r;
          px ? x.lineTo(px, y) : x.moveTo(px, y);
        }
        x.stroke();
      }
      x.fillStyle = 'rgba(255,255,255,.45)';
      for (let n = 0; n < 7; n++) {
        const px = (n * 97 * r + k * 16 * r) % (level + 1), y = H * ((n * 37 % 80) / 100 + .1);
        x.beginPath(); x.arc(px, y, (1 + n % 3) * r, 0, 7); x.fill();
      }
      x.restore();
    }
    // Quarter marks: white over water, black over the empty part.
    x.font = `700 ${11 * r}px Manrope, sans-serif`; x.textAlign = 'center';
    for (const q of [.25, .5, .75]) {
      const px = W * q;
      x.fillStyle = px < level ? 'rgba(255,255,255,.7)' : 'rgba(0,0,0,.45)';
      x.fillRect(px, H - 10 * r, 1.5 * r, 10 * r);
      x.fillText(part(q), px, H - 15 * r);
    }
    if (!still || held) requestAnimationFrame(draw);
  };
  const stop = () => {
    if (!held) return;
    const ms = performance.now() - held;
    held = null;
    // A tap is one glass; a hold counts to the nearest quarter.
    const poured = ms > 250 ? Math.max(.25, Math.round(amount * 4) / 4) : 1;
    amount = poured;
    const d = day(); d.water += poured; d.last = poured; save();
    $('#waterText').textContent = `${glasses(d.water)} today`; $('#waterNum').textContent = d.water; $('#undo').disabled = false;
    btn.textContent = `Added ${part(poured)} glass`;
    // Then the glass empties, ready for the next one.
    drain = setTimeout(() => { amount = 0; btn.textContent = 'Hold to pour'; if (still) requestAnimationFrame(draw); }, ms > 250 ? 1400 : 2000);
    if (still) requestAnimationFrame(draw);
  };
  const start = () => {
    if (held) return;
    clearTimeout(drain); amount = shown = 0; held = performance.now(); btn.textContent = 'Pouring…';
    if (still) requestAnimationFrame(draw);
  };
  btn.addEventListener('pointerdown', e => { if (e.button) return; btn.setPointerCapture(e.pointerId); start(); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) btn.addEventListener(ev, stop);
  btn.addEventListener('contextmenu', e => e.preventDefault());
  // Keyboard: Enter or Space adds one glass.
  btn.addEventListener('click', e => { if (e.detail === 0) { start(); stop(); } });
  requestAnimationFrame(draw);
}

/* ---------- calendar ---------- */
let calMonth = 0, calDay = null;
function calendarCard() {
  const now = new Date(), first = new Date(now.getFullYear(), now.getMonth() + calMonth, 1);
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(), lead = (first.getDay() + 6) % 7;
  const today = dkey(), picked = calDay || (calMonth ? dkey(first) : today);
  const bar = v => `<i><b style="width:${Math.min(1, v) * 100}%"></b></i>`;
  let cells = '<span></span>'.repeat(lead);
  for (let n = 1; n <= count; n++) {
    const k = dkey(new Date(first.getFullYear(), first.getMonth(), n)), d = peek(k);
    cells += `<button data-a="calday" data-v="${k}" class="${k === today ? 'today' : ''}" aria-pressed="${k === picked}" ${k > today ? 'disabled' : ''} aria-label="${n}">${n}${bar(d.water / 8)}${bar(d.workouts.some(w => w.complete) ? 1 : 0)}${bar(Object.values(d.meals).filter(Boolean).length / 5)}</button>`;
  }
  const d = peek(picked), meals = MEALS.filter(m => d.meals[m[0]]).map(m => m[1]), done = d.workouts.filter(w => w.complete);
  const moves = done.flatMap(w => Object.entries(w.reps).map(([id, v]) => `${EX[id].name} ${v}${id === 'plank' ? ' s' : ''}`));
  const [y, m, dd] = picked.split('-').map(Number);
  return `<section class="card"><div class="row"><button class="chip" data-a="month" data-v="-1" aria-label="Previous month">‹</button><h2>${first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</h2><button class="chip" data-a="month" data-v="1" aria-label="Next month" ${calMonth ? '' : 'disabled'}>›</button></div>
    <div class="cal">${DAYS.map(n => `<small class="muted">${n[0]}</small>`).join('')}${cells}</div>
    <small class="muted">Lines in each day, top to bottom: water, workout, food.</small>
    <div class="field"><b>${new Date(y, m - 1, dd).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</b></div>
    <div class="field"><span>Water</span><span class="num">${glasses(d.water)}</span></div>
    <div class="field"><span>Workout</span><span class="num">${done.length ? 'Done' : '–'}</span></div>
    ${moves.length ? `<small class="muted">${moves.join(' · ')}</small>` : ''}
    <div class="field"><span>Food</span><span class="num">${meals.length} of 5 meals</span></div>
    ${meals.length ? `<small class="muted">${meals.join(' · ')}</small>` : ''}</section>`;
}

/* ---------- demo figure ---------- */
// head, shoulder, elbow, wrist, hip, knee, ankle in a 100 x 75 box
const POSE = {
  squat: [[[50,12],[50,24],[57,33],[66,34],[50,45],[50,57],[50,69]], [[57,28],[53,38],[64,42],[75,42],[37,55],[54,55],[50,69]]],
  pushup: [[[62,15],[57,24],[66,30],[76,27],[42,42],[33,55],[24,69]], [[69,22],[65,30],[62,42],[76,29],[47,46],[36,57],[24,69]]],
  bridge: [[[17,63],[27,66],[37,69],[47,69],[50,66],[65,49],[70,69]], [[17,63],[27,66],[37,69],[47,69],[49,50],[66,47],[70,69]]],
  row: [[[68,23],[61,30],[62,42],[63,54],[40,44],[48,56],[44,69]], [[68,23],[61,30],[46,31],[56,42],[40,44],[48,56],[44,69]]],
  plank: [[[76,45],[68,50],[68,65],[80,65],[46,55],[34,60],[20,66]], [[76,44],[68,49],[68,65],[80,65],[46,54],[34,59],[20,66]]]
};
function animate(canvas, id) {
  const x = canvas.getContext('2d'), r = devicePixelRatio || 1, still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  canvas.width = canvas.clientWidth * r; canvas.height = canvas.clientHeight * r;
  const frame = t => {
    if (!canvas.isConnected) return;
    const k = still ? 0.7 : (1 - Math.cos(t / 650)) / 2, W = canvas.width, H = canvas.height, s = Math.min(W / 100, H / 78);
    const p = POSE[id][0].map((a, i) => [(W - 100 * s) / 2 + s * (a[0] + (POSE[id][1][i][0] - a[0]) * k), (H - 78 * s) / 2 + s * (a[1] + (POSE[id][1][i][1] - a[1]) * k)]);
    const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim();
    x.clearRect(0, 0, W, H); x.strokeStyle = x.fillStyle = ink; x.lineCap = x.lineJoin = 'round';
    x.lineWidth = 4.5 * s;
    for (const path of [[1, 4, 5, 6], [1, 2, 3]]) { x.beginPath(); path.forEach((i, n) => n ? x.lineTo(...p[i]) : x.moveTo(...p[i])); x.stroke(); }
    x.beginPath(); x.arc(...p[0], 5 * s, 0, 7); x.fill();
    x.globalAlpha = .25; x.fillRect(W / 2 - 40 * s, (H - 78 * s) / 2 + 72.5 * s, 80 * s, s * .6); x.globalAlpha = 1;
    if (!still) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/* ---------- workout runner ---------- */
let W = null, cam = null, timer = null, wake = null;
const sheet = html => { const r = $('#runner'); r.hidden = false; r.innerHTML = `<div>${html}</div>`; r.scrollTop = 0; };
function closeRunner() { N?.keepScreenOn(false); stopCam(); clearInterval(timer); $('#runner').hidden = true; W = null; wake?.release?.(); wake = null; render(); }
const head = (title) => `<div class="row"><small class="muted">${title}</small><button class="chip" data-a="close">Close</button></div>`;

function startWorkout() {
  W = { steps: [1, 2].flatMap(round => Object.keys(EX).map(id => ({ id, round }))), i: 0, reps: {}, complete: false, practice: false };
  N?.keepScreenOn(true);
  navigator.wakeLock?.request('screen').then(l => wake = l).catch(() => {});
  sheet(`${head('Before you start')}<h1>Warm up, 5 minutes</h1>
    <section class="card"><p>March on the spot · Arm circles · Leg swings · Easy half-squats</p><p class="big num" id="clock">5:00</p></section>
    <p class="muted">Stop if anything hurts. Keep water nearby.</p><button class="btn" data-a="next0">I'm warm</button>`);
  countdown(300, () => say('Warm up done'));
}
function countdown(sec, done) {
  clearInterval(timer);
  const end = Date.now() + sec * 1000;
  timer = setInterval(() => {
    const left = Math.max(0, Math.ceil((end - Date.now()) / 1000)), c = $('#clock');
    if (c) c.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    if (!left) { clearInterval(timer); done(); }
  }, 250);
}
function showStep() {
  N?.keepScreenOn(true);
  stopCam(); clearInterval(timer);
  const s = W.steps[W.i], e = EX[s.id], hold = s.id === 'plank';
  W.count = 0;
  sheet(`${head(W.practice ? 'Practice' : `Round ${s.round} of 2 · move ${W.i % 5 + 1} of 5`)}
    <h1>${e.name}</h1><p class="muted">${e.how}</p>
    <canvas class="demo" id="demo"></canvas>
    <div class="cam" id="camBox" hidden><canvas id="feed"></canvas><div class="cue" id="cue">Starting camera…</div></div>
    <p class="big num" id="count">0</p>
    <p class="center muted">${hold ? `of ${target(s.id)} seconds` : `of ${target(s.id)} reps`}</p>
    <div class="step" style="justify-content:center"><button data-a="count" data-v="-1" aria-label="Subtract">−</button><button data-a="count" data-v="1" aria-label="Add">+</button>${hold ? '<button class="chip" style="width:auto;border-radius:999px;font-size:14px;padding:0 16px" data-a="holdtimer">Start timer</button>' : ''}</div>
    <button class="btn ghost" data-a="cam">Check my form with the camera</button>
    <small class="muted center">${PoseRules.RULES[s.id].tip} Video stays on this phone and is not saved.</small>
    <button class="btn" data-a="done">${W.practice ? 'Finish practice' : 'Done'}</button>`);
  animate($('#demo'), s.id);
}
function setCount(n) { W.count = Math.max(0, n); const c = $('#count'); if (c) c.textContent = Math.floor(W.count); }
function finishStep() {
  const s = W.steps[W.i], n = Math.floor(W.count);
  if (n) { W.reps[s.id] = (W.reps[s.id] || 0) + n; S.best[s.id] = Math.max(S.best[s.id] || 0, n); save(); }
  stopCam(); clearInterval(timer);
  if (W.practice) return closeRunner();
  if (++W.i >= W.steps.length) return finishScreen();
  sheet(`${head('Rest')}<h1 class="center">Breathe</h1><p class="big num" id="clock">1:00</p><p class="center muted">Next: ${EX[W.steps[W.i].id].name}</p><button class="btn" data-a="skip">Skip rest</button>`);
  countdown(60, () => { say('Next: ' + EX[W.steps[W.i].id].name); showStep(); });
}
function finishScreen() {
  sheet(`${head('Finished')}<h1>Nice work.</h1><p class="muted">Did anything hurt?</p>
    <div class="wrap">${['No pain', 'Knee', 'Back', 'Shoulder', 'Wrist', 'Something else'].map(p => `<button class="btn ghost" data-a="pain" data-v="${p}">${p}</button>`).join('')}</div>`);
}
function saveWorkout(pain) {
  const total = Object.values(W.reps).reduce((a, b) => a + b, 0);
  // A workout counts only if real work was logged.
  day().workouts.push({ reps: W.reps, pain: pain === 'No pain' ? '' : pain.toLowerCase(), complete: total > 0 });
  save(); closeRunner();
  toast(!total ? 'No reps logged, so this was not counted.' : pain === 'No pain' ? 'Saved. Eat something with protein.' : 'Saved. Rest it and tell a parent before the next session.');
}

/* ---------- camera form check ---------- */
let poseModel = null, lastSaid = '', lastSaidAt = 0;
function say(text) {
  if (!S.voice) return;
  if (N) return N.speak(text);
  if (!window.speechSynthesis) return;
  speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(text));
}
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error(src)); }; document.head.append(s); });
async function loadPose() {
  if (poseModel) return poseModel;
  if (!window.Pose) await script('vendor/pose.js');
  const p = new window.Pose({ locateFile: f => 'vendor/' + f });
  p.setOptions({ modelComplexity: 0, smoothLandmarks: true, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
  await p.initialize();
  return poseModel = p;
}
async function startCam() {
  if (cam) return;
  const s = W.steps[W.i], box = $('#camBox'), cue = $('#cue');
  box.hidden = false; $('#demo').hidden = true;
  const me = cam = { live: true };
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('nocam');
    me.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
    if (!me.live) return me.stream.getTracks().forEach(t => t.stop());
    const video = document.createElement('video'); video.muted = true; video.playsInline = true; video.srcObject = me.stream; await video.play();
    cue.textContent = 'Loading form check…';
    const model = await loadPose();
    if (!me.live) return;
    const canvas = $('#feed'), x = canvas.getContext('2d'), tr = PoseRules.tracker(s.id);
    const base = W.count; let seenReps = 0;
    model.onResults(res => {
      if (!me.live) return;
      const w = canvas.width = res.image.width, h = canvas.height = res.image.height;
      x.save(); x.translate(w, 0); x.scale(-1, 1); x.drawImage(res.image, 0, 0, w, h);
      const lm = res.poseLandmarks?.map(p => ({ x: p.x * w, y: p.y * h, v: p.visibility ?? 0 }));
      const out = lm ? tr.update(lm, performance.now()) : { visible: false };
      if (lm) drawBody(x, lm, out.fault, w);
      x.restore();
      cue.classList.toggle('bad', !!out.fault);
      cue.textContent = !out.visible ? 'Step back so your whole body is in view' : out.fault ? out.fault.msg : 'Form looks good';
      if (out.fault && (out.fault.msg !== lastSaid || Date.now() - lastSaidAt > 5000)) { say(out.fault.msg); lastSaid = out.fault.msg; lastSaidAt = Date.now(); }
      if (out.visible) {
        const n = s.id === 'plank' ? Math.floor(out.held) : out.reps;
        if (n !== seenReps) { seenReps = n; setCount(base + n); if (s.id !== 'plank') say(String(base + n)); }
      }
    });
    const loop = async () => {
      if (!me.live) return;
      try { await model.send({ image: video }); } catch (e) { cue.textContent = 'Form check stopped. Close and try again.'; return; }
      requestAnimationFrame(loop);
    };
    loop();
  } catch (e) {
    console.error(e);
    cue.textContent = e.name === 'NotAllowedError' ? 'Camera is blocked. Allow it in your browser settings.' :
      e.message === 'nocam' || e.name === 'NotFoundError' ? 'No camera available here. Count with + and −.' :
      'Form check could not load here. Use the installed app.';
  }
}
function drawBody(x, lm, fault, w) {
  const lw = Math.max(3, w / 160), seg = (a, b) => { if (lm[a].v > .5 && lm[b].v > .5) { x.beginPath(); x.moveTo(lm[a].x, lm[a].y); x.lineTo(lm[b].x, lm[b].y); x.stroke(); } };
  x.lineCap = 'round'; x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = lw;
  PoseRules.BONES.forEach(([a, b]) => seg(a, b));
  if (!fault) return;
  x.strokeStyle = 'rgba(255,60,60,.9)'; x.lineWidth = lw * 4; fault.bones.forEach(([a, b]) => seg(a, b));
  x.fillStyle = 'rgba(255,60,60,.55)';
  fault.joints.forEach(i => { if (lm[i].v > .5) { x.beginPath(); x.arc(lm[i].x, lm[i].y, lw * 6, 0, 7); x.fill(); } });
}
function stopCam() {
  if (!cam) return;
  cam.live = false; cam.stream?.getTracks().forEach(t => t.stop()); cam = null;
  window.speechSynthesis?.cancel();
  N?.hush();
}

/* ---------- reminders ---------- */
async function notify(title, body) {
  toast(`${title}: ${body}`);
  if (!S.notify || window.Notification?.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification(title, { body, icon: 'icon-f-192.png', tag: title });
    else new Notification(title, { body, icon: 'icon-f-192.png' });
  } catch (e) { console.warn(e); }
}
function due() {
  const list = MEALS.map(m => [m[0], S.times[m[0]], m[1], 'Time to eat. Do not skip it.', !peek(dkey()).meals[m[0]]]);
  list.push(['workout', S.times.workout, 'Training time', 'Warm up first.', S.workoutDays.includes(todayIdx()) && !peek(dkey()).workouts.some(w => w.complete)]);
  list.push(['bed', S.times.bed, 'Wind down', 'Screens away. Sleep builds strength.', true]);
  for (let h = 9; h <= 19; h += 2) list.push(['water' + h, `${String(h).padStart(2, '0')}:00`, 'Water', 'Have a glass.', peek(dkey()).water < 8]);
  return list;
}
function tick() {
  if (N || !S.notify) return;
  const now = new Date(), mins = now.getHours() * 60 + now.getMinutes(), d = day();
  d.sent ||= {};
  for (const [id, time, title, body, wanted] of due()) {
    const [h, m] = time.split(':').map(Number), late = mins - (h * 60 + m);
    if (wanted && late >= 0 && late <= 10 && !d.sent[id]) { d.sent[id] = 1; save(); notify(title, body); }
  }
}
function calendar() {
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, ''), date = dkey().replace(/-/g, '');
  const BY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
  const ev = (id, title, time, rule) => ['BEGIN:VEVENT', `UID:forge-${id}@forge`, `DTSTAMP:${stamp}`, `DTSTART:${date}T${time.replace(':', '')}00`, 'DURATION:PT20M', `RRULE:${rule}`, `SUMMARY:${title}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${title}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT'];
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Forge//EN',
    ...MEALS.flatMap(m => ev(m[0], 'Forge: ' + m[1], S.times[m[0]], 'FREQ=DAILY')),
    ...(S.workoutDays.length ? ev('workout', 'Forge: Workout', S.times.workout, 'FREQ=WEEKLY;BYDAY=' + S.workoutDays.map(i => BY[i]).join(',')) : []),
    ...ev('bed', 'Forge: Wind down', S.times.bed, 'FREQ=DAILY'), 'END:VCALENDAR'];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar' }));
  a.download = 'forge-reminders.ics'; a.click();
  toast('Open the downloaded file to add the reminders.');
}

/* ---------- actions ---------- */
const ACT = {
  tab: v => { tab = v; render(); scrollTo(0, 0); },
  unwater: () => { const d = day(); d.water = Math.max(0, d.water - (d.last || 0)); d.last = 0; save(); render(); },
  month: v => { calMonth = Math.min(0, calMonth + +v); calDay = null; render(); },
  calday: v => { calDay = v; render(); },
  sleep: v => { const d = day(); d.sleep = Math.max(0, Math.min(14, (d.sleep || (v > 0 ? 7.5 : 8.5)) + +v)); save(); render(); },
  meal: v => { const d = day(); d.meals[v] = !d.meals[v]; save(); render(); },
  diet: v => { S.nonveg = v === '1'; save(); render(); },
  voice: () => { S.voice = !S.voice; save(); render(); },
  wday: v => {
    const i = +v, on = S.workoutDays.includes(i);
    if (!on && S.workoutDays.length >= 3) return toast('3 days is the limit. Remove one first.');
    if (!on && S.workoutDays.some(d => (d - i + 7) % 7 === 1 || (i - d + 7) % 7 === 1)) return toast('Leave a rest day in between.');
    S.workoutDays = on ? S.workoutDays.filter(d => d !== i) : [...S.workoutDays, i].sort(); save(); render();
  },
  start: () => {
    if (peek(dkey()).workouts.some(w => w.complete)) return toast('Done for today. Rest is part of training.');
    startWorkout();
  },
  practice: v => { W = { steps: [{ id: v, round: 1 }], i: 0, reps: {}, practice: true }; showStep(); },
  next0: () => showStep(),
  skip: () => showStep(),
  close: () => closeRunner(),
  count: v => setCount(W.count + +v),
  holdtimer: () => {
    const goal = target('plank'); let n = 0; clearInterval(timer); setCount(0);
    timer = setInterval(() => { setCount(++n); if (n >= goal) { clearInterval(timer); say('Done'); } }, 1000);
  },
  cam: () => startCam(),
  done: () => finishStep(),
  pain: v => saveWorkout(v),
  notify: async () => {
    if (S.notify) S.notify = false;
    else if (N) { N.askNotifications(); S.notify = true; }
    else {
      if (!window.Notification) return toast('This browser has no notifications. Use Add to calendar.');
      if (await Notification.requestPermission() !== 'granted') return toast('Notifications are blocked. Use Add to calendar.');
      S.notify = true;
    }
    save(); render();
  },
  test: () => notify('Forge', 'Notifications are working.'),
  ics: () => calendar(),
  share: async () => {
    const text = 'Forge, this week\n' + summary();
    if (N) return N.share(text);
    try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast('Summary copied'); } }
    catch (e) { if (e.name !== 'AbortError') toast('Sharing is not available here'); }
  }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) ACT[b.dataset.a]?.(b.dataset.v); });
document.addEventListener('change', e => {
  if (e.target.dataset.time && e.target.value) { S.times[e.target.dataset.time] = e.target.value; save(); }
  if (e.target.id === 'name') { S.name = e.target.value.trim(); save(); }
});
$('#themeBtn').addEventListener('click', () => {
  const dark = S.theme ? S.theme === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches;
  S.theme = dark ? 'light' : 'dark'; save(); render();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); if (!W) render(); } });
if (!N && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
render(); tick(); setInterval(tick, 30000);
if (N) syncReminders();
