// Form rules. Input: 33 pose landmarks in pixels [{x,y,v}]. No camera or DOM code here.
(function (root) {
  const ang = (a, b, c) => {
    const d = Math.abs(Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x)) * 180 / Math.PI;
    return d > 180 ? 360 - d : d;
  };
  const fromVertical = (top, bottom) => Math.atan2(Math.abs(top.x - bottom.x), bottom.y - top.y) * 180 / Math.PI;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const L = { sh: 11, el: 13, wr: 15, hip: 23, kn: 25, an: 27 };
  const seen = p => p && p.v > 0.5;

  // Pick the side of the body the camera sees best.
  function side(lm, need) {
    const score = o => need.reduce((s, k) => s + lm[L[k] + o].v, 0);
    const o = score(0) >= score(1) ? 0 : 1;
    const j = {};
    for (const k of need) j[k] = lm[L[k] + o];
    j.o = o;
    return need.every(k => seen(j[k])) ? j : null;
  }
  const ids = (o, ...k) => k.map(n => L[n] + o);
  const bothIds = (...k) => k.flatMap(n => [L[n], L[n] + 1]);

  const RULES = {
    squat: {
      tip: 'Stand side-on for depth and back. Face the camera for knees.',
      check(lm) {
        const front = seen(lm[11]) && seen(lm[12]) && seen(lm[23]) &&
          Math.abs(lm[11].x - lm[12].x) / dist(lm[11], lm[23]) > 0.45;
        const j = side(lm, ['sh', 'hip', 'kn', 'an']);
        if (!j) return null;
        const faults = [];
        if (front) {
          const ok = [25, 26, 27, 28].every(i => seen(lm[i]));
          // Depth from the front: how far hips have dropped toward knee height.
          const drop = (j.kn.y - j.hip.y) / Math.max(1, j.an.y - j.kn.y);
          if (ok && drop < 0.75 && Math.abs(lm[25].x - lm[26].x) < 0.8 * Math.abs(lm[27].x - lm[28].x))
            faults.push({ msg: 'Push your knees out over your toes', joints: [25, 26], bones: [[23, 25], [25, 27], [24, 26], [26, 28]] });
          return { phase: drop < 0.45 ? 'down' : drop > 0.8 ? 'up' : 'mid', faults };
        }
        const knee = ang(j.hip, j.kn, j.an);
        if (fromVertical(j.sh, j.hip) > 55)
          faults.push({ msg: 'Keep your chest up', joints: ids(j.o, 'sh', 'hip'), bones: [ids(j.o, 'sh', 'hip')] });
        return { phase: knee < 110 ? 'down' : knee > 155 ? 'up' : 'mid', faults };
      }
    },
    pushup: {
      tip: 'Stand side-on to the camera, whole body in view.',
      check(lm) {
        const j = side(lm, ['sh', 'el', 'wr', 'hip', 'an']);
        if (!j) return null;
        const faults = [];
        if (ang(j.sh, j.hip, j.an) < 155)
          faults.push({ msg: 'Keep a straight line from shoulders to heels', joints: ids(j.o, 'hip'), bones: [ids(j.o, 'sh', 'hip'), ids(j.o, 'hip', 'an')] });
        const e = ang(j.sh, j.el, j.wr);
        return { phase: e < 110 ? 'down' : e > 150 ? 'up' : 'mid', faults };
      }
    },
    bridge: {
      tip: 'Lie side-on to the camera, knees bent.',
      check(lm) {
        const j = side(lm, ['sh', 'hip', 'kn', 'an']);
        if (!j) return null;
        const hip = ang(j.sh, j.hip, j.kn), faults = [];
        if (ang(j.hip, j.kn, j.an) > 135)
          faults.push({ msg: 'Bring your heels closer to your hips', joints: ids(j.o, 'kn', 'an'), bones: [ids(j.o, 'kn', 'an')] });
        // A rep counts at the top; lowering the hips readies the next one.
        return { phase: hip > 155 ? 'down' : hip < 140 ? 'up' : 'mid', faults };
      }
    },
    row: {
      tip: 'Stand side-on, bend at the hips, pull the backpack to your ribs.',
      check(lm) {
        const j = side(lm, ['sh', 'el', 'wr', 'hip']);
        if (!j) return null;
        const lean = fromVertical(j.sh, j.hip), faults = [];
        if (lean < 25 || j.sh.y > j.hip.y + 10 || lean > 80)
          faults.push({ msg: lean < 25 ? 'Hinge forward at your hips' : 'Lift your chest a little', joints: ids(j.o, 'sh', 'hip'), bones: [ids(j.o, 'sh', 'hip')] });
        const e = ang(j.sh, j.el, j.wr);
        return { phase: e < 100 ? 'down' : e > 145 ? 'up' : 'mid', faults };
      }
    },
    plank: {
      hold: true,
      tip: 'Lie side-on to the camera, whole body in view.',
      check(lm) {
        const j = side(lm, ['sh', 'hip', 'an']);
        if (!j) return null;
        const faults = [];
        const flat = fromVertical(j.sh, j.an) > 55;
        if (!flat) faults.push({ msg: 'Get into the plank position', joints: ids(j.o, 'sh'), bones: [] });
        else if (ang(j.sh, j.hip, j.an) < 160) {
          const t = (j.hip.x - j.sh.x) / ((j.an.x - j.sh.x) || 1);
          const low = j.hip.y > j.sh.y + t * (j.an.y - j.sh.y);
          faults.push({ msg: low ? 'Lift your hips' : 'Lower your hips', joints: ids(j.o, 'hip'), bones: [ids(j.o, 'sh', 'hip'), ids(j.o, 'hip', 'an')] });
        }
        return { phase: 'mid', faults };
      }
    }
  };

  // Counts a rep on down -> up, and only shows a fault that has lasted a moment.
  function tracker(name) {
    const rule = RULES[name];
    let down = false, dirty = false, pending = null, since = 0, held = 0, last = 0, reps = 0, clean = 0;
    return {
      update(lm, t) {
        const r = rule.check(lm);
        const dt = last ? Math.min(0.25, (t - last) / 1000) : 0;
        last = t;
        if (!r) { pending = null; return { visible: false, reps, clean, held, fault: null }; }
        const f = r.faults[0] || null;
        if (!f) pending = null;
        else if (!pending || pending !== f.msg) { pending = f.msg; since = t; }
        const fault = f && t - since >= 350 ? f : null;
        if (rule.hold) { if (!f) held += dt; }
        else {
          if (r.phase === 'down') down = true;
          if (fault && down) dirty = true;
          if (r.phase === 'up' && down) { reps++; if (!dirty) clean++; down = false; dirty = false; }
        }
        return { visible: true, reps, clean, held, fault };
      }
    };
  }
  root.PoseRules = { RULES, tracker, BONES: [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28]] };
  if (typeof module !== 'undefined') module.exports = root.PoseRules;
})(typeof window !== 'undefined' ? window : globalThis);
