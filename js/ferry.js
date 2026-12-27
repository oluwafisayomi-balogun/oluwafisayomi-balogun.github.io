/* ================================================================
   LAGOS FERRY MAP
   File: js/ferry.js   (homepage and /projects/lagos-ferry-map/)

   Draws the ferry network on a canvas and places every boat where
   the timetable says it should be at the chosen time.

   Data: data/ferry.json, built from the public GTFS feed by
   _tools/build_ferry_data.py, which also documents the format.

   Markup it expects:
     [data-ferry]            the figure
       canvas
       [data-ferry-time]     the time being shown
       [data-ferry-count]    how many boats are on the map
       input[type=range]     minutes after midnight
       [data-ferry-now]      back to the current time
       [data-ferry-play]     run through the day
       [data-ferry-view]     optional: "core" or "all" buttons
     [data-ferry-board]      optional: next boats from one jetty

   Cost: the water, routes and jetties are drawn once to a second
   canvas. After that a frame is one copy plus the boats. In live mode
   that is one frame a second, and none while the map is off screen.
================================================================ */
(function () {
  const fig = document.querySelector('[data-ferry]');
  if (!fig) return;

  const $ = (sel, from) => (from || fig).querySelector(sel);
  const canvas = $('canvas');
  const ctx = canvas.getContext('2d');
  const base = document.createElement('canvas');
  const timeEl = $('[data-ferry-time]');
  const countEl = $('[data-ferry-count]');
  const slider = $('input[type="range"]');
  const nowBtn = $('[data-ferry-now]');
  const playBtn = $('[data-ferry-play]');
  const tip = $('[data-ferry-tip]');
  const board = document.querySelector('[data-ferry-board]');

  const KX = Math.cos((6.5 * Math.PI) / 180); // longitude shrinks this much in Lagos
  const PLAY_MS = 24000;
  const VIEWS = {
    core: [3.2, 6.385, 3.72, 6.612],
    phone: [3.335, 6.395, 3.575, 6.612],
    all: [2.6, 6.345, 4.23, 6.655],
  };

  let data, shapes, stopTrips, view, box, scale, w, h, dpr, stopXY, colours;
  let mode = 'live'; // live | held | play
  let shown = 0; // minutes after midnight
  let playFrom = 0;
  let playStart = 0;
  let onScreen = false;
  let picked = -1;

  /* ---------- time ---------- */

  // Lagos is UTC+1 all year.
  function lagos() {
    const d = new Date(Date.now() + 3600e3);
    return { minutes: d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60, day: dayFromNow(0) };
  }
  function dayFromNow(n) {
    const d = new Date(Date.now() + 3600e3 + n * 864e5);
    return {
      bit: 1 << ((d.getUTCDay() + 6) % 7), // Monday = 1
      holiday: data.holidays.includes(d.toISOString().slice(0, 10).replace(/-/g, '')),
      name: n === 1 ? 'tomorrow' : 'on ' + d.toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' }),
    };
  }
  function clock(min) {
    const m = ((Math.floor(min) % 1440) + 1440) % 1440;
    const hr = Math.floor(m / 60);
    return (hr % 12 || 12) + ':' + String(m % 60).padStart(2, '0') + (hr < 12 ? ' AM' : ' PM');
  }
  const runs = (trip, d) => (trip[1] & d.bit) !== 0 && !(trip[2] && d.holiday);

  /* ---------- geometry ---------- */

  const px = (lon, lat) => [(lon - box[0]) * KX * scale, (box[3] - lat) * scale];

  function prepare() {
    shapes = data.shapes.map((points) => {
      const pts = points.map(([x, y]) => [x / 1e4, y / 1e4]);
      const at = [0];
      for (let i = 1; i < pts.length; i++) {
        at.push(at[i - 1] + Math.hypot((pts[i][0] - pts[i - 1][0]) * KX, pts[i][1] - pts[i - 1][1]));
      }
      return { pts, at, length: at[at.length - 1] || 1e-9 };
    });
    stopTrips = data.stops.map(() => new Set());
    data.trips.forEach((t) => t[6].forEach((c) => stopTrips[c[0]].add(t)));
  }

  // Point at a distance along a shape.
  function along(shape, dist) {
    const { pts, at } = shape;
    const d = Math.max(0, Math.min(shape.length, dist));
    let i = 1;
    while (i < at.length - 1 && at[i] < d) i++;
    const t = (d - at[i - 1]) / (at[i] - at[i - 1] || 1);
    return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t];
  }

  // Every boat out at a given minute, as [shape, distance along it].
  function boats(min, d) {
    const out = [];
    for (const trip of data.trips) {
      if (!runs(trip, d)) continue;
      const [, , , start, end, every, calls] = trip;
      const length = calls[calls.length - 1][1];
      let k = Math.max(0, Math.floor((min - length - start) / every) + 1);
      for (let dep = start + k * every; dep <= min && dep < end; dep = start + ++k * every) {
        const gone = min - dep;
        let i = 1;
        while (i < calls.length - 1 && calls[i][1] < gone) i++;
        const [a, b] = [calls[i - 1], calls[i]];
        const t = Math.min(1, (gone - a[1]) / (b[1] - a[1] || 1));
        const shape = shapes[trip[0]];
        out.push([shape, ((a[2] + (b[2] - a[2]) * t) / 1000) * shape.length]);
      }
    }
    return out;
  }

  /* ---------- drawing ---------- */

  function layout() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = canvas.clientWidth;
    if (!w) return;
    box = VIEWS[view === 'all' ? 'all' : w < 600 ? 'phone' : 'core'];
    scale = w / ((box[2] - box[0]) * KX);
    h = Math.round((box[3] - box[1]) * scale);
    canvas.style.height = h + 'px';
    for (const c of [canvas, base]) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    const css = getComputedStyle(document.documentElement);
    colours = {};
    for (const name of ['water', 'shore', 'route', 'jetty']) {
      colours[name] = css.getPropertyValue('--map-' + name).trim();
    }
    colours.bg = css.getPropertyValue('--bg').trim();
    colours.boat = css.getPropertyValue('--highlight').trim();
    colours.text = css.getPropertyValue('--text').trim();
    stopXY = data.stops.map(([, lon, lat]) => px(lon, lat));
    drawBase();
    draw();
  }

  function trace(c, points, div) {
    points.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](...px(x / div, y / div)));
  }

  function drawBase() {
    const c = base.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = colours.bg;
    c.fillRect(0, 0, w, h);

    c.beginPath();
    data.water.forEach((ring) => { trace(c, ring, 1e4); c.closePath(); });
    c.fillStyle = colours.water;
    c.fill('evenodd');
    c.strokeStyle = colours.shore;
    c.lineWidth = 1;
    c.stroke();

    c.beginPath();
    shapes.forEach((s) => trace(c, s.pts, 1));
    c.strokeStyle = colours.route;
    c.lineJoin = 'round';
    c.stroke();

    const r = view === 'all' ? 1.6 : 2.4;
    stopXY.forEach(([x, y], i) => {
      if (!stopTrips[i].size) return;
      c.beginPath();
      c.arc(x, y, r, 0, 7);
      c.fillStyle = colours.bg;
      c.fill();
      c.strokeStyle = colours.jetty;
      c.lineWidth = 1.2;
      c.stroke();
    });
  }

  function draw() {
    if (!w) return;
    const today = lagos().day;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(base, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const small = view === 'all' || w < 600;
    const wake = (small ? 9 : 15) / scale;
    let seen = 0;
    ctx.lineCap = 'round';
    ctx.strokeStyle = ctx.fillStyle = colours.boat;
    for (const [shape, dist] of boats(shown, today)) {
      const [x, y] = px(...along(shape, dist));
      if (x < 0 || y < 0 || x > w || y > h) continue;
      seen++;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = small ? 1.5 : 2;
      ctx.beginPath();
      ctx.moveTo(...px(...along(shape, dist - wake)));
      ctx.lineTo(...px(...along(shape, dist - wake / 2)));
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(x, y, small ? 2 : 3, 0, 7);
      ctx.fill();
    }

    if (picked >= 0) {
      const [x, y] = stopXY[picked];
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, 7);
      ctx.strokeStyle = colours.text;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    label(seen, today);
  }

  let lastLabel = '';
  function label(seen, today) {
    const time = clock(shown);
    const key = time + seen;
    if (key === lastLabel) return; // leave the page alone when nothing changed
    lastLabel = key;
    timeEl.textContent = time;
    slider.setAttribute('aria-valuetext', time);
    if (mode !== 'held') slider.value = Math.floor(shown);
    if (seen) {
      countEl.textContent = 'About ' + seen + (seen === 1 ? ' boat' : ' boats') + ' on this map';
    } else {
      const starts = (d) => data.trips.filter((t) => runs(t, d)).map((t) => t[3]);
      const later = starts(today).filter((s) => s > shown);
      countEl.textContent = later.length
        ? 'No boats out. The next leaves at ' + clock(Math.min(...later))
        : 'No boats out. The first tomorrow leaves at ' + clock(Math.min(...starts(dayFromNow(1))));
    }
    if (board && mode !== 'play') fillBoard();
  }

  /* ---------- modes ---------- */

  function setMode(next) {
    mode = next;
    nowBtn.setAttribute('aria-pressed', String(mode === 'live'));
    playBtn.textContent = mode === 'play' ? 'Stop' : 'Play the day';
    lastLabel = '';
    if (mode === 'live') shown = lagos().minutes;
    if (mode === 'play') {
      const today = data.trips.filter((t) => runs(t, lagos().day));
      playFrom = Math.min(...today.map((t) => t[3])) - 10;
      playStart = performance.now();
      requestAnimationFrame(playFrame);
    }
    draw();
  }

  function playFrame(t) {
    if (mode !== 'play') return;
    const part = (t - playStart) / PLAY_MS;
    if (part >= 1) return setMode('live');
    shown = playFrom + Math.max(0, part) * (22.5 * 60 - playFrom);
    if (onScreen) draw();
    requestAnimationFrame(playFrame);
  }

  function tick() {
    if (mode !== 'live' || !onScreen || document.hidden) return;
    shown = lagos().minutes;
    draw();
  }

  /* ---------- jetty names on the map ---------- */

  function nearest(e) {
    const r = canvas.getBoundingClientRect();
    const [x, y] = [e.clientX - r.left, e.clientY - r.top];
    let best = -1;
    let gap = e.pointerType === 'touch' ? 24 : 14;
    stopXY.forEach(([sx, sy], i) => {
      const d = Math.hypot(sx - x, sy - y);
      if (stopTrips[i].size && d < gap) { best = i; gap = d; }
    });
    return best;
  }

  function point(i) {
    if (i === picked) return;
    picked = i;
    canvas.style.cursor = i < 0 ? '' : 'pointer';
    tip.hidden = i < 0;
    if (i >= 0) {
      const [x, y] = stopXY[i];
      tip.textContent = data.stops[i][0];
      tip.style.left = Math.max(0, Math.min(w - tip.offsetWidth, x - tip.offsetWidth / 2)) + 'px';
      tip.style.top = (y > 48 ? y - tip.offsetHeight - 12 : y + 14) + 'px';
    }
    draw();
  }

  /* ---------- next boats from one jetty ---------- */

  // The next boat to each place from a jetty, at or after a time.
  function departures(stop, d, from) {
    const rows = new Map();
    stopTrips[stop].forEach((trip) => {
      if (!runs(trip, d)) return;
      const [, , , start, end, every, calls] = trip;
      const last = calls[calls.length - 1];
      const here = calls.find((c) => c[0] === stop);
      if (here === last) return; // the trip ends here
      const k = Math.max(0, Math.ceil((from - here[1] - start) / every));
      const dep = start + k * every;
      if (dep >= end) return;
      const row = { at: dep + here[1], to: data.stops[last[0]][0], takes: last[1] - here[1], every };
      const old = rows.get(row.to);
      if (!old || row.at < old.at) rows.set(row.to, row);
    });
    return [...rows.values()].sort((a, b) => a.at - b.at);
  }

  // Shown when a jetty has nothing left today.
  function laterDay(stop) {
    for (let n = 1; n <= 7; n++) {
      const d = dayFromNow(n);
      const [first] = departures(stop, d, 0);
      if (first) return 'No more boats from here today. The next leaves ' + d.name + ' at about ' + clock(first.at) + ', to ' + first.to + '.';
    }
    return 'No boats from here in the next week.';
  }

  function fillBoard() {
    const stop = Number($('select', board).value);
    const next = departures(stop, lagos().day, shown).slice(0, 8);
    const body = $('tbody', board);
    body.textContent = '';
    next.forEach((r) => {
      const tr = document.createElement('tr');
      [clock(r.at), r.to, Math.round(r.takes) + ' min', 'every ' + Math.round(r.every) + ' min'].forEach((text, i) => {
        const cell = document.createElement(i === 1 ? 'th' : 'td');
        if (i === 1) cell.scope = 'row';
        cell.textContent = text;
        tr.appendChild(cell);
      });
      body.appendChild(tr);
    });
    $('table', board).hidden = !next.length;
    const empty = $('[data-ferry-empty]', board);
    empty.hidden = next.length > 0;
    if (!next.length) empty.textContent = laterDay(stop);
  }

  function setUpBoard() {
    const select = $('select', board);
    const leaves = (i) => [...stopTrips[i]].filter((t) => t[6][t[6].length - 1][0] !== i).length;
    const { minutes, day } = lagos();
    const order = data.stops
      .map((s, i) => ({ i, name: s[0], all: leaves(i) }))
      .filter((s) => s.all)
      .sort((a, b) => a.name.localeCompare(b.name));
    order.forEach((s) => select.add(new Option(s.name, s.i)));
    // Open on the jetty with the most places still to go today.
    const score = (s) => departures(s.i, day, minutes).length * 1000 + s.all;
    select.value = order.reduce((a, b) => (score(b) > score(a) ? b : a)).i;
    select.addEventListener('change', fillBoard);
    board.hidden = false;
  }

  /* ---------- start ---------- */

  function start(json) {
    data = json;
    prepare();
    if (board) setUpBoard();
    fig.classList.add('is-ready');
    slider.disabled = nowBtn.disabled = playBtn.disabled = false;

    slider.addEventListener('input', () => {
      if (mode !== 'held') setMode('held');
      shown = Number(slider.value);
      draw();
    });
    nowBtn.addEventListener('click', () => setMode('live'));
    playBtn.addEventListener('click', () => setMode(mode === 'play' ? 'live' : 'play'));
    fig.querySelectorAll('[data-ferry-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        view = btn.dataset.ferryView;
        fig.querySelectorAll('[data-ferry-view]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        picked = -1;
        tip.hidden = true;
        lastLabel = '';
        layout();
      });
    });

    canvas.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') point(nearest(e)); });
    canvas.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') point(-1); });
    canvas.addEventListener('click', (e) => {
      const i = nearest(e);
      point(i);
      if (board && i >= 0 && $('option[value="' + i + '"]', board)) {
        $('select', board).value = i;
        fillBoard();
      }
    });

    let lastWidth = 0;
    // Next frame, because layout() sets the canvas height and Safari
    // reports an error when an observer resizes what it is watching.
    new ResizeObserver(() => requestAnimationFrame(() => {
      if (canvas.clientWidth !== lastWidth) { lastWidth = canvas.clientWidth; point(-1); layout(); }
    })).observe(canvas);
    new MutationObserver(layout).observe(document.documentElement, { attributeFilter: ['data-theme'] });
    new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; tick(); }).observe(canvas);
    setInterval(tick, 1000);

    setMode('live');
  }

  fetch('/data/ferry.json')
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(start)
    .catch((err) => {
      console.error('Ferry map:', err);
      fig.classList.add('is-failed');
      countEl.textContent = 'The timetable did not load.';
    });
})();
