/* ================================================================
   LIVE RATES
   File: js/rates.js   (/projects/exchange-rate-telegram-bot/)

   Asks open.er-api.com, the bot's own source, for one base currency
   and lists it the way the bot does: five common currencies plus the
   naira, four decimals below 100 and two above. Nothing is requested
   until a button is pressed. Each answer is kept until the page closes.
================================================================ */
(function () {
  const box = document.querySelector('[data-rates]');
  if (!box) return;

  const QUICK = ['USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD'];
  const out = box.querySelector('[data-rates-out]');
  const buttons = box.querySelectorAll('[data-base]');
  const answers = {};
  let latest = '';

  const amount = (n) => {
    const digits = n < 100 ? 4 : 2;
    return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  };

  function show(base, data) {
    const date = new Date(data.time_last_update_unix * 1000).toLocaleDateString('en-GB', {
      day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
    });
    const table = document.createElement('table');
    table.createCaption().textContent = '1 ' + base + ' on ' + date;
    [...QUICK, 'NGN'].filter((code) => code !== base && data.rates[code]).forEach((code) => {
      const row = table.insertRow();
      const th = document.createElement('th');
      th.scope = 'row';
      th.textContent = code;
      row.append(th);
      row.insertCell().textContent = amount(data.rates[code]);
    });
    out.replaceChildren(table);
  }

  async function pick(base) {
    latest = base;
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.base === base)));
    if (!answers[base]) {
      out.textContent = 'Fetching rates for ' + base;
      try {
        const res = await fetch('https://open.er-api.com/v6/latest/' + base, { signal: AbortSignal.timeout(10000) });
        const data = await res.json();
        if (data.result !== 'success') throw new Error(data['error-type'] || res.status);
        answers[base] = data;
      } catch (err) {
        console.error('Rates:', err);
        if (latest === base) out.textContent = 'The rates did not load. Pick a currency to try again.';
        return;
      }
    }
    if (latest === base) show(base, answers[base]); // ignore answers to older presses
  }

  buttons.forEach((b) => b.addEventListener('click', () => pick(b.dataset.base)));
})();
