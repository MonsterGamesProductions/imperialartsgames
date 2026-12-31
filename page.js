/* What is on the page: the train stops, the games, and the small things around them.
   It runs before the 3D files arrive, so the games are there even when the ride is not. */
{
  const $ = id => document.getElementById(id);
  const play = g => `https://play.google.com/store/apps/details?id=com.impp.${g.id}`, apple = g => `https://apps.apple.com/app/id${g.ios}`; /* without a country, so Apple opens the visitor's own store */
  const stores = g => `<div class="stores">${[[play(g), "Google Play"], ...(g.ios ? [[apple(g), "App Store"]] : [])][iphone ? "reverse" : "slice"]().map(([u, n]) => `<a class="btn" href="${u}" aria-label="Play ${g.name} free on ${n}">${n}</a>`).join("")}</div>`; /* a button for each store the game is in */
  const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1); /* iPads say they are a Mac */

  /* ---------- content ---------- */
  /* The game stops, in the order the train reaches them. The 3D scenes in world.js follow the same order.
     hook: the introduction. text and jobs: the details that follow. */
  const STOPS = window.STOPS = [
    { game: "city.traindriver.simulator", short: "Trains", hook: "You have a timetable, a full train and a long bridge ahead.", text: "Take the controls, watch the signals and get your passengers to the platform on time.", jobs: ["Drive passenger trains", "Obey signals and speed limits", "Stop on the platform"] },
    { game: "construction.simulator.forklift", short: "Building", hook: "An empty plot of dirt, a yard full of machines, and you have the keys.", text: "Work every machine on the site, from the first hole to the finished building.", jobs: ["Dig with the excavator", "Load and drive dump trucks", "Transport heavy machines"] },
    { game: "truck.simulator.rescueexcavator", short: "Sand", hook: "The trucks are waiting, and this hill of sand won't move itself.", text: "Dig it, load it, haul it. Work a big excavator and keep the trucks moving.", jobs: ["Scoop and load sand", "Haul it by truck", "Help out on city roads"] },
    { game: "cityair.plane.driver", fly: 1, short: "Planes", hook: "Passengers are seated and the runway is clear. Your turn, captain.", text: "Take off over the city, hold your course and bring a passenger jet down in one piece.", jobs: ["Take off and climb", "Fly over the city", "Land on the runway"] },
    { game: "openworld.cars.racing.simulators", crash: 1, short: "Street race", hook: "One mountain road, loud engines, and nobody plans to brake first.", text: "Throw muscle cars sideways through mountain bends and stay ahead of the pack.", jobs: ["Drift through corners", "Race muscle cars", "Pick your car"] },
    { game: "monstertruck.death.race", short: "Monsters", shot: 1, hook: "The crowd is up, the ramp is dirt, and the cars are only there to be flattened.", text: "Huge tyres, rough tracks and very big jumps.", jobs: ["Race rival trucks", "Launch off ramps", "Drive from the cab"] }
  ];
