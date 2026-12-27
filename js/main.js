/* ================================================================
   FISAYO BALOGUN PORTFOLIO JAVASCRIPT
   File: js/main.js

   TABLE OF CONTENTS
   -----------------
   1.  Logo
   2.  Nav scroll behaviour
   3.  Hamburger menu (mobile)
   4.  Theme toggle (light/dark)
   5.  Scroll reveal
   6.  Tools and projects
   7.  Live chess.com rating
   8.  GitHub contribution graph
   9.  Lagos local time
   10. Footer year
   11. Page-leave loading bar
   12. Copy the email address

   Loaded with `defer` from every page, so the HTML is ready before
   this runs. js/ferry.js and js/rates.js belong to single pages.
================================================================ */


/* ================================================================
   1. LOGO
================================================================ */
/* On the homepage, clicking the logo should just scroll to top,
   not navigate to "/" again (full reload) or leave a stray "#"
   in the URL. */
const navLogo = document.querySelector('.nav-logo');
if (navLogo && (location.pathname === '/' || location.pathname === '/index.html')) {
  navLogo.addEventListener('click', (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}


/* ================================================================
   2. NAV SCROLL BEHAVIOUR
   Adds .scrolled to <nav> when user scrolls past 20px.
   CSS uses this class to show the frosted glass background.

   classList.toggle(class, condition):
   - adds class if condition is true
   - removes it if condition is false
================================================================ */
const nav = document.getElementById('nav');

const onScroll = () => nav.classList.toggle('scrolled', window.scrollY > 20);
window.addEventListener('scroll', onScroll, { passive: true });
onScroll(); // the browser may restore a scrolled position


/* ================================================================
   3. HAMBURGER MENU (MOBILE)
   Toggles the mobile nav menu open/closed.

   hamburger button  → gets .open class (bars animate into X)
   mobileMenu panel  → gets .open class (slides down from top)

   Clicking a menu link also closes the menu so the page scrolls
   smoothly to the section without leaving the menu open.
================================================================ */
const hamburger  = document.getElementById('hamburger');
const mobileMenu = document.getElementById('mobileMenu');

// Single place that sets open/closed, keeping ARIA and focusability in
// sync. `inert` takes the closed menu's links out of the tab order.
function setMenuOpen(open) {
  hamburger.classList.toggle('open', open);
  mobileMenu.classList.toggle('open', open);
  hamburger.setAttribute('aria-expanded', String(open));
  mobileMenu.inert = !open;
}
setMenuOpen(false);

// Toggle menu open/closed on hamburger click
hamburger.addEventListener('click', () => {
  setMenuOpen(!mobileMenu.classList.contains('open'));
});

// Close menu when any link inside it is clicked
mobileMenu.querySelectorAll('a').forEach((link) => {
  link.addEventListener('click', () => setMenuOpen(false));
});

// Escape closes the menu and returns focus to the hamburger
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && mobileMenu.classList.contains('open')) {
    setMenuOpen(false);
    hamburger.focus();
  }
});


/* ================================================================
   4. THEME TOGGLE (LIGHT/DARK)
   Sets data-theme="dark" on <html> when active. CSS variables in
   styles.css read that attribute: see :root[data-theme="dark"].

   The INITIAL theme (saved choice → OS preference → light) is
   applied by a small inline script in <head>, before this file
   loads: that avoids a flash of the wrong theme on page load.
   This section only handles the click toggle.

   Every element with class "theme-toggle" flips the theme when
   clicked (there's one in the desktop nav and one in the mobile
   menu: both stay in sync since they just read/set the same
   <html> attribute).
================================================================ */
const root = document.documentElement;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

document.querySelectorAll('.theme-toggle').forEach((btn) => {
  btn.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    const applyTheme = () => {
      root.dataset.theme = next;
      try { localStorage.setItem('theme', next); } catch (e) {}
    };

    // Circular reveal that grows from the clicked button.
    // We wait for transition.ready (the point at which the pseudo-element
    // tree actually exists) and then drive the clip-path directly via WAAPI
    // on that pseudo-element. Pre-injecting a @keyframes rule before the
    // pseudo tree exists lets Chrome's default snapshot-sizing apply first,
    // which is what made the reveal start from the viewport center instead
    // of the button in Chrome (Safari happened to not show this).
    if (!reducedMotion && document.startViewTransition) {
      const { left, top, width, height } = btn.getBoundingClientRect();
      const x = left + width / 2;
      const y = top + height / 2;
      const endRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      const transition = document.startViewTransition(applyTheme);
      transition.ready.then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 500,
            easing: 'ease',
            pseudoElement: '::view-transition-new(root)',
          }
        );
      });
    } else {
      applyTheme();
    }
  });
});


