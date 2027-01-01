/* ================================================================
   RELEASES FILTER
   File: js/releases.js   (/releases/)

   One button per project. The choice goes in the address, such as
   /releases/?project=queue-guard, so project pages can link to it.
   The top row of an entry opens and closes it in plain HTML (<details>).
   This makes the rest of the box do the same.
================================================================ */
(function () {
  const buttons = [...document.querySelectorAll('[data-show]')];
  const releases = [...document.querySelectorAll('.release[data-project]')];
  if (!buttons.length) return;

  function show(project) {
    const known = buttons.some((b) => b.dataset.show === project);
    const choice = known ? project : 'all';
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.show === choice)));
    releases.forEach((r) => { r.hidden = choice !== 'all' && r.dataset.project !== choice; });
    return choice;
  }

  buttons.forEach((b) => b.addEventListener('click', () => {
    const choice = show(b.dataset.show);
    history.replaceState(null, '', choice === 'all' ? location.pathname : `?project=${choice}`);
  }));

  show(new URLSearchParams(location.search).get('project'));

  releases.forEach((r) => r.addEventListener('click', (e) => {
    if (e.target.closest('summary, a')) return; // these already do their own thing
    if (String(getSelection()).trim()) return; // someone is selecting text to copy
    r.open = !r.open;
  }));
})();
