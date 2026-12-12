'use strict';
// Sleep Mode: a bedside alarm that runs while this screen stays open.
(function () {
  const audio = new Audio();
  audio.loop = true;
  let timer = null, lock = null, songURL = null, toneURL = null;

  /* ----- sounds ----- */
  function wav(seconds, sample) {
    const rate = 22050, n = Math.floor(rate * seconds), b = new DataView(new ArrayBuffer(44 + n * 2));
    const text = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
    text(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); text(8, 'WAVEfmt '); b.setUint32(16, 16, true);
    b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true);
    b.setUint16(32, 2, true); b.setUint16(34, 16, true); text(36, 'data'); b.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample(i / rate))) * 32767, true);
    return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
  }
  const silence = wav(2, () => 0);
  // An original rising tune, bright enough to wake up to.
  function tune() {
    if (toneURL) return toneURL;
    const notes = [523.25, 659.25, 783.99, 1046.5, 880, 783.99, 659.25, 783.99, 587.33, 739.99, 880, 1174.66, 987.77, 880, 739.99, 880];
    return toneURL = wav(notes.length * 0.32 + 0.8, t => {
      let v = 0;
      notes.forEach((f, i) => {
        const d = t - i * 0.32;
        if (d >= 0 && d < 1) v += Math.min(1, d * 60) * Math.exp(-4 * d) * (Math.sin(2 * Math.PI * f * d) + 0.3 * Math.sin(4 * Math.PI * f * d));
      });
      return v * 0.45;
    });
  }
  const db = () => new Promise((ok, no) => {
    const r = indexedDB.open('forge', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  async function putSong(file) {
    const d = await db();
    await new Promise((ok, no) => { const t = d.transaction('files', 'readwrite'); t.objectStore('files').put(file, 'song'); t.oncomplete = ok; t.onerror = () => no(t.error); });
  }
  async function loadSong() {
    try {
      const d = await db();
      const f = await new Promise(ok => { const r = d.transaction('files').objectStore('files').get('song'); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); });
      if (songURL) URL.revokeObjectURL(songURL);
      songURL = f ? URL.createObjectURL(f) : null;
    } catch (e) { songURL = null; }
  }
  const alarmSrc = () => S.alarmSong && songURL ? songURL : tune();
  const play = src => { audio.src = src; return audio.play(); };

  /* ----- screens ----- */
  const el = () => document.querySelector('#night');
  const show = html => { el().hidden = false; el().innerHTML = `<div>${html}</div>`; };
  const clock = d => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const keepAwake = () => navigator.wakeLock?.request('screen').then(l => lock = l).catch(() => {});

  function nativeSetup() {
    show(`<div class="row"><small>Sleep Mode</small><button class="chip" data-n="close">Close</button></div>
      <h1>When should I wake you?</h1>
      <input type="time" id="wakeAt" value="${S.wake || '06:30'}" aria-label="Wake-up time">
      <p>Alarm sound: <b id="songName">${S.alarmSong ? esc(S.alarmSong) : "Phone's alarm sound"}</b></p>
      <div class="wrap"><button class="chip" data-n="nsong">Choose a song</button><button class="chip" data-n="tune">Use phone alarm sound</button></div>
      ${N.canSilence() ? '<p>The phone goes silent until you wake. The alarm still rings.</p>' : '<button class="chip" data-n="quiet">Allow Forge to silence the phone</button>'}
      ${N.canShowAlarm() ? '' : '<button class="chip" data-n="screen">Allow the alarm to show on the lock screen</button>'}
      <ul><li>Turn the alarm volume up.</li><li>Plug in the charger.</li><li>You can lock the phone.</li></ul>
      <button class="btn" data-n="start">Start Sleep Mode</button>`);
  }
  window.onSong = name => { S.alarmSong = name.slice(0, 60); save(); const e = document.querySelector('#songName'); if (e) e.textContent = S.alarmSong; };
  // Picks up anything that happened on the native side while the screen was away.
  window.onResumeApp = () => {
    const [date, hours] = N.takeSleep().split('|');
    if (hours) { day(date).sleep = +hours; save(); toast(`${+hours} hours in bed saved.`); }
    const wake = N.wakeAt();
    if (S.night && !wake) { delete S.night; save(); clearInterval(timer); el().hidden = true; }
    else if (wake && !S.night) { S.night = { start: Date.now(), wake }; save(); }
    if (S.night) sleeping();
    else if (!el().hidden && document.querySelector('[data-n=start]')) nativeSetup();
    if (!W) render();
  };
  function setup() {
    if (N) { N.askNotifications(); return nativeSetup(); }
    show(`<div class="row"><small>Sleep Mode</small><button class="chip" data-n="close">Close</button></div>
      <h1>When should I wake you?</h1>
      <input type="time" id="wakeAt" value="${S.wake || '06:30'}" aria-label="Wake-up time">
      <p>Alarm sound: <b id="songName">${S.alarmSong ? esc(S.alarmSong) : 'Forge tune'}</b></p>
      <div class="wrap"><label class="chip">Choose a song<input type="file" id="song" accept="audio/*" hidden></label>
        <button class="chip" data-n="tune">Use Forge tune</button><button class="chip" data-n="hear">Hear it</button></div>
      <ul><li>Turn on Do Not Disturb on the phone.</li><li>Plug in the charger.</li><li>Leave this screen open. Do not lock the phone or switch apps.</li><li>Turn the volume up.</li></ul>
      <p><b>Also set the phone's own alarm as a backup.</b></p>
      <button class="btn" data-n="start">Start Sleep Mode</button>`);
    loadSong();
  }
  function sleeping() {
    const n = S.night;
    show(`<div class="night-mid"><p class="night-clock" id="now">${clock(new Date())}</p><p>Alarm at ${clock(new Date(n.wake))}</p>
      ${N ? '<p>You can lock the phone now.</p>' : ''}<p id="resume" hidden><button class="chip" data-n="resume">Tap to turn the alarm sound back on</button></p></div>
      <button class="chip" data-n="up">I'm up</button>`);
    clearInterval(timer);
    timer = setInterval(() => {
      const c = document.querySelector('#now'); if (c) c.textContent = clock(new Date());
      if (!N && Date.now() >= n.wake) ring();
    }, 1000);
  }
  function ring() {
    clearInterval(timer);
    show(`<div class="night-mid"><p class="night-clock">${clock(new Date())}</p><h1>Good morning${S.name ? ', ' + esc(S.name) : ''}.</h1>
      <p id="resume" hidden><button class="chip" data-n="resume">Tap for sound</button></p></div>
      <div class="slide"><span>Slide to wake up</span><input type="range" id="slide" min="0" max="100" value="0" aria-label="Slide to wake up"></div>`);
    el().classList.add('ringing');
    play(alarmSrc()).catch(() => { document.querySelector('#resume').hidden = false; });
    navigator.vibrate?.([500, 300, 500, 300, 500]);
    notify('Wake up', 'Open Forge and slide to stop the alarm.');
  }
  function end(record) {
    if (N) { N.stopSleep(); return window.onResumeApp(); }
    clearInterval(timer); audio.pause(); lock?.release?.(); lock = null;
    const n = S.night;
    if (record && n) {
      // Time in bed, counted up to the alarm, to the nearest half hour.
      const hours = Math.round((Math.min(Date.now(), n.wake) - n.start) / 1800000) / 2;
      if (hours >= 1) { day().sleep = Math.min(14, hours); toast(`${day().sleep} hours in bed saved.`); }
    }
    delete S.night; save();
    el().hidden = true; el().classList.remove('ringing'); render();
  }
  function start() {
    const v = document.querySelector('#wakeAt').value;
    if (!v) return toast('Pick a wake-up time first.');
    const [h, m] = v.split(':').map(Number), wake = new Date();
    wake.setHours(h, m, 0, 0);
    if (wake <= Date.now()) wake.setDate(wake.getDate() + 1);
    S.wake = v; S.night = { start: Date.now(), wake: wake.getTime() }; save();
    if (N) {
      if (!N.startSleep(wake.getTime())) { delete S.night; save(); return toast('Allow alarms for Forge in phone settings, then try again.'); }
      return sleeping();
    }
    // Playing silence from this tap lets the alarm start by itself later.
    play(silence).catch(() => toast('Sound is blocked. Use the phone alarm.'));
    keepAwake(); sleeping();
  }

  document.addEventListener('click', e => {
    if (e.target.closest('[data-a=sleepmode]')) return setup();
    const a = e.target.closest('[data-n]')?.dataset.n;
    if (a === 'close') { audio.pause(); el().hidden = true; }
    if (a === 'start') start();
    if (a === 'hear') { if (audio.paused) play(alarmSrc()).catch(() => toast('Could not play that sound.')); else audio.pause(); }
    if (a === 'tune') { S.alarmSong = ''; save(); audio.pause(); N?.defaultSound(); document.querySelector('#songName').textContent = N ? "Phone's alarm sound" : 'Forge tune'; }
    if (a === 'nsong') N.pickSong();
    if (a === 'quiet') N.allowSilence();
    if (a === 'screen') N.allowAlarmScreen();
    if (a === 'resume') { play(Date.now() >= S.night.wake ? alarmSrc() : silence); keepAwake(); document.querySelector('#resume').hidden = true; }
    if (a === 'up') end(true);
  });
  document.addEventListener('change', async e => {
    if (e.target.id === 'song' && e.target.files[0]) {
      const f = e.target.files[0];
      try { await putSong(f); await loadSong(); S.alarmSong = f.name.slice(0, 60); save(); document.querySelector('#songName').textContent = S.alarmSong; }
      catch (err) { toast('Could not save that song. The Forge tune will play.'); }
    }
    if (e.target.id === 'slide') { if (+e.target.value >= 95) end(true); else e.target.value = 0; }
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.night) keepAwake(); });

  // Reopened during the night: put the alarm screen back.
  if (N) return window.onResumeApp();
  loadSong().then(() => {
    if (!S.night) return;
    if (Date.now() - S.night.wake > 3 * 3600000) return end(false);
    sleeping(); keepAwake();
    document.querySelector('#resume').hidden = false;
  });
})();