/* ================================================================
   5. SCROLL REVEAL
   Watches every .reveal element with IntersectionObserver.
   Adds .visible when the element enters the viewport.
   CSS transitions in styles.css do the actual animation.

   threshold: 0: triggers as soon as any part of the element enters
   the viewport. (A % threshold made tall blocks, like the stack grid
   on mobile, wait far too long to appear.)

   Staggered setTimeout(i * 40) creates a short cascade when multiple
   elements enter the viewport at the same time.

   Elements already on screen when the page loads (e.g. the whole top
   of /projects) skip the animation entirely: dropping .reveal before
   first paint means they show up with the page instead of fading in
   after it, which read as the page lagging.

   unobserve() stops watching after reveal: animates only once.
================================================================ */
const revealObserver = new IntersectionObserver((entries) => {
  // Count only entering elements: `entries` also holds ones that just
  // left the viewport, and indexing by those delayed reveals by 500ms+
  // after a fast scroll.
  let i = 0;
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      setTimeout(() => {
        entry.target.classList.add('visible');
      }, i++ * 40); // stagger each element by 40ms

      revealObserver.unobserve(entry.target); // reveal once only
    }
  });
}, {
  threshold: 0,
});

document.querySelectorAll('.reveal').forEach((el) => {
  if (el.getBoundingClientRect().top < window.innerHeight) {
    el.classList.remove('reveal');
  } else {
    revealObserver.observe(el);
  }
});


/* ================================================================
   6. TOOLS AND PROJECTS
   The .project-row-stack line under each project is the only place
   its tools are written down. toolsIn() reads that line, and two
   things use it:
   - /projects/ gets filter buttons, and ?tool=python opens it filtered
   - the homepage's ~/stack tags get a project count and link there
================================================================ */
const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// "PostgreSQL (Neon)" is PostgreSQL. "Supabase (Postgres, Auth, RLS)"
// is Supabase and PostgreSQL.
function toolsIn(row) {
  const line = row.querySelector('.project-row-stack');
  const tools = new Map();
  (line ? line.textContent : '').split('·').forEach((part) => {
    const name = part.replace(/\(.*?\)/g, '').trim();
    if (name) tools.set(slug(name), name);
    if (/\(.*postgres/i.test(part)) tools.set('postgresql', 'PostgreSQL');
  });
  return tools;
}

const filterBox = document.querySelector('[data-filter]');
if (filterBox) {
  const rows = [...document.querySelectorAll('.project-list .project-row')].map((el) => ({ el, tools: toolsIn(el) }));
  const chips = filterBox.querySelector('.chips');
  const count = filterBox.querySelector('.filter-count');
  const wanted = slug(new URLSearchParams(location.search).get('tool') || '');

  const uses = new Map();
  rows.forEach(({ tools }) => tools.forEach((name, id) => {
    uses.set(id, { name, n: (uses.get(id) ? uses.get(id).n : 0) + 1 });
  }));

  const apply = (id) => {
    let n = 0;
    rows.forEach(({ el, tools }) => {
      el.hidden = Boolean(id) && !tools.has(id);
      if (!el.hidden) n++;
    });
    chips.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === id)));
    count.textContent = id
      ? n + (n === 1 ? ' project uses ' : ' projects use ') + uses.get(id).name
      : n + ' projects';
  };

  // Tools used once stay out of the buttons unless the link asked for one.
  const shown = [...uses].filter(([id, u]) => u.n > 1 || id === wanted)
    .sort((a, b) => b[1].n - a[1].n || a[1].name.localeCompare(b[1].name));
  [['', { name: 'All' }], ...shown].forEach(([id, { name }]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.dataset.tool = id;
    b.textContent = name;
    b.addEventListener('click', () => {
      apply(id);
      history.replaceState(null, '', id ? '?tool=' + id : location.pathname);
    });
    chips.append(b);
  });
  filterBox.hidden = false;
  apply(uses.has(wanted) ? wanted : '');
}

