// 2600 Ways website: menu, download for your system, game filters, GIF on hover, fullscreen play.
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // mobile menu
  const btn = $('.menu-btn'), nav = $('#nav');
  btn?.addEventListener('click', () => { const o = nav.classList.toggle('open'); btn.setAttribute('aria-expanded', o); });

  // which system is this?
  const ua = navigator.userAgent, plat = (navigator.userAgentData?.platform || navigator.platform || '').toLowerCase();
  let os = null;
  if (/SteamOS|Steam Deck|Valve/i.test(ua)) os = 'deck';
  else if (/Android/i.test(ua)) os = 'android';
  else if (/iPhone|iPad|iPod/i.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1)) os = 'web';
  else if (/win/.test(plat) || /Windows/i.test(ua)) os = 'windows';
  else if (/mac/.test(plat) || /Mac OS X/i.test(ua)) os = 'mac';
  else if (/CrOS/i.test(ua)) os = 'web';
  else if (/Fedora|Red Hat|SUSE/i.test(ua)) os = 'rpm';
  else if (/Ubuntu|Debian|Mint/i.test(ua)) os = 'deb';
  else if (/linux/.test(plat) || /Linux/i.test(ua)) os = 'linux';
  const card = os && $(`.dl[data-os="${os}"]`);
  if (card) {
    card.classList.add('mine');
    const main = $('#dl-main'), a = $('.btn-dl', card);
    if (main && a) {
      const names = { windows: 'Windows', mac: 'macOS', deck: 'Steam Deck', deb: 'Ubuntu', rpm: 'Fedora', linux: 'Linux', android: 'Android' };
      main.href = a.href;
      main.textContent = os === 'web' ? '⬇ Download for offline play' : `⬇ Download for ${names[os]}`;
    }
  }

  // game filters
  $$('.filters').forEach(f => f.addEventListener('click', e => {
    const c = e.target.closest('.chip'); if (!c) return;
    $$('.chip', f).forEach(x => x.classList.toggle('on', x === c));
    const k = c.dataset.filter, grid = f.nextElementSibling;
    $$('.game', grid).forEach(g => g.classList.toggle('hide', k !== 'all' && !g.dataset.flags.split(' ').includes(k)));
  }));

  // play the GIF while hovered or focused (PNG otherwise, to save data); skipped when motion is reduced
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && matchMedia('(hover: hover)').matches) {
    $$('.game').forEach(g => {
      const img = $('img[data-gif]', g); if (!img) return;
      const still = img.src, on = () => { img.src = img.dataset.gif; }, off = () => { img.src = still; };
      g.addEventListener('mouseenter', on); g.addEventListener('mouseleave', off);
      g.addEventListener('focus', on); g.addEventListener('blur', off);
    });
  }

  // play page
  const frame = $('#game');
  $('#fs')?.addEventListener('click', () => { (frame.requestFullscreen || frame.webkitRequestFullscreen)?.call(frame); frame.focus(); });
  frame?.addEventListener('load', () => frame.focus());
})();
