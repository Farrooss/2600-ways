// 2600 Ways website: menu, download for your system, game filters, game clips, trailer, fullscreen play.
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // mobile menu
  const btn = $('.menu-btn'), nav = $('#nav');
  btn?.addEventListener('click', () => { const o = nav.classList.toggle('open'); btn.setAttribute('aria-expanded', o); });

  // which system is this?
  const ua = navigator.userAgent, plat = (navigator.userAgentData?.platform || navigator.platform || '').toLowerCase();
  let os = null;
  // SteamOS: Steam's own browser says so; Firefox in Desktop Mode only says Linux, so also take a
  // Linux touchscreen with the Steam Deck's 1280x800 screen as SteamOS
  // Android tablets: Chrome, Samsung Internet and Firefox ask for the desktop site there and then claim
  // "X11; Linux x86_64", but the platform still says Android or an ARM chip, and the screen is a touchscreen
  const touch = navigator.maxTouchPoints > 0, armChip = /aarch64|arm/.test(plat);
  const androidTab = plat === 'android' || (/Linux/i.test(ua) && touch && armChip);
  const deckScreen = touch && !armChip && Math.max(screen.width, screen.height) === 1280 && Math.min(screen.width, screen.height) === 800;
  if (/SteamOS|Steam Deck|Valve/i.test(ua) || (/Linux/i.test(ua) && !/Android/i.test(ua) && !androidTab && deckScreen)) os = 'deck';
  else if (/Android/i.test(ua) || androidTab) os = 'android';
  else if (/iPhone|iPad|iPod/i.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1)) os = 'web';
  else if (/win/.test(plat) || /Windows/i.test(ua)) os = 'windows';
  else if (/mac/.test(plat) || /Mac OS X/i.test(ua)) os = 'mac';
  else if (/CrOS/i.test(ua)) os = 'web';
  else if (/aarch64|arm64|armv8/i.test(ua + ' ' + plat)) os = 'arm';
  else if (/Fedora|Red Hat|SUSE/i.test(ua)) os = 'rpm';
  else if (/Ubuntu|Debian|Mint/i.test(ua)) os = 'deb';
  else if (/linux/.test(plat) || /Linux/i.test(ua)) os = 'linux';
  const card = os && $(`.dl[data-os="${os}"]`);
  if (card) card.classList.add('mine');
  // home page: the big button fetches the file for this system straight away
  const main = $('#dl-main');
  if (main && os) {
    const files = JSON.parse(main.dataset.dl || '{}'), f = files[os];
    const names = { windows: 'Windows', mac: 'macOS', deck: 'SteamOS', deb: 'Ubuntu', rpm: 'Fedora', linux: 'Linux', arm: 'ARM Linux', android: 'Android', web: 'offline play' };
    if (f) { main.href = f[0]; main.querySelector('.bl').textContent = `⬇ Download for ${names[os]}`; main.querySelector('.bs').textContent = `all 20 games${f[2] ? ' · ' + f[2] : ', one file'}`; }
  }

  // game filters
  $$('.filters').forEach(f => f.addEventListener('click', e => {
    const c = e.target.closest('.chip'); if (!c) return;
    $$('.chip', f).forEach(x => x.classList.toggle('on', x === c));
    const k = c.dataset.filter, grid = f.nextElementSibling;
    $$('.game', grid).forEach(g => g.classList.toggle('hide', k !== 'all' && !g.dataset.flags.split(' ').includes(k)));
  }));

  // game clips: play on hover with a mouse; on touch screens, play the cards that are in view (two at most)
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData;
  const vids = $$('video.clip');
  const play = (v) => { if (!v.src) v.src = v.dataset.src; v.play().then(() => v.classList.add('on')).catch(() => {}); };
  const stop = (v) => { v.pause(); v.classList.toggle('on', false); };
  if (!still && vids.length) {
    if (matchMedia('(hover: hover)').matches) {
      vids.forEach(v => {
        const g = v.closest('.game');
        g.addEventListener('mouseenter', () => play(v)); g.addEventListener('mouseleave', () => stop(v));
        g.addEventListener('focus', () => play(v)); g.addEventListener('blur', () => stop(v));
      });
    } else {
      const seen = new Map();
      const io = new IntersectionObserver(es => {
        es.forEach(e => seen.set(e.target, e.intersectionRatio));
        const best = [...seen].filter(([, r]) => r >= 0.6).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([v]) => v);
        vids.forEach(v => (best.includes(v) ? play(v) : stop(v)));
      }, { threshold: [0, 0.6, 0.9, 1] });
      vids.forEach(v => io.observe(v));
    }
  }

  // trailer: loaded only when asked for
  const dlg = $('#trailer');
  $$('[data-trailer]').forEach(b => b.addEventListener('click', () => {
    const v = $('video', dlg); if (!v.src) v.src = v.dataset.src;
    dlg.showModal(); v.play().catch(() => {});
  }));
  dlg?.addEventListener('close', () => $('video', dlg).pause());
  dlg?.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });

  // play page
  const frame = $('#game');
  $('#fs')?.addEventListener('click', () => { (frame.requestFullscreen || frame.webkitRequestFullscreen)?.call(frame); frame.focus(); });
  frame?.addEventListener('load', () => frame.focus());
})();