const toolTags = document.querySelectorAll('.tool-tag');
if (toolTags.length) {
  fetch('/projects/')
    .then((res) => { if (!res.ok) throw new Error(res.status); return res.text(); })
    .then((html) => {
      const uses = {};
      new DOMParser().parseFromString(html, 'text/html').querySelectorAll('.project-row').forEach((row) => {
        toolsIn(row).forEach((name, id) => { uses[id] = (uses[id] || 0) + 1; });
      });
      toolTags.forEach((tag) => {
        const name = tag.textContent.trim();
        const n = uses[slug(name)];
        if (!n) return;
        const link = document.createElement('a');
        link.className = tag.className;
        link.href = '/projects/?tool=' + slug(name);
        link.setAttribute('aria-label', name + ', used in ' + n + (n === 1 ? ' project' : ' projects'));
        link.append(...tag.childNodes);
        const num = document.createElement('span');
        num.className = 'tool-count';
        num.textContent = n;
        link.append(num);
        tag.replaceWith(link);
      });
      document.querySelector('.stack-note').hidden = false;
    })
    .catch(() => {}); // the plain tags stay
}


/* ================================================================
   7. LIVE CHESS.COM RATING
   Public chess.com API, no auth. Shows the highest of the player's
   rapid/blitz/bullet ratings. The last value is cached in localStorage
   and shown immediately, then replaced by a fresh fetch on every load.
   If the request fails with nothing cached, the "pulled live" clause
   is removed so the sentence still reads naturally.
================================================================ */
(function () {
  var el = document.getElementById('chess-elo');
  if (!el) return;

  var USER = 'fisayo1123';
  var KEY = 'chess-elo';
  var cached = false;

  try {
    var c = JSON.parse(localStorage.getItem(KEY));
    if (c && c.v) { el.textContent = c.v; cached = true; }
  } catch (e) {}

  fetch('https://api.chess.com/pub/player/' + USER + '/stats')
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) {
      var best = null;
      ['chess_rapid', 'chess_blitz', 'chess_bullet'].forEach(function (m) {
        var r = d[m] && d[m].last && d[m].last.rating;
        if (r && (!best || r > best.r)) best = { r: r, m: m.replace('chess_', '') };
      });
      if (!best) throw new Error('no rating');
      var v = best.r + ' (' + best.m + ')';
      el.textContent = v;
      try { localStorage.setItem(KEY, JSON.stringify({ v: v, t: Date.now() })); } catch (e) {}
    })
    .catch(function () {
      if (cached) return;
      var live = document.getElementById('chess-live');
      if (live) live.remove();
    });
})();


/* ================================================================
   8. GITHUB CONTRIBUTION GRAPH
   GitHub has no unauthenticated endpoint for the contribution
   calendar, so this uses github-contributions-api.jogruber.de, a
   public proxy that scrapes the profile page. Cached in localStorage
   for an hour. If the request fails, the whole subsection is removed.

   Layout matches GitHub: one column per week, Sunday at the top.
================================================================ */
(function () {
  var box = document.getElementById('github-graph');
  if (!box) return;

  var USER = 'oluwafisayomi-balogun';
  var KEY = 'gh-contrib';
  var TTL = 60 * 60 * 1000;
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function render(d) {
    var days = d.contributions;
    var cells = box.querySelector('.gh-cells');
    var months = box.querySelector('.gh-months');
    var frag = document.createDocumentFragment();

    // Blank cells so the first day lands on its weekday row
    var lead = new Date(days[0].date + 'T00:00:00Z').getUTCDay();
    for (var i = 0; i < lead; i++) {
      var pad = document.createElement('span');
      pad.className = 'gh-cell';
      pad.style.visibility = 'hidden';
      frag.appendChild(pad);
    }

    var totalWeeks = Math.ceil((lead + days.length) / 7);
    box.style.setProperty('--gh-weeks', totalWeeks);
    var lastMonth = -1;
    days.forEach(function (day, i) {
      var date = new Date(day.date + 'T00:00:00Z');
      var cell = document.createElement('span');
      cell.className = 'gh-cell';
      cell.dataset.level = day.level;
      cell.title = day.count + ' contribution' + (day.count === 1 ? '' : 's') +
        ' on ' + MONTHS[date.getUTCMonth()] + ' ' + date.getUTCDate();
      frag.appendChild(cell);

      // Label a month at the first week column it appears in, skipping
      // labels that would collide at the very start or end.
      var m = date.getUTCMonth();
      if (m !== lastMonth) {
        var week = Math.floor((lead + i) / 7);
        if (lastMonth !== -1 || date.getUTCDate() < 8) {
          if (week < totalWeeks - 2) {
            var label = document.createElement('span');
            label.textContent = MONTHS[m];
            label.style.gridColumn = week + 1;
            months.appendChild(label);
          }
        }
        lastMonth = m;
      }
    });
    cells.appendChild(frag);

    box.querySelector('.gh-total').textContent =
      d.total.lastYear + ' contributions in the last year';

    // Most recent weeks matter most: start scrolled to the right
    var scroller = box.querySelector('.gh-scroll');
    scroller.scrollLeft = scroller.scrollWidth;
  }

  try {
    var c = JSON.parse(localStorage.getItem(KEY));
    if (c && Date.now() - c.t < TTL) { render(c.v); return; }
  } catch (e) {}

  fetch('https://github-contributions-api.jogruber.de/v4/' + USER + '?y=last')
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) {
      if (!d.contributions || !d.contributions.length) throw new Error('no data');
      render(d);
      try { localStorage.setItem(KEY, JSON.stringify({ v: d, t: Date.now() })); } catch (e) {}
    })
    .catch(function () { box.remove(); });
})();


