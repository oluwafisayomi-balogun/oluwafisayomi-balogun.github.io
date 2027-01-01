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
    return choice;
  }

  buttons.forEach((b) => b.addEventListener('click', () => {
    const choice = show(b.dataset.show);
    history.replaceState(null, '', choice === 'all' ? location.pathname : `?project=${choice}`);
  }));

  show(new URLSearchParams(location.search).get('project'));
})();
