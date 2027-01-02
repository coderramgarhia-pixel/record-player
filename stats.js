// Visit counters. GoatCounter uses no cookies and always runs. Google Analytics sets cookies, so it waits for a yes.
(() => {
  const GOAT = 'recordplayer', GA = 'G-0XTTYLN32C', KEY = 'record-player-stats';
  const load = (src, data = {}) => {
    const s = Object.assign(document.createElement('script'), { src, async: true });
    Object.assign(s.dataset, data);
    document.head.append(s);
  };
  const read = () => { try { return localStorage.getItem(KEY); } catch { return 'no'; } };

  if (GOAT) load('https://gc.zgo.at/count.js', { goatcounter: `https://${GOAT}.goatcounter.com/count` });

  const google = () => {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { dataLayer.push(arguments); };
    gtag('js', new Date());
    gtag('config', GA);
    load('https://www.googletagmanager.com/gtag/js?id=' + GA);
  };
  // The download buttons carry GoatCounter's own attribute, Google gets the same event name.
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-goatcounter-click]');
    if (a && window.gtag) gtag('event', a.dataset.goatcounterClick);
  });
  if (GA && read() === 'yes') google();

  // The web player has no footer and shows no question: there Google runs only after a yes on another page.
  const foot = document.querySelector('footer .wrap');
  if (!GA || !foot) return;
  const box = document.createElement('section');
  box.className = 'ask';
  box.setAttribute('aria-label', 'Cookie choice');
  box.innerHTML = '<p>May this website use Google Analytics cookies to see how people find it? The app itself never tracks you.</p><button value="yes">Allow</button><button value="no">No thanks</button>';
  box.onclick = e => {
    const answer = e.target.value, before = read();
    if (!answer) return;
    try { localStorage.setItem(KEY, answer); } catch {}
    box.hidden = true;
    if (answer === 'yes' && before !== 'yes') google();
    if (answer === 'no' && before === 'yes') {
      for (const c of document.cookie.split('; ')) if (c.startsWith('_ga')) document.cookie = `${c.split('=')[0]}=; path=/; domain=${location.hostname}; max-age=0`;
      location.reload();
    }
  };
  box.hidden = !!read();
  document.body.append(box);
  const again = Object.assign(document.createElement('button'), { textContent: 'Cookie choice', className: 'plain' });
  again.onclick = () => { box.hidden = false; box.querySelector('button').focus(); };
  foot.append(again);
})();
