(function () {
  if (window.MG_LAYOUT) window.MG_LAYOUT.finish();
  var root = document.documentElement;
  var dict = window.MG_I18N;
  var games = window.MG_GAMES;
  var lang = dict[root.lang] ? root.lang : 'en';

  function t(key) {
    return (dict[lang] && dict[lang][key]) || dict.en[key] || key;
  }
  function save(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  /* ---------- Game cards ---------- */
  var grid = document.getElementById('game-grid');

  function renderGames() {
    renderMemes();
    if (!grid) return;
    grid.innerHTML = games.map(function (g) {
      var live = g.status === 'live' && g.url;
      return '' +
        '<article class="card">' +
          '<div class="thumb">' +
            (g.img
              ? '<img class="scene" src="' + g.img + '" alt="' + g.title + '" width="1277" height="1232">'
              : '<svg class="scene" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + g.scene + '</svg>' +
                '<span class="title-art" aria-hidden="true">' + g.art + '</span>') +
            (live ? '' : '<span class="badge-soon">' + t('common.comingSoon') + '</span>') +
            '<span class="ribbon"><img src="/assets/lofi/head.webp" alt="">' + t('common.original') + '</span>' +
          '</div>' +
          '<div class="card-body">' +
            '<h3>' + g.title + '</h3>' +
            '<p>' + t('game.' + g.id + '.desc') + '</p>' +
            '<div class="card-foot">' +
              '<div class="tags">' + g.tags.map(function (k) { return '<span class="tag">' + t(k) + '</span>'; }).join('') + '</div>' +
              (live
                ? '<a class="play ready" href="' + g.url + '">▶ ' + t('common.play') + '</a>'
                : '<button type="button" class="play" data-soon="' + g.id + '">' + t('common.soon') + '</button>') +
            '</div>' +
          '</div>' +
        '</article>';
    }).join('');
    grid.classList.toggle('single', games.length === 1);
  }

  /* ---------- Meme cabinets ---------- */
  var memeGrid = document.getElementById('meme-grid');
  function renderMemes() {
    if (!memeGrid) return;
    memeGrid.innerHTML = (window.MG_MEMES || []).map(function (m, i) {
      if (m.slot) {
        return '' +
          '<article class="cabinet slot" style="--c:' + m.color + '">' +
            '<div class="screen"><span class="q">?</span><span class="num">#' + (i + 1) + '</span></div>' +
            '<h3>' + t('memes.slot') + '</h3>' +
            '<p>' + t('memes.slotText') + '</p>' +
            '<button type="button" class="play" data-claim>' + t('memes.slotBtn') + '</button>' +
          '</article>';
      }
      return '' +
        '<article class="cabinet" style="--c:' + m.color + '">' +
          '<div class="screen"><span class="q">' + m.ticker + '</span></div>' +
          '<h3>' + m.name + '</h3>' +
          (m.url ? '<a class="play ready" href="' + m.url + '">▶ ' + t('common.play') + '</a>'
                 : '<button type="button" class="play" data-soon="' + m.name + '">' + t('common.soon') + '</button>') +
        '</article>';
    }).join('');
  }

  /* ---------- Language ---------- */
  function applyLang(next) {
    lang = dict[next] ? next : 'en';
    root.lang = lang;
    document.querySelectorAll('[data-i18n]').forEach(function (el) { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll('[data-lang]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.lang === lang)); });
    renderGames();
    document.dispatchEvent(new CustomEvent('mg:lang', { detail: lang }));
  }
  document.querySelectorAll('[data-lang]').forEach(function (b) {
    b.addEventListener('click', function () { save('mg-lang', b.dataset.lang); applyLang(b.dataset.lang); });
  });

  /* ---------- Theme ---------- */
  var meta = document.querySelector('meta[name="theme-color"]');
  function applyTheme(th) {
    root.dataset.theme = th;
    if (meta) meta.content = th === 'dark' ? '#0b1328' : '#eaf5ff';
  }
  var themeBtn = document.getElementById('theme-toggle');
  if (themeBtn) themeBtn.addEventListener('click', function () {
    var next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    save('mg-theme', next);
    applyTheme(next);
  });
  applyTheme(root.dataset.theme || 'light');

  /* ---------- Toast ---------- */
  var toast = document.getElementById('toast');
  var toastTimer;
  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove('show'); }, 2400);
  }
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-soon]')) showToast(t('toast.soon'));
    else if (e.target.closest('[data-claim]')) showToast(t('toast.claim'));
    else if (e.target.closest('.soon-link')) showToast(t('toast.tg'));
    else if (e.target.closest('[data-wallet-soon]')) showToast(t('toast.wallet'));
  });

  // Shared with auth.js
  window.MG_T = t;
  window.MG_TOAST = showToast;
  /* ---------- Hero parallax ---------- */
  var heroArt = document.getElementById('hero-art');
  if (heroArt && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    var layers = heroArt.querySelectorAll('[data-depth]');
    var px = 0, py = 0, sy = 0, raf = 0;
    function paint() {
      raf = 0;
      layers.forEach(function (l) {
        var d = parseFloat(l.dataset.depth);
        l.style.transform = 'translate3d(' + (px * 14 * d) + 'px,' + (py * 10 * d + sy * d * -0.12) + 'px,0) scale(1.08)';
      });
    }
    function queue() { if (!raf) raf = requestAnimationFrame(paint); }
    heroArt.addEventListener('pointermove', function (e) {
      var r = heroArt.getBoundingClientRect();
      px = (e.clientX - r.left) / r.width - 0.5;
      py = (e.clientY - r.top) / r.height - 0.5;
      queue();
    });
    heroArt.addEventListener('pointerleave', function () { px = py = 0; queue(); });
    window.addEventListener('scroll', function () { sy = Math.min(window.scrollY, 600); queue(); }, { passive: true });
    paint();
  }

  var yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ---------- Snowfall ---------- */
  var canvas = document.getElementById('snow');
  if (!canvas) { applyLang(lang); return; }
  var ctx = canvas.getContext('2d');
  var flakes = [];
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var w, h, dpr;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var target = Math.round(Math.min(110, w * h / 14000));
    while (flakes.length < target) flakes.push(newFlake(true));
    flakes.length = target;
  }
  function newFlake(anywhere) {
    return {
      x: Math.random() * w,
      y: anywhere ? Math.random() * h : -10,
      r: 1 + Math.random() * 2.8,
      s: 0.3 + Math.random() * 0.9,
      d: Math.random() * Math.PI * 2
    };
  }
  function draw() {
    ctx.clearRect(0, 0, w, h);
    var styles = getComputedStyle(root);
    ctx.fillStyle = styles.getPropertyValue('--snow').trim() || '#fff';
    ctx.strokeStyle = styles.getPropertyValue('--snow-edge').trim() || 'transparent';
    ctx.lineWidth = 1;
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  function step() {
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      f.d += 0.01;
      f.y += f.s;
      f.x += Math.sin(f.d) * 0.4;
      if (f.y > h + 10) flakes[i] = newFlake(false);
    }
    draw();
    requestAnimationFrame(step);
  }
  window.addEventListener('resize', resize);
  resize();
  if (reduce) draw(); else requestAnimationFrame(step);

  applyLang(lang);
})();