/* a picture that fails to arrive is asked for again, up to three times */
addEventListener("error", e => { const i = e.target; if (!i || i.tagName !== "IMG" || (i.tries = (i.tries || 0) + 1) > 3) return; const src = i.src; setTimeout(() => { if (i.src === src) { i.removeAttribute("src"); i.src = src; } }, 900 * i.tries); }, true);

  const words = s => s.split(" ").map((w, i) => `<span style="--i:${i}">${w}</span>`).join(" ");
  $("stops").innerHTML = STOPS.map((s, i) => {
    const g = GAMES.find(q => q.id === s.game), first = s.shot || 0;
    return `<section class="stop game${s.fly ? " fly" : ""}${s.crash ? " crash" : ""}" id="stop-${i + 1}" aria-label="${g.name}"><div class="pin">
      <div class="intro"><h2>${words(g.name)}</h2><p>${s.hook}</p></div>${s.fly ? `<p class="aloft">Gear up. The airport is falling away below you.</p>` : ""}
      <article class="sign">
        <div class="shots"><img class="art" src="${PIC(g, first, "medium")}" alt="Screenshot of ${g.name}" loading="lazy">
        <div class="thumbs">${g.shots.map((q, n) => `<button type="button" data-src="${PIC(g, n, "medium")}" aria-label="Show screenshot ${n + 1}" aria-pressed="${n === first}"><img src="${PIC(g, n, "small")}" alt="" loading="lazy"></button>`).join("")}</div></div>
        <div class="txt"><h3>${g.name}</h3><p>${s.text}</p><ul>${s.jobs.map(j => `<li>${j}</li>`).join("")}</ul>
        <dl class="facts"><div><dt>installs</dt><dd>${g.installs}</dd></div><div><dt>out of 5 stars</dt><dd>${g.rating.toFixed(1)}</dd></div></dl>
        ${g.ios ? stores(g) : `<a class="btn" href="${play(g)}">Play free on Google Play</a>`}</div>
      </article></div></section>`;
  }).join("");
  /* small pictures under a screenshot: press one to see it large */
  document.addEventListener("click", e => {
    const b = e.target.closest(".thumbs button"); if (!b) return;
    b.closest(".shots").querySelector(".art").src = b.dataset.src; b.closest(".shots").querySelector(".art").style.objectPosition = b.dataset.at || "";
    for (const q of b.parentElement.children) q.setAttribute("aria-pressed", q === b);
  });
  /* ---------- the All games list: one line per kind of game, its first game on a big tile ---------- */
  const kinds = [...new Set(GAMES.map(g => g.kind))], of = k => GAMES.filter(g => g.kind === k), slug = k => k.toLowerCase().replace(/\W+/g, "-");
  $("filters").innerHTML = ["All", ...kinds].map((k, i) => `<button type="button" data-kind="${k}" aria-pressed="${!i}">${k}</button>`).join("");
  const cover = (g, n, lead) => PIC(g, n, g.tall ? "tall" : lead && innerWidth > 760 ? "large" : "medium");
  const facts = g => !g.installs ? "" : `<small><span>${g.installs} installs${g.rating ? `,</span> <span>${g.rating.toFixed(1)} stars` : ""}</span></small>`, icon = g => `<img class="icon" src="${PIC(g, "icon")}" alt="" loading="lazy" width="84" height="84">`;
  /* a game marked "feature" in games.js: its screenshots, what you do in it, and the store buttons */
  const at = (g, n) => ((g.focus || [])[n] || 50) + "%"; /* which part of a wide picture to keep when the sides are cut off */
  const feature = g => { const s = STOPS.find(q => q.game === g.id) || { text: g.line, jobs: [] }, big = innerWidth > 760 ? "large" : "medium"; return `<li class="feature">
    <div class="shots"><img class="art" src="${PIC(g, 0, big)}" alt="Gameplay in ${g.name}" loading="lazy" width="1280" height="720" style="object-position:${at(g, 0)}">
    <div class="thumbs">${g.shots.map((q, n) => `<button type="button" data-src="${PIC(g, n, big)}" data-at="${at(g, n)}" aria-label="${g.name}, screenshot ${n + 1}" aria-pressed="${!n}"><img src="${PIC(g, n, "small")}" alt="" loading="lazy" width="240" height="135"></button>`).join("")}</div></div>
    <div class="about">${icon(g)}<h4>${g.name}</h4><p>${s.text}</p><ul>${s.jobs.map(j => `<li>${j}</li>`).join("")}</ul>${facts(g)}${stores(g)}</div></li>`; };
  const tile = (g, i) => `<li class="${i ? "" : "lead"}${g.tall ? " tall" : ""}"><div class="tile" data-game="${g.id}">
    <span class="art"><img src="${cover(g, g.cover || 0, !i)}" alt="" loading="lazy"></span>
    <div class="txt">${i || g.shots[0] === g.icon ? "" : icon(g)}<div><h4><a href="${iphone && g.ios ? apple(g) : play(g)}">${g.name}</a></h4><p class="line">${g.line}</p>${facts(g)}</div></div>${i ? `</div>${stores(g)}` : `${stores(g)}</div>`}</li>`; /* small games have their store buttons under the picture */
  /* the picture on each heading's sign */
  const SIGNS = {
    "Trains and planes": '<path fill-rule="evenodd" d="M16 3h16a7 7 0 0 1 7 7v20a7 7 0 0 1-7 7H16a7 7 0 0 1-7-7V10a7 7 0 0 1 7-7zm-1 8v10h18V11zm1.5 15a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6zm15 0a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z"/><path d="M14 39h6l-4 6h-6zM28 39h6l4 6h-6z"/>',
    "Heavy machines": '<rect x="3" y="35" width="28" height="10" rx="5"/><path fill-rule="evenodd" d="M5 33V24h5V14h12l5 11v8zM14 18v7h8l-3-7z"/><path d="M25 28 32 8l10 11" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/><path d="M34 20h12v5a7 7 0 0 1-7 7h-5l3-6z"/>',
    "Driving": '<path fill-rule="evenodd" d="M15 8h18a4 4 0 0 1 3.8 2.700L40 20a6 6 0 0 1 5 6v11H3V26a6 6 0 0 1 5-6l3.200-9.300A4 4 0 0 1 15 8zm1 5-2.500 7h21L32 13zM12 25.500a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm24 0a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/><path d="M5 38h8v3a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zM35 38h8v3a3 3 0 0 1-3 3h-2a3 3 0 0 1-3-3z"/>',
    "Puzzles": '<path d="M4 14h11.500a6 6 0 1 1 9 0H36v9.500a6 6 0 1 1 0 9V44H4V32.500a6 6 0 1 0 0-9z"/>' };
  $("grid").innerHTML = kinds.map(k => `<section class="kind ${slug(k)}${of(k)[0].feature ? " featured" : ""}" data-kind="${k}" aria-label="${k}"><h3>${SIGNS[k] ? `<svg viewBox="0 0 48 48" fill="currentColor" aria-hidden="true">${SIGNS[k]}</svg>` : ""}<span>${k}</span></h3><ul>${of(k).map((g, i) => g.feature ? feature(g) : tile(g, i)).join("")}</ul></section>`).join("");
  /* each kind shows its first three games; a button opens the rest. On wide screens the puzzles fit in one row, so they all show (style.css). */
  for (const k of $("grid").children) {
    const extra = [...k.querySelector("ul").children].slice(3); if (!extra.length) continue;
    const b = document.createElement("button"), what = k.dataset.kind === "Puzzles" ? "puzzles" : k.dataset.kind.toLowerCase() + " games";
    const say = () => { const open = k.classList.contains("open"); b.textContent = `Show ${open ? "fewer" : "more"} ${what}`; b.setAttribute("aria-expanded", open); };
    extra.forEach(li => li.classList.add("extra")); b.type = "button"; b.className = "more"; say(); k.append(b);
    b.addEventListener("click", () => { k.classList.toggle("open"); say(); if (!k.classList.contains("open")) b.scrollIntoView({ block: "center" }); });
  }
  $("filters").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    for (const q of $("filters").children) q.setAttribute("aria-pressed", q === b);
    for (const s of $("grid").children) { s.hidden = b.dataset.kind !== "All" && s.dataset.kind !== b.dataset.kind; s.classList.toggle("only", s.dataset.kind === b.dataset.kind); } /* only: chosen by itself, so all its games show */
  });
  /* pointing at a game with a mouse fades to another of its pictures, fetched only then */
  if (matchMedia("(hover: hover)").matches) for (const a of $("grid").querySelectorAll(".tile")) a.addEventListener("pointerenter", () => {
    const g = GAMES.find(q => q.id === a.dataset.game); if (g.shots.length < 2) return;
    const i = new Image(); i.alt = ""; i.className = "next"; i.onload = () => a.querySelector(".art").append(i); i.src = cover(g, g.cover ? 0 : 1, a.parentElement.classList.contains("lead"));
  }, { once: true });

  /* the menu highlights where the visitor is: Games while the games list is in the middle of the screen, otherwise Home */
  if (window.IntersectionObserver) new IntersectionObserver(list => {
    const at = list[list.length - 1].isIntersecting ? "#games" : "#start";
    for (const a of document.querySelectorAll('header nav a[href^="#"]')) a.getAttribute("href") === at ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  }, { rootMargin: "-45% 0px -54% 0px" }).observe($("games"));

  /* ---------- the big figures ---------- */
  for (const i of document.querySelectorAll("#proof [data-icon]")) i.src = PIC(GAMES.find(g => g.id === i.dataset.icon), "icon");
  if (window.IntersectionObserver && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const run = (b, ms) => {
      const id = b.run = {}, t0 = performance.now();
      const step = now => { if (b.run !== id) return; const k = Math.min(1, Math.max(0, (now - t0) / ms)); b.textContent = Math.round(b.dataset.to * (1 - Math.pow(1 - k, 4))) + "M+"; if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step);
    };
    const count = new IntersectionObserver(list => { for (const e of list) if (e.isIntersecting) { count.unobserve(e.target); run(e.target, 1100); } }, { threshold: 0.6 });
    for (const b of document.querySelectorAll("#proof [data-to]")) count.observe(b);
    /* at the city the figure waits at 0 while it slides in, and counts when it is well up the screen. It does so on every arrival. */
    const city = document.querySelector("#city [data-to]");
    new IntersectionObserver(list => { const seen = list[list.length - 1].isIntersecting; city.run = null; city.textContent = seen ? "0M+" : city.dataset.to + "M+"; }).observe(city);
    new IntersectionObserver(list => { if (list[list.length - 1].isIntersecting) run(city, 1800); }, { rootMargin: "0px 0px -45% 0px", threshold: 1 }).observe(city);
  }
}
