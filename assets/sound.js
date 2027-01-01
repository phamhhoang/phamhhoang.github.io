/* Soft sounds for Pham's Notebook.
   Off until the visitor switches them on. Every note is made here, in the browser:
   no sound files, no requests, nothing is sent anywhere.
   The choice is kept only until the tab is closed. */
(() => {
  "use strict";
  const button = document.querySelector(".sound");
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!button || !Ctx) return;

  const LEVEL = .25;                      // overall loudness
  const GAP = 90;                         // the least time between two sounds, in milliseconds

  // One calm five-note scale for everything, so that any two sounds fit together.
  const D4 = 293.66, FS4 = 369.99, A4 = 440, B4 = 493.88, D5 = 587.33, E5 = 659.26, FS5 = 739.99, A5 = 880, B5 = 987.77;
  const PARTS = [                         // what answers, how, and with which notes (in the order of the page)
    [".moon", "bell", [D4]],
    [".lan", "note", [A4, B4, FS4]],
    [".water .fl", "note", [D5, E5, FS5, A5, B5]],
    [".scene a", "note", [D5, E5, FS5, A5, B5]],
    [".me a", "note", [A4, B4, D5, E5, FS5, A5]],
    ['.facts a[href^="#"]', "knock", [220, 246.94, 293.66, 329.63, 369.99]],
  ];
  const MENU = [".top nav a", "note", [A4, B4, D5, E5, FS5, A5, B5]];   // only when pressed

  let on = false, ctx = null, out = null, last = -1e9, lastX = null, lastY = null;
  try { on = sessionStorage.getItem("sound") === "on"; } catch { /* storage is blocked: starts off */ }

  // ---------------------------------------------------------------- the instrument
  function build() {
    ctx = new Ctx();
    out = ctx.createGain();
    out.gain.value = LEVEL;
    const soft = ctx.createBiquadFilter();            // nothing sharp
    soft.type = "lowpass"; soft.frequency.value = 3200; soft.Q.value = .4;
    const limit = ctx.createDynamicsCompressor();     // many notes at once stay quiet
    limit.threshold.value = -24; limit.ratio.value = 8; limit.attack.value = .004; limit.release.value = .25;
    const room = ctx.createConvolver(), wet = ctx.createGain();
    const size = Math.floor(ctx.sampleRate * 1.6), echo = ctx.createBuffer(2, size, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {                     // a small warm room: noise that dies away
      const d = echo.getChannelData(c);
      let low = 0;
      for (let i = 0; i < size; i++) {
        low += .22 * ((Math.random() * 2 - 1) - low);
        d[i] = low * Math.pow(1 - i / size, 3.2) * Math.min(1, i / 400);
      }
    }
    room.buffer = echo; wet.gain.value = .5;
    out.connect(soft); soft.connect(limit); soft.connect(room); room.connect(wet); wet.connect(limit);
    limit.connect(ctx.destination);
  }

  const KINDS = {        // [how many times the note, how loud, how long it lasts in seconds]
    note:  { rise: .012, parts: [[1, 1, 1.5], [2, .22, .8], [3, .06, .4]] },
    bell:  { rise: .02,  parts: [[1, 1, 3.2], [2, .3, 2.2], [2.99, .12, 1.3], [4.2, .04, .7]] },
    knock: { rise: .004, parts: [[1, 1.7, .4], [2.4, .5, .16], [4.1, .15, .07]] },
  };
  function sound(kind, hz, loud, side, wait = 0) {
    const t = ctx.currentTime + .01 + wait, k = KINDS[kind];
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
    if (pan.pan) pan.pan.value = side;
    pan.connect(out);
    k.parts.forEach(([times, part, length]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = hz * times;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(loud * part, t + k.rise);
      g.gain.exponentialRampToValueAtTime(.00005, t + k.rise + length);
      o.connect(g); g.connect(pan);
      o.start(t); o.stop(t + k.rise + length + .02);
    });
  }

  // ---------------------------------------------------------------- when it may sound
  const film = () => [...document.querySelectorAll("video")].some(v => !v.paused && !v.muted);
  function awake(then) {                  // a late start is dropped, never played after the moment has passed
    if (!ctx) build();
    const asked = performance.now();
    ctx.resume().then(() => { if (on && performance.now() - asked < 300) then(); }).catch(() => {});
  }
  function answer(target, loud, parts) {
    if (!on || film() || !(target instanceof Element)) return;
    for (const [what, kind, notes] of parts) {
      const el = target.closest(what);
      if (!el) continue;
      const now = performance.now();
      if (now - last < GAP) return;
      last = now;
      const n = [...document.querySelectorAll(what)].indexOf(el), box = el.getBoundingClientRect();
      const side = Math.max(-.4, Math.min(.4, ((box.left + box.width / 2) / innerWidth - .5) * .8));
      awake(() => sound(kind, notes[n % notes.length], loud, side));
      return;
    }
  }

  // The pointer arrives on something. A drawing that moves under a resting pointer stays silent.
  document.addEventListener("pointerover", e => {
    const moved = lastX !== null && (e.screenX !== lastX || e.screenY !== lastY);
    lastX = e.screenX; lastY = e.screenY;
    if (e.pointerType !== "mouse" || !moved || !(e.target instanceof Element)) return;
    const el = e.target.closest("a");
    if (el && !el.contains(e.relatedTarget)) answer(el, .2, PARTS);
  });
  document.addEventListener("pointermove", e => { lastX = e.screenX; lastY = e.screenY; }, { passive: true });
  document.addEventListener("click", e => { if (!button.contains(e.target)) answer(e.target, .3, [...PARTS, MENU]); });
  document.addEventListener("visibilitychange", () => { if (document.hidden && ctx) ctx.suspend().catch(() => {}); });

  // ---------------------------------------------------------------- the switch
  const show = () => { button.querySelector("span").textContent = on ? button.dataset.on || "Sound on" : button.dataset.off || "Sound off"; button.classList.toggle("is-on", on); };
  button.addEventListener("click", () => {
    on = !on;
    try { sessionStorage.setItem("sound", on ? "on" : "off"); } catch { /* not kept */ }
    show();
    if (on) awake(() => { out.gain.cancelScheduledValues(ctx.currentTime); out.gain.value = LEVEL; [D4, A4, D5].forEach((hz, i) => sound("note", hz, .24, 0, i * .16)); });
    else if (ctx) out.gain.setTargetAtTime(0, ctx.currentTime, .06);
  });
  addEventListener("pageshow", e => {     // back button: the switch shows the last choice
    if (e.persisted) { try { on = sessionStorage.getItem("sound") === "on"; } catch { /* as it was */ } if (out) out.gain.value = on ? LEVEL : 0; show(); }
  });
  show();
  button.hidden = false;
})();
