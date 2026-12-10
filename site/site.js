// 2600 Ways website: menu, download for your system, game filters, game clips, trailer, fullscreen play.
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // mobile menu
  const btn = $('.menu-btn'), nav = $('#nav');
  btn?.addEventListener('click', () => { const o = nav.classList.toggle('open'); btn.setAttribute('aria-expanded', o); });

  // which system is this? Best practice: ask the browser through User-Agent Client Hints (platform, CPU
  // architecture, form factor) where it has them (Chromium browsers), fall back to the user agent string and
  // navigator.platform elsewhere, and always leave a visible way to pick another download. A first guess is
  // made at once; the high-entropy hints arrive a moment later and may correct it.
  const ua = navigator.userAgent, lua = ua.toLowerCase(), uad = navigator.userAgentData;
  const navPlat = (navigator.platform || '').toLowerCase(), touch = navigator.maxTouchPoints > 0;
  const detect = (h = {}) => {
    const plat = (h.platform || uad?.platform || '').toLowerCase();   // client hint: "Android", "Linux", "Windows"…
    // CPU: the architecture hint when there is one, else navigator.platform ("Linux aarch64", "Linux armv8l")
    const arm = h.architecture ? h.architecture === 'arm' : /aarch64|arm/.test(navPlat + ' ' + lua);
    const linux = /linux/.test(plat + ' ' + navPlat + ' ' + lua);
    const handheldForm = (h.formFactors || []).some(f => /tablet|mobile/i.test(f));
    // Android tablets ask for the desktop site and claim "X11; Linux x86_64": the platform hint still says
    // Android, the form-factor hint says Tablet, or it is a Linux touchscreen on an ARM chip
    const android = /Android/i.test(ua) || plat === 'android' || (linux && (handheldForm || (touch && arm)));
    // SteamOS: Steam's own browser says so; Firefox in Desktop Mode only says Linux, so also take an x86
    // Linux touchscreen with the Steam Deck's 1280x800 screen as SteamOS
    const deckScreen = touch && !arm && Math.max(screen.width, screen.height) === 1280 && Math.min(screen.width, screen.height) === 800;
    if (/SteamOS|Steam Deck|Valve/i.test(ua) || (!android && /Linux/i.test(ua) && deckScreen)) return 'deck';
    if (android) return 'android';
    if (/iPhone|iPad|iPod/i.test(ua) || plat === 'ios' || (/Mac/.test(ua) && touch && navigator.maxTouchPoints > 1)) return 'web';
    if (plat === 'windows' || /win/.test(navPlat) || /Windows/i.test(ua)) return 'windows';
    if (plat === 'macos' || /mac/.test(navPlat) || /Mac OS X/i.test(ua)) return 'mac';
    if (plat === 'chrome os' || plat === 'chromeos' || /CrOS/i.test(ua)) return 'web';
    if (linux && arm) return 'arm';
    if (/Fedora|Red Hat|SUSE/i.test(ua)) return 'rpm';
    if (/Ubuntu|Debian|Mint/i.test(ua)) return 'deb';
    if (linux) return 'linux';
    return null;
  };
  const names = { windows: 'Windows', mac: 'macOS', deck: 'SteamOS', deb: 'Ubuntu', rpm: 'Fedora', linux: 'Linux', arm: 'ARM Linux', android: 'Android', web: 'offline play' };
  const main = $('#dl-main'), other = $('#dl-other');
  const show = os => {
    $$('.dl.mine').forEach(c => c.classList.remove('mine'));
    const card = os && $(`.dl[data-os="${os}"]`);
    if (card) card.classList.add('mine');
    // home page: the big button fetches the file for this system straight away, and the link next to it
    // says which system we guessed, so anyone we got wrong can pick another file
    const f = main && os && JSON.parse(main.dataset.dl || '{}')[os];
    if (!f) return;
    main.href = f[0];
    main.querySelector('.bl').textContent = `⬇ Download for ${names[os]}`;
    main.querySelector('.bs').textContent = `all 20 games${f[2] ? ' · ' + f[2] : ', one file'}`;
    if (other) other.textContent = os === 'web' ? 'want an app? all downloads' : `not on ${names[os]}? all downloads`;
  };
  let os = detect();
  show(os);
  uad?.getHighEntropyValues?.(['platform', 'architecture', 'bitness', 'formFactors'])
    .then(h => { const better = detect(h); if (better && better !== os) show(os = better); })
    .catch(() => {});  // hints refused (Permissions-Policy or the browser's choice): keep the first guess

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

  // play page. The game lives in a frame, and browsers only send keys to a frame that has focus: a visitor who
  // clicked beside the game (or whose browser refused the focus on load) used to press keys and get nothing.
  // Now a key pressed on the page itself is passed into the game and the game takes the focus, so the very
  // first key counts; Tab, shortcuts and keys meant for a link or button on the page are left alone.
  // The line above the game says whether the keyboard is going to the game.
  const frame = $('#game'), kb = $('#kb');
  if (frame) {
    const inGame = () => document.activeElement === frame;
    const mark = () => kb?.classList.toggle('ready', inGame() && document.hasFocus());
    const give = () => { try { frame.contentWindow.focus(); } catch (_) {} frame.focus(); mark(); };
    const pass = (e) => {
      if (inGame() || e.ctrlKey || e.metaKey || e.altKey || e.key === 'Tab' || e.key === 'Escape') return;
      if (e.target.closest?.('a, button, summary, input, select, textarea, [contenteditable]')) return;
      const w = frame.contentWindow;
      if (!w?.KeyboardEvent) return;  // not loaded yet
      e.preventDefault();  // no page scrolling on Space and the arrows
      // focus first: moving the focus can blur the game's window, and the game forgets held keys on blur
      if (e.type === 'keydown') give();
      try { w.dispatchEvent(new w.KeyboardEvent(e.type, { key: e.key, code: e.code, repeat: e.repeat, bubbles: true })); } catch (_) {}
    };
    document.addEventListener('keydown', pass);
    document.addEventListener('keyup', pass);
    $('#fs')?.addEventListener('click', () => { (frame.requestFullscreen || frame.webkitRequestFullscreen)?.call(frame); give(); });
    // The game sizes itself to its window. On a first visit the frame can start at the browser's default
    // 300x150 before the page's style arrives, and the game then sometimes stayed that small in one corner:
    // tell it to measure again whenever the frame's size changes.
    const measure = () => { try { frame.contentWindow.dispatchEvent(new Event('resize')); } catch (_) {} };
    new ResizeObserver(measure).observe(frame);
    frame.addEventListener('load', () => { measure(); give(); });
    window.addEventListener('blur', () => setTimeout(mark));  // focus moved into the game, or to another window
    window.addEventListener('focus', mark);
    document.addEventListener('focusin', mark);
    setInterval(mark, 1000);  // a click inside the frame fires nothing out here in some browsers
    mark();
  }
})();
