{
  const $ = id => document.getElementById(id);
  const root = document.documentElement;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  const names = ["Start", ...STOPS.map(s => s.short), "City"];
  $("map").innerHTML = names.map((n, i) => `<a href="#${i === 0 ? "start" : i === names.length - 1 ? "city" : "stop-" + i}">${n}</a>`).join("");

  /* ---------- scroll position to position on the line ---------- */
  /* Each game has two marks: its introduction, then its details. */
  const secs = [...document.querySelectorAll(".stop")];
  let marks = [], markKinds = [], tops = [], lineEnd = 0;
  const measure = () => {
    marks = [0]; markKinds = ["start"]; tops = [];
    secs.forEach((s, i) => {
      const top = s.getBoundingClientRect().top + scrollY, room = s.offsetHeight - innerHeight; tops.push([top, room]); if (!i) marks[0] = top;
      if (!i) return;
      if (s.classList.contains("fly")) { marks.push(top + room * 0.12, top + room * 0.5, top + room * 0.86); markKinds.push("title", "air", "info"); } else if (s.classList.contains("game")) { marks.push(top + room * 0.16, top + room * 0.78); markKinds.push("title", "info"); } else { marks.push(top + room / 2); markKinds.push("city"); }
    });
    lineEnd = $("games").getBoundingClientRect().top + scrollY;
  };
  const FLY = STOPS.findIndex(s => s.fly) + 1, markOf = i => i === 0 ? 0 : i === secs.length - 1 ? marks[marks.length - 1] : marks[i * 2 + (i >= FLY ? 1 : 0)];
  const stopOf = m => { m = Math.round(m); return m > FLY * 2 - 1 ? Math.min(secs.length - 1, Math.ceil((m - 1) / 2)) : Math.ceil(m / 2); };
  const stageOf = y => secs.forEach((s, i) => { if (!s.classList.contains("game")) return; const [top, room] = tops[i], p = (y - top) / room, fly = i === FLY, k = p > -0.2 && p < (fly ? 0.26 : 0.42) ? "intro" : fly && p >= 0.36 && p < 0.62 ? "air" : p >= (fly ? 0.72 : 0.52) && p < 1.25 ? "info" : ""; if (s.dataset.stage !== k) s.dataset.stage = k; });  const ease = v => { v = Math.min(1, Math.max(0, (v - 0.2) / 0.6)); return v * v * (3 - 2 * v); };
  const where = y => {
    let i = 0; while (i < marks.length - 2 && y >= marks[i + 1]) i++;
    return i + ease((y - marks[i]) / (marks[i + 1] - marks[i]));
  };
  const goTo = y => scrollTo({ top: y, behavior: calm.matches ? "auto" : "smooth" });
  document.addEventListener("click", e => {
    const a = e.target.closest('a[href^="#"]'); if (!a) return;
    const t = document.querySelector(a.getAttribute("href")); if (!t) return;
    e.preventDefault(); measure();
    const i = secs.indexOf(t);
    if (!going) goTo(i >= 0 ? markOf(i) : t.getBoundingClientRect().top + scrollY - 60);
    else if (i < 0) { if (locked) browse(); if (t.id === "games") goTo(lineEnd - 30); else scrollTo(0, t.getBoundingClientRect().top + scrollY - 60); }
    else { stay = resume = false; const jump = !locked; ride(false); still = null; parked = false; lock(); parked = false; if (jump) scrollTo(0, markOf(i)); else goTo(markOf(i)); }
    if (a.classList.contains("skip")) { t.tabIndex = -1; t.focus({ preventScroll: true }); }
  });
  /* ---------- the train drives itself: it pulls out, runs to the next stop, waits there, and pulls out again ---------- */
  /* During the ride, scrolling never moves the train. Scrolling down slides the games list and the rest of the page over the ride, */
  /* which stops there; scrolling back up to the top shows it again, and it carries on from the same spot. At the city the page opens up, */
  /* and everything above the city is tucked away, so scrolling reaches the games list and the rest but never the ride. */
  /* Without 3D, or with animations turned off, none of this applies and the page scrolls normally. */
  const RUN = { title: 8, air: 5, info: 5, city: 8 }, STAY = 1.2, REST = 3.5; /* seconds: driving to each mark, waiting at each stop, and before setting off after a menu jump */
  let at = 0, auto = false, leg = null, put = null, going = false, parked = false, locked = false, ready = false, idle = 0, seen = 0, held = null; /* held: where the ride is while the visitor looks through the games */
  let still = null, resume = false; /* still: exactly where the train was stopped. resume: it was running when the visitor scrolled down */
  const spot = () => held ? held.y : scrollY, part = y => { let i = 0; while (i < marks.length - 2 && y >= marks[i + 1]) i++; return [i, (y - marks[i]) / (marks[i + 1] - marks[i])]; }, px = ([i, f]) => marks[i] + (marks[i + 1] - marks[i]) * f;
  const lever = $("drive"), ride = v => { still = v ? null : auto && put !== null ? { y: spot(), at } : still; auto = v; leg = put = null; if (film && !v) film.pause(); idle = 0; lever.classList.toggle("on", v); lever.lastElementChild.textContent = v ? "Stop train" : "Start train"; };
  const nextMark = () => marks.findIndex((m, i) => m > spot() + 8 && (markKinds[i] === "info" || markKinds[i] === "city")); /* it rolls past the titles without stopping */
  const main = document.querySelector("main"), tuck = n => { main.style.marginTop = n ? -n + "px" : ""; measure(); };
  const lock = () => { if (locked) return; locked = true; leave(); root.classList.add("riding"); const y = scrollY, n = -parseFloat(main.style.marginTop || 0); tuck(0); scrollTo(0, y + n); };
  const unlock = () => { if (!locked) return; locked = false; root.classList.remove("riding"); const y = scrollY; tuck(0); const n = Math.floor(held ? lineEnd - innerHeight : marks[marks.length - 1]); tuck(n); scrollTo(0, Math.max(0, y - n)); };
  const leave = () => { if (!held) return; secs.forEach(q => q.classList.remove("here")); root.classList.remove("browsing"); held = null; };
  const browse = () => { measure(); const p = part(scrollY); resume = auto; ride(false); held = { y: 0, left: false }; root.classList.add("browsing"); unlock(); held.y = px(p); put = null; if (still) still.y = held.y; here(); scrollTo(0, 0); };
  const back = () => { const p = part(held.y); lock(); scrollTo(0, px(p)); put = null; seen = scrollY; stay = true; if (still) still.y = scrollY; if (resume && !parked) ride(true); resume = false; };
  /* keep the sign of the stop the train is at on screen behind the list */
  const here = () => { let k = 0; tops.forEach((q, i) => { if (held.y >= q[0] - innerHeight / 2) k = i; }); secs.forEach((q, i) => q.classList.toggle("here", i === k)); };
  const down = () => { browse(); goTo(lineEnd - 30); };
  /* the end of the line: a few moments after the train arrives, the page glides down to the games by itself. */
  /* Any scroll, tap, click or key press before or during that cancels it, and so does scrolling back up to look at the city. */
  const GLIDE = 1.6; let next = null, stay = false; /* next: the glide that is due. stay: the visitor came back up to the city */
  const arrive = wait => { unlock(); next = { wait, t: 0, y: scrollY }; };
  const onward = dt => {
    if (!next) return; if (!going || locked || held || auto) { next = null; return; }
    if (document.hidden) return; next.t += dt;
    if (next.t < next.wait) { if (Math.abs(scrollY - next.y) > 20) next = null; return; }
    if (!next.go) { measure(); next.go = true; next.y = scrollY; }
    const k = Math.min(1, (next.t - next.wait) / GLIDE); scrollTo(0, next.y + (lineEnd - 30 - next.y) * (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(2 - 2 * k, 3) / 2)); if (k === 1) next = null;
  };
  for (const n of ["wheel", "touchstart", "pointerdown", "keydown"]) addEventListener(n, () => { next = null; }, { passive: true });
  let pull = 0, pulled = 0, finger = null;
  addEventListener("wheel", e => {
    if (!going || e.ctrlKey) return; const t = performance.now(); if (t - pulled > 300) pull = 0; pulled = t; pull += e.deltaY * (e.deltaMode ? 30 : 1);
    if (locked && pull > 30) { pull = 0; down(); } else if (held && scrollY < 2 && pull < -30) { pull = 0; back(); }
  }, { passive: true });
  addEventListener("touchstart", e => { finger = e.touches.length === 1 && !e.target.closest("#cab") ? e.touches[0].clientY : null; }, { passive: true });
  addEventListener("touchmove", e => {
    if (!going || finger === null || e.touches.length > 1) return; const d = finger - e.touches[0].clientY;
    if (locked && d > 36) { finger = null; down(); } else if (held && scrollY < 2 && d < -36) { finger = null; back(); }
  }, { passive: true });
  addEventListener("keydown", e => {
    if (!going || e.ctrlKey || e.metaKey || e.altKey || (e.key === " " && e.target.closest("a, button, input"))) return;
    if (locked && ["ArrowDown", "PageDown", "End", " "].includes(e.key)) { e.preventDefault(); down(); } else if (held && scrollY < 2 && ["ArrowUp", "PageUp", "Home"].includes(e.key)) back();
  });
  lever.addEventListener("click", () => {
    if (auto) { parked = true; return ride(false); }
    parked = false; if (held) back(); else if (going && !locked) { lock(); scrollTo(0, 0); } measure(); ride(true); if (film) screen(0);
  });
  /* pull away gently, hold a steady speed, brake gently (0 to 1) */
  const run = k => { const a = 0.14, b = 0.18, v = 1 / (1 - (a + b) / 2); return k < a ? v * k * k / (2 * a) : k > 1 - b ? 1 - v * (1 - k) * (1 - k) / (2 * b) : v * (k - a / 2); };
  /* ---------- the film: the same ride, recorded. FILM.at lists where the train is, five times a second ---------- */
  let film = null, tall = false;
  const upright = () => innerHeight > innerWidth, atOf = t => { const a = FILM.at, k = Math.min(a.length - 1, Math.max(0, t * 5)), i = Math.min(a.length - 2, Math.floor(k)); return a[i] + (a[i + 1] - a[i]) * (k - i); };
  const timeOf = v => { const a = FILM.at; let i = 0; while (i < a.length - 1 && a[i + 1] < v) i++; const d = a[i + 1] - a[i]; return i >= a.length - 1 ? (a.length - 1) / 5 : (i + (d > 0 ? Math.min(1, Math.max(0, (v - a[i]) / d)) : 0)) / 5; };
  const place = () => { if (marks.length < 2) measure(); const [i, f] = part(spot()); return i + Math.min(1, Math.max(0, f)); };
  const cue = v => { if (Math.abs(atOf(film.currentTime) - v) > 0.03) film.currentTime = timeOf(v); };
  /* resolves once the picture at that point of the ride can be shown */
  const project = v => new Promise((ok, no) => {
    const el = document.createElement("video"), name = "film-" + ((tall = upright()) ? "tall" : "wide") + ".mp4"; el.className = "film"; el.muted = el.playsInline = true; el.setAttribute("muted", ""); el.setAttribute("playsinline", ""); el.preload = "auto"; el.disablePictureInPicture = true; el.setAttribute("aria-hidden", "true"); el.tabIndex = -1;
    el.onloadedmetadata = () => { el.currentTime = Math.max(0.01, timeOf(v)); }; el.onseeked = () => { el.onseeked = null; el.classList.add("ready"); ok(el); }; el.onerror = () => { el.remove(); no(new Error("Film missing")); };
    const packed = window.PACK && PACK[name]; if (packed) fetch(packed).then(r => r.blob()).then(b => { el.src = URL.createObjectURL(b); }, no); else el.src = name;
    $("world").after(el); el.load();
  });
  const screen = dt => {
    if (film.paused && !film.wait) { cue(place()); film.wait = true; film.play().then(() => { film.wait = false; }, () => { film.wait = false; if (film && auto) { ride(false); parked = true; addEventListener("click", () => { if (film && !auto && parked) { parked = false; ride(true); screen(0); } }, { once: true }); } }); } /* phones saving battery only allow it after a tap: any tap will do */
    if (film.seeking || film.paused) return;
    at = atOf(film.currentTime); const i = Math.min(marks.length - 2, Math.floor(at)); put = marks[i] + (marks[i + 1] - marks[i]) * (at - i); if (held) held.y = put; else scrollTo(0, put);
    if (at > marks.length - 1.002) { ride(false); if (going && !held) arrive(5); }
  };
  const drive = dt => {
    if (film) return screen(dt);
    if (!held && put !== null && Math.abs(scrollY - put) > 40) { if (!going) return ride(false); scrollTo(0, put); } /* nothing but the ride itself moves the train */
    if (!leg) {
      const to = nextMark(); if (to < 1) return ride(false);
      let i = to - 1; while (i > 0 && marks[i] > spot() + 8) i--;
      const f = Math.min(1, Math.max(0, (spot() - marks[i]) / (marks[i + 1] - marks[i]))), parts = [];
      for (let m = i; m < to; m++) parts.push([m, m === i ? f : 0, RUN[markKinds[m + 1]] * (m === i ? 1 - f : 1)]);
      leg = { parts, t: 0, time: Math.max(0.5, parts.reduce((n, q) => n + q[2], 0)) };
    }
    leg.t += dt;
    if (!leg.done) {
      const k = Math.min(1, leg.t / leg.time); let left = run(k) * leg.time, n = 0;
      while (n < leg.parts.length - 1 && left > leg.parts[n][2]) left -= leg.parts[n++][2];
      const [m, f, d] = leg.parts[n], v = d ? Math.min(1, f + (1 - f) * left / d) : 1;
      at = m + v; put = marks[m] + (marks[m + 1] - marks[m]) * v; if (held) held.y = put; else scrollTo(0, put); leg.done = k === 1;
    }
    if (leg.done && nextMark() < 0) { ride(false); if (going && !held) arrive(5); return; }
    if (leg.t > leg.time + STAY) leg = null;
  };
  const coast = (dt, y) => {
    if (Math.abs(y - seen) > 1) idle = Math.min(idle, 0); seen = y;
    if (!going || !ready || !locked || parked || document.hidden) return;
    if ((idle += dt) > REST) { measure(); if (nextMark() > 0) ride(true); else if (!held) { if (stay) unlock(); else arrive(1.5); } } /* 1.5: it has already stood at the city for REST */
  };

  /* browsers do not load 3D files when the page is opened straight from a folder */
  if (location.protocol === "file:" && !window.PACK) document.body.insertAdjacentHTML("beforeend", '<p class="local">The train, planes and cars cannot load when this file is opened from a folder. Open PREVIEW.html instead, or view the site online.</p>');

  /* ---------- run ---------- */
  if (!calm.matches && "scrollRestoration" in history) history.scrollRestoration = "manual";
  let world = null;
  const start = preparing => {
    const note = v => { try { v ? localStorage.setItem("ia-3d-try", Date.now()) : localStorage.removeItem("ia-3d-try"); } catch (e) { /* storage is blocked */ } };
    let moving = false, opened = false;
    /* the page is open: hold it on the ride. The train sets off once the scene is ready. */
    const begin = () => {
      if (going || !opened || calm.matches || document.body.classList.contains("nogl")) return;
      measure(); seen = scrollY; idle = 0; going = true; locked = true; root.classList.add("riding"); if (scrollY > marks[marks.length - 1] + 20) unlock();
    };
    /* neither the live scene nor the film can be shown: an ordinary page over a still picture */
    const plainPage = () => { if (going) { ride(false); leave(); going = locked = false; root.classList.remove("riding"); tuck(0); } document.body.classList.add("nogl"); document.body.classList.remove("gl"); measure(); };
    /* change over to the film, at the point the ride has reached */
    const toFilm = async why => {
      if (film || moving) return; if (!window.FILM || calm.matches) { if (!world) plainPage(); return; } moving = true;
      if (why === "too slow" || why === "slow start") try { localStorage.setItem("ia-3d-slow", Date.now()); } catch (e) { /* storage is blocked */ }
      try {
        const el = await project(place()); film = el; if (auto) { leg = put = null; cue(place()); }
        const old = world; world = null; note(false); document.body.classList.add("gl"); document.body.classList.remove("nogl"); begin();
        if (old) setTimeout(() => { $("world").style.display = "none"; old.stop(); }, 700); /* hand the memory back */
      } catch (e) { console.warn(e.message, why); if (!world) plainPage(); } moving = false;
    };
    $("world").addEventListener("webglcontextlost", e => { if (!world) return; e.preventDefault(); toFilm("graphics lost"); });
    (window.introOpen || Promise.resolve()).then(() => { opened = true; begin(); });
    const load = async () => {
      const later = ms => new Promise(r => setTimeout(r, ms)), step = window.introStep || (() => 0), poll = setInterval(() => step(0.1 + (world ? world.progress() : 0) * 0.8), 150); /* the last tenth is getting the graphics card ready */
      const prep = await preparing;
      if (!FILMONLY) { note(true); addEventListener("pagehide", () => note(false)); /* still set on the next visit only if the browser crashed */ try { world = await createWorld($("world"), prep); } catch (err) { console.warn("3D scene unavailable:", err); note(false); } }
      const set = world ? Promise.all([world.first(), world.compile().catch(() => 0).then(() => { built = true; })]).then(() => { step(0.9); return later(160); }) : toFilm("not suited to live 3D"); /* once built, the first frames are drawn out of sight */
      /* this device is taking very long to prepare its graphics programs: show the film */
      const slow = later(11000).then(() => world && !built ? toFilm("slow start") : later(1500));
      await Promise.race([set, slow]); clearInterval(poll); if (window.introDone) introDone();
      if (document.body.classList.contains("nogl")) return;
      $("world").classList.add("ready"); root.classList.add("ready"); setTimeout(() => $("poster").remove(), 1200);
      ready = true; lever.disabled = false; if (!auto) ride(false); idle = REST - 1.4; setTimeout(() => note(false), 10000);
    };
    measure(); document.body.classList.add("gl");
    let redraw = 3 /* pictures still to draw while the page covers the ride: it shows faintly behind the games, but stands still there to spare the graphics card */, drew = 0, built = false, wasAuto = false, aim = where(scrollY), slip = 0, u = aim, last = performance.now(), clock = 0, drawn = -1, shown = "", frames = 0, total = 0, before = 0, quality = 1, tuning = true, warm = 0, spare = 0;
    /* Every 60 frames: if the scene is slow, try a lower resolution; if that did not help, go back and stop trying. */
    /* a busy moment, such as another program working hard, should not leave the picture soft: once it runs smoothly again, go back up */
    let spent = 0, seenF = 0, sumF = 0, strikes = 0, good = 0, ups = 0; const better = avg => { good = avg < 18.5 ? good + 1 : 0; if (quality >= 1 || good < 5 || ups > 2) return false; good = 0; ups++; quality = Math.min(1, quality / 0.8); world.setQuality(quality); return true; };
    /* still under about 27 pictures a second after lowering the quality, or far too slow from the start: over to the film. (33 ms is a phone saving battery, which is steady and fine.) */
    const watch = gap => {
      if (gap > 1000 || (spent += gap) < 2500) return; seenF++; sumF += gap; if (sumF < 2000) return;
      const a = sumF / seenF; sumF = seenF = 0; if (a < 37) strikes = 0; else if (++strikes > (a > 70 ? 1 : 3)) toFilm("too slow");
    };
    const tune = gap => {
      if (gap > 1500) return;
      if (world.small) { /* phones: step down until it runs smoothly; the first frames are still loading */
        if (++warm < 40) return; total += gap; if (++frames < 30) return;
        const avg = total / frames; frames = total = 0; const least = avg > 45 ? 0.55 : 0.75; if (better(avg) || (avg > 32 && avg < 35)) return; if (avg > 23 && quality > least) { quality = Math.max(least, quality * (avg > 38 ? 0.75 : 0.86)); world.setQuality(quality); } return;
      }
      if (gap > 200) return;
      total += gap; if (++frames < 60) return;
      const avg = total / frames; frames = total = 0;
      if (before && avg > before * 0.88) { quality = Math.min(1, quality / 0.8); tuning = false; world.setQuality(quality); return; }
      before = 0; if (better(avg)) return;
      if (avg > 24 && quality > 0.6) { before = avg; quality *= 0.8; world.setQuality(quality); if (quality < 0.6 && avg > 50) try { sessionStorage.setItem("ia-3d", "lite"); } catch (e) { /* storage is blocked */ } } /* use the lighter version on the next page load */
    };
    const frame = now => {
      requestAnimationFrame(frame);
      const gap = now - last, dt = Math.min(0.25, gap / 1000); last = now;
      if (auto) drive(Math.min(1, gap / 1000)); else coast(Math.min(1, gap / 1000), spot());
      onward(dt);
      if (held) { if (scrollY > 80) held.left = true; else if (held.left && scrollY < 2) back(); }
      if (held) here();
      const y = scrollY, on = y < lineEnd - 60, plain = auto && put !== null ? at : still && Math.abs(spot() - still.y) < 2 ? still.at : where(spot());
      /* driving and scrolling place the train slightly differently between marks: fade that difference out instead of jumping */
      if (wasAuto !== auto) { wasAuto = auto; slip = aim - plain; if (Math.abs(slip) > 0.4) slip = 0; }
      slip *= Math.exp(-dt * 1.2); if (Math.abs(slip) < 0.001) slip = 0;
      const target = aim = plain + slip;
      root.classList.toggle("moved", (held ? held.y - tops[0][0] : y) > innerHeight * 0.5);
      root.classList.toggle("covered", y > lineEnd - innerHeight * 0.75);
      $("top").classList.toggle("solid", y > lineEnd - 70);
      $("cab").classList.toggle("away", y > lineEnd - innerHeight * 0.6);
      stageOf(spot());
      const near = String(stopOf(target));
      if (near !== shown) { shown = near; [...$("map").children].forEach((a, i) => i === +near ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")); }
      if (!on) u = target; /* covered by the page: be in the right place when it is uncovered */
      if (film) { if (document.hidden) return; if (!auto && !film.seeking && film.paused) cue(target); $("speed").firstChild.textContent = auto && !film.paused ? FILM.kmh[Math.min(FILM.kmh.length - 1, Math.round(film.currentTime * 5))] : 0; return; }
      if (!world || !built || (!on && redraw < 1) || document.hidden) return; if (!on) redraw--;
      if (calm.matches) { const r = Math.round(target); if (r !== drawn) { drawn = r; for (let i = 0; i < 8; i++) world.render(r, 3, 0); } return; }
      /* Go easy on the graphics card: at most about 60 pictures a second on fast screens, and half as many while the train is stopped by its button,
         while the visitor is working in another window, or while a phone is standing still */
      const calmly = parked || !document.hasFocus() || (world.small && Math.abs(target - u) < 0.002);
      if (now - drew < (calmly ? 28 : 12.2)) { spare += dt; return; }
      drew = now;
      const step = dt + spare; spare = 0; /* real time, so the train keeps up with the text when frames are slow */
      clock += Math.min(0.05, step); const hop = Math.abs(target - u) > 2.5; if (hop) u = target; u += (target - u) * (1 - Math.exp(-step * 3.2));
      world.render(u, clock, step); if (hop) world.speed = 0;
      watch(gap); if (tuning) tune(gap);
      $("speed").firstChild.textContent = Math.min(299, Math.round(world.speed * 2.4));
    };
    let wide = innerWidth;
    addEventListener("resize", () => { const turned = innerWidth !== wide; if (world && (innerWidth !== wide || !matchMedia("(pointer: coarse)").matches)) world.resize(); wide = innerWidth; drawn = -1; redraw = 3;
      if (film && upright() !== tall) { const old = film; project(place()).then(el => { film = el; setTimeout(() => old.remove(), 700); old.pause(); }, () => 0); }
      if (!going) return measure();
      if (held) { const p = part(held.y), y = scrollY - lineEnd; if (turned) { locked = true; unlock(); scrollTo(0, Math.max(0, lineEnd + y)); } else measure(); held.y = px(p); put = null; if (still) still.y = held.y; return; }
      if (!locked) { if (turned) { const y = scrollY - lineEnd; locked = true; unlock(); scrollTo(0, Math.max(0, lineEnd + y)); } return measure(); }
      const keep = Math.min(marks.length - 1.001, aim), i = Math.floor(keep); measure(); leg = put = null; if (turned) scrollTo(0, marks[i] + (marks[i + 1] - marks[i]) * (keep - i)); if (still) still.y = scrollY;
    });
    addEventListener("load", measure);
    requestAnimationFrame(frame);
    load();
  };
  /* wait briefly for the sign lettering so it can be painted onto the train */
  start(Promise.all([PREP, Promise.race([document.fonts ? Promise.resolve(window.FONTS).then(() => document.fonts.load("900 40px Overpass")) : 0, new Promise(r => setTimeout(r, 3000))]).catch(() => 0)]).then(([p]) => p));
}