/* ================================================================
   9. LAGOS LOCAL TIME
   Shows the current time in Lagos inside the hero sentence, so
   visitors in other time zones can see my hours at a glance.
   Hidden in the HTML until this runs, so no-JS visitors just see
   "Nigeria (WAT)". Re-renders every 15s to stay on the minute.
================================================================ */
(function () {
  var wrap = document.getElementById('lagos-time');
  if (!wrap) return;
  var clock = wrap.querySelector('.lagos-clock');
  var fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Lagos',
    hour: 'numeric',
    minute: '2-digit',
  });

  function tick() {
    var now = new Date();
    clock.textContent = fmt.format(now);
    clock.dateTime = now.toISOString();
  }

  tick();
  wrap.hidden = false;
  setInterval(tick, 15 * 1000);
})();


/* ================================================================
   10. FOOTER YEAR
   Keeps the © year current. The HTML holds a hard-coded year as
   the fallback for no-JS visitors.
================================================================ */
document.querySelectorAll('.footer-year').forEach(function (el) {
  el.textContent = new Date().getFullYear();
});


/* ================================================================
   11. PAGE-LEAVE LOADING BAR
   On a slow mobile connection the old page can sit on screen for a
   few seconds after tapping a link to another page, with the
   browser's own progress bar barely moving: so people tap again.
   This shows an animated bar at the top the instant they tap.

   Only for same-site links to a different page: not new tabs,
   not #anchors on this page, not mailto:. Cleared on pageshow so
   it's gone when coming back via the back button.
================================================================ */
(function () {
  var bar = document.createElement('div');
  bar.className = 'page-loading';
  bar.setAttribute('aria-hidden', 'true');
  document.body.appendChild(bar);

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var link = e.target.closest('a[href]');
    if (!link || link.target === '_blank' || link.hasAttribute('download')) return;
    var url = new URL(link.href, location.href);
    if (url.origin !== location.origin) return;
    if (url.pathname === location.pathname && url.search === location.search) return;
    root.classList.add('is-leaving');
  });

  window.addEventListener('pageshow', function () {
    root.classList.remove('is-leaving');
  });
})();


/* ================================================================
   12. COPY THE EMAIL ADDRESS
   For visitors whose browser has no email app set up. The button is
   hidden in the HTML and only shown where copying can work.
================================================================ */
document.querySelectorAll('[data-copy]').forEach((btn) => {
  if (!navigator.clipboard) return;
  const text = btn.textContent;
  let timer;
  btn.hidden = false;
  btn.setAttribute('aria-live', 'polite');
  btn.addEventListener('click', () => {
    navigator.clipboard.writeText(btn.dataset.copy).then(
      () => { btn.textContent = 'Copied'; },
      () => { btn.textContent = btn.dataset.copy; } // blocked: show it to select by hand
    );
    clearTimeout(timer);
    timer = setTimeout(() => { btn.textContent = text; }, 2500);
  });
});
