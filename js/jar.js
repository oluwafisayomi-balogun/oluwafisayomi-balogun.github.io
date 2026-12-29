/* ================================================================
   PRACTICE JAR
   File: js/jar.js   (/projects/good-things-jar/)

   Write a note, watch it fold twice and drop into the jar. A small
   version of the app's own animation: the browser's animation API
   and fixed resting places, with no physics library. Nothing typed
   here is saved or sent.
================================================================ */
(function () {
  const box = document.querySelector('[data-jar]');
  if (!box || !box.animate) return;

  const card = box.querySelector('.jar-card');
  const input = card.querySelector('textarea');
  const button = box.querySelector('button');
  const status = box.querySelector('[data-jar-status]');
  const svg = box.querySelector('svg');
  const pile = svg.querySelector('.jar-notes');
  const lid = svg.querySelector('.jar-lid');
  const glass = svg.querySelector('.jar-body');

  const PAPERS = ['#bcc9a6', '#e8b9ae', '#ebc872', '#b5ccd8'];
  const TILTS = [-6, 11, -14, 5, 17, -10, 8, -18, 13, -4];
  const COLUMNS = [2, 0, 4, 1, 3];
  const STARTERS = 7; // notes already in the jar
  const FULL = 25;
  const MOUTH = { x: 160, y: 58, tilt: 5 };
  const LID_OPEN = 'translate(-6px, -20px) rotate(-26deg)';

  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const at = (p, lift = 0) => 'translate(' + p.x + 'px, ' + (p.y - lift) + 'px) rotate(' + p.tilt + 'deg)';
  const play = (el, frames, options) => el.animate(frames, { fill: 'forwards', ...options }).finished;
  /** End the animation, leaving the note where its own style puts it. This keeps it sharp. */
  const settle = (note) => note.getAnimations().forEach((a) => a.cancel());
  let count = 0;

  /** Where the nth note rests, in the drawing's own units. */
  function spot(n) {
    const row = Math.floor(n / 5);
    return {
      x: 160 + (COLUMNS[n % 5] - 2) * 38 + (row % 2 ? 4 : -4),
      y: 283 - row * 23 - (n % 3) * 2,
      tilt: TILTS[(n * 3 + row) % 10],
    };
  }

  function addNote(color) {
    const note = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    note.innerHTML = '<rect x="-21" y="-13" width="42" height="26"/><path d="M0 -13V13"/>';
    note.style.setProperty('--paper', color);
    const rest = spot(count++);
    note.style.transform = at(rest);
    pile.append(note);
    return { note, rest };
  }

  function paint() {
    card.style.setProperty('--paper', PAPERS[count % 4]);
  }

  function piece(cls, parent, rect) {
    const el = document.createElement('div');
    el.className = cls;
    if (rect) Object.assign(el.style, { left: rect[0] + 'px', top: rect[1] + 'px', width: rect[2] + 'px', height: rect[3] + 'px' });
    parent.append(el);
    return el;
  }

  /** The written side of the card, cut to one part of it. */
  function written(parent, rect, w, h) {
    const words = piece('jar-words', parent, [-rect[0], -rect[1], w, h]);
    words.textContent = input.value;
  }

  /** Fold the card in half twice. Gives back the small packet. */
  async function fold(w, h) {
    const sheet = piece('jar-fold', card, [0, 0, w, h]);
    const timing = { duration: 340, easing: 'cubic-bezier(.45, .05, .35, 1)' };
    input.style.visibility = 'hidden';
    card.classList.add('is-folding');

    // the top half comes down over the bottom half
    const top = [0, 0, w, h / 2];
    const bottom = [0, h / 2, w, h / 2];
    const still = piece('jar-piece', sheet, bottom);
    written(still, bottom, w, h);
    const flap = piece('jar-flap', sheet, top);
    flap.style.transformOrigin = '50% 100%';
    written(piece('jar-face', flap), top, w, h);
    piece('jar-face jar-under', flap).style.transform = 'rotateX(180deg)';
    await play(flap, [{ transform: 'none' }, { transform: 'rotateX(-180deg)' }], timing);

    // the right half comes over the left half
    sheet.replaceChildren();
    piece('jar-piece jar-under', sheet, [0, h / 2, w / 2, h / 2]);
    const side = piece('jar-flap', sheet, [w / 2, h / 2, w / 2, h / 2]);
    side.style.transformOrigin = '0 50%';
    piece('jar-face jar-under', side);
    piece('jar-face jar-under', side).style.transform = 'rotateY(180deg)';
    await play(side, [{ transform: 'none' }, { transform: 'rotateY(-180deg)' }], timing);

    sheet.replaceChildren();
    return piece('jar-piece jar-under', sheet, [0, h / 2, w / 2, h / 2]);
  }

  /** Lift the packet over to the mouth of the jar, shrinking to its size inside. */
  async function carry(packet) {
    const from = packet.getBoundingClientRect();
    const jar = svg.getBoundingClientRect();
    const view = svg.viewBox.baseVal;
    const scale = jar.width / view.width;
    const x = jar.left + (MOUTH.x - view.x) * scale - (from.left + from.width / 2);
    const y = jar.top + (MOUTH.y - view.y) * scale - (from.top + from.height / 2);
    play(lid, [{ transform: 'none' }, { transform: LID_OPEN }], { duration: 260, delay: 260, easing: 'ease-out' });
    await play(packet, [
      { transform: 'none', easing: 'cubic-bezier(.2, .7, .3, 1)' },
      { transform: 'translate(0, -18px) rotate(-6deg) scale(1.04)', offset: 0.28, easing: 'cubic-bezier(.5, 0, .6, 1)' },
      { transform: 'translate(' + x + 'px, ' + y + 'px) rotate(' + MOUTH.tilt + 'deg) scale(' + (42 * scale) / from.width + ', ' + (26 * scale) / from.height + ')' },
    ], { duration: 760 });
  }

  /** Let go: fall, one small bounce, rest. */
  async function drop(color) {
    const { note, rest } = addNote(color);
    const falling = play(note, [
      { transform: at(MOUTH), easing: 'cubic-bezier(.5, 0, .9, .7)' },
      { transform: at({ ...rest, tilt: rest.tilt - 9 }), offset: 0.62, easing: 'ease-out' },
      { transform: at(rest, 9), offset: 0.8, easing: 'ease-in' },
      { transform: at(rest) },
    ], { duration: 720 });
    play(lid, [{ transform: LID_OPEN }, { transform: 'none' }], { duration: 280, delay: 260, easing: 'ease-in-out', fill: 'both' });
    glass.animate([{ transform: 'none' }, { transform: 'rotate(1.2deg)' }, { transform: 'rotate(-.8deg)' }, { transform: 'none' }], { duration: 420, delay: 440, easing: 'ease-out' });
    await falling;
    settle(note);
  }

  /** A full jar empties back to the notes it started with. */
  async function makeRoom() {
    if (count < FULL) return;
    const extra = [...pile.children].slice(STARTERS);
    await Promise.all(extra.map((n) => play(n, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 })));
    extra.forEach((n) => n.remove());
    count = STARTERS;
  }

  async function send() {
    if (button.getAttribute('aria-disabled') === 'true') return;
    if (!input.value.trim()) {
      status.textContent = 'Write something on the note first.';
      input.focus();
      return;
    }
    button.setAttribute('aria-disabled', 'true');
    input.readOnly = true;
    status.textContent = '';
    try {
      await makeRoom();
      const color = card.style.getPropertyValue('--paper');
      if (reduced()) {
        const { note } = addNote(color);
        await play(note, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
        settle(note);
      } else {
        const packet = await fold(card.clientWidth, card.clientHeight);
        await carry(packet);
        packet.remove();
        await drop(color);
      }
      input.value = '';
      status.textContent = 'Your note is in. In the app, it stays sealed until the jar opens.';
    } finally {
      card.querySelector('.jar-fold')?.remove();
      card.classList.remove('is-folding');
      input.style.visibility = '';
      input.readOnly = false;
      button.removeAttribute('aria-disabled');
      paint();
      if (!reduced()) card.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
    }
  }

  for (let i = 0; i < STARTERS; i++) addNote(PAPERS[(i * 3) % 4]);
  paint();
  button.addEventListener('click', send);
})();
