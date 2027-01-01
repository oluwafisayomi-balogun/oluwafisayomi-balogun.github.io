/* ================================================================
   RELEASES FILTER
   File: js/releases.js   (/releases/)

   One button per project. The choice goes in the address, such as
   /releases/?project=queue-guard, so project pages can link to it.
   Opening and closing an entry is plain HTML (<details>).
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
    // Always leave something open to read.
    const visible = releases.filter((r) => !r.hidden);
    if (visible.length && !visible.some((r) => r.open)) visible[0].open = true;
    return choice;
  }

  buttons.forEach((b) => b.addEventListener('click', () => {
    const choice = show(b.dataset.show);
    history.replaceState(null, '', choice === 'all' ? location.pathname : `?project=${choice}`);
  }));

  show(new URLSearchParams(location.search).get('project'));

  // A link to one release, such as /releases/#queue-guard-2026-11-08, opens it.
  const linked = location.hash && document.getElementById(location.hash.slice(1));
  if (linked && linked.matches('.release')) linked.open = true;
})();
