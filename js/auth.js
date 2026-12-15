/* Login (Google or email link) and the public leaderboard, via Supabase.
   Playing never needs an account; only submitting a score does.

   Games call:
     MG_AUTH.submitScore('surf', 1234, durationMs)
   It resolves { saved: true } when the score is on the board, or
   { saved: false, reason } when the player is a guest (the login dialog
   opens) or the request failed. */
(function () {
  var t = window.MG_T || function (k) { return k; };
  var toast = window.MG_TOAST || function () {};
  var cfg = window.MG_CONFIG || {};
  var sb = null;
  try {
    if (window.supabase && cfg.supabaseUrl && cfg.supabaseKey) {
      sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
    }
  } catch (e) { sb = null; }

  var GAME = 'surf';
  var user = null;
  var profile = null;
  var period = 'week';
  // The full leaderboard page can switch games (?game=moon opens Road to 100B).
  var askedGame = (location.search.match(/[?&]game=(moon|obby)\b/) || [])[1];
  var boardGame = askedGame || GAME;

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function safeImg(url) {
    return typeof url === 'string' && /^https:\/\//.test(url) ? url : '/assets/lofi/head.webp';
  }
  function redirectUrl() { return location.origin + location.pathname; }

  /* ---------- Dialog ---------- */
  var dialog = $('auth-dialog');
  var reasonEl = $('auth-reason');

  function openDialog(reason) {
    reasonEl.hidden = !reason;
    reasonEl.textContent = reason || '';
    $('auth-msg').textContent = '';
    $('auth-name-msg').textContent = '';
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }
  function closeDialog() {
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-auth-open]')) { e.preventDefault(); openDialog(); }
    else if (e.target.closest('[data-auth-close]')) closeDialog();
  });
  // Click on the backdrop closes the dialog.
  dialog.addEventListener('click', function (e) { if (e.target === dialog) closeDialog(); });

  /* ---------- Logged in / out UI ---------- */
  function paintUser() {
    var loggedIn = !!user;
    dialog.querySelector('.auth-out').hidden = loggedIn;
    dialog.querySelector('.auth-in').hidden = !loggedIn;

    var btn = $('login-btn');
    var who = btn && btn.querySelector('.who');
    var label = btn && btn.querySelector('.label');
    if (loggedIn) {
      var name = profile && profile.username ? profile.username : (user.email || '').split('@')[0];
      if (btn) {
        who.innerHTML = '<img src="' + esc(safeImg(profile && profile.avatar_url)) + '" alt="" referrerpolicy="no-referrer">';
        label.removeAttribute('data-i18n');
        label.textContent = name;
        btn.classList.add('in');
      }
      $('auth-email-show').textContent = user.email || '';
      $('auth-avatar').src = safeImg(profile && profile.avatar_url);
      $('auth-avatar').referrerPolicy = 'no-referrer';
      if (profile) $('auth-name-input').value = profile.username;
      if ($('rank-me')) {
        $('rank-me').removeAttribute('data-i18n');
        $('rank-me').textContent = t('rank.playingAs') + ' ' + name;
        $('rank-login').hidden = true;
      }
    } else {
      if (btn) {
        who.innerHTML = '<svg><use href="#i-user"/></svg>';
        label.setAttribute('data-i18n', 'auth.login');
        label.textContent = t('auth.login');
        btn.classList.remove('in');
      }
      if ($('rank-me')) {
        $('rank-me').setAttribute('data-i18n', 'rank.guest');
        $('rank-me').textContent = t('rank.guest');
        $('rank-login').hidden = false;
      }
    }
  }

  function loadProfile() {
    if (!sb || !user) { profile = null; return Promise.resolve(); }
    return sb.from('profiles').select('username, avatar_url').eq('id', user.id).maybeSingle()
      .then(function (res) { profile = res.data || null; })
      .catch(function () { profile = null; });
  }

  /* ---------- Login actions ---------- */
  // The open dialog sits above the toast, so speak inside it instead.
  function note(key, kind) {
    var msg = $('auth-msg');
    msg.className = 'auth-msg' + (kind ? ' ' + kind : '');
    msg.textContent = t(key);
  }

  $('auth-google').addEventListener('click', function () {
    if (!sb) return note('auth.offline', 'bad');
    if (!cfg.google) return note('auth.googleSoon');
    sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirectUrl() } })
      .then(function (res) { if (res.error) note('auth.failed', 'bad'); });
  });
  dialog.querySelector('[data-wallet-soon]').addEventListener('click', function (e) {
    e.stopPropagation();
    note('toast.wallet');
  });

  $('auth-email').addEventListener('submit', function (e) {
    e.preventDefault();
    var msg = $('auth-msg');
    var input = $('auth-email-input');
    var email = input.value.trim();
    if (!sb) { msg.textContent = t('auth.offline'); return; }
    var submit = e.target.querySelector('button[type="submit"]');
    submit.disabled = true;
    msg.className = 'auth-msg';
    msg.textContent = t('auth.sending');
    sb.auth.signInWithOtp({ email: email, options: { emailRedirectTo: redirectUrl() } })
      .then(function (res) {
        if (res.error) {
          msg.className = 'auth-msg bad';
          msg.textContent = res.error.status === 429 ? t('auth.tooMany') : t('auth.failed');
        } else {
          msg.className = 'auth-msg good';
          msg.textContent = t('auth.sent').replace('{email}', email);
          input.value = '';
        }
      })
      .catch(function () { msg.className = 'auth-msg bad'; msg.textContent = t('auth.failed'); })
      .then(function () { submit.disabled = false; });
  });

  $('auth-name').addEventListener('submit', function (e) {
    e.preventDefault();
    var msg = $('auth-name-msg');
    var name = $('auth-name-input').value.trim();
    if (!sb || !user) return;
    if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) {
      msg.className = 'auth-msg bad'; msg.textContent = t('auth.nameHint'); return;
    }
    sb.from('profiles').update({ username: name }).eq('id', user.id).select('username, avatar_url').maybeSingle()
      .then(function (res) {
        if (res.error) {
          msg.className = 'auth-msg bad';
          msg.textContent = res.error.code === '23505' ? t('auth.nameTaken') : t('auth.failed');
          return;
        }
        if (res.data) profile = res.data;
        msg.className = 'auth-msg good';
        msg.textContent = t('auth.nameSaved');
        paintUser();
        loadBoard();
      });
  });

  $('auth-logout').addEventListener('click', function () {
    if (!sb) return;
    sb.auth.signOut().then(function () { closeDialog(); toast(t('auth.bye')); });
  });

  /* ---------- Leaderboard ---------- */
  var list = $('rank-list');
  var medals = ['🥇', '🥈', '🥉'];

  var mini = $('rank-mini');

  function rowHtml(r, me) {
    var top = r.rank <= 3;
    return '<li class="board-row' + (top ? ' top' : '') + (me && r.username === me ? ' me' : '') + '">' +
      '<span class="pos">' + (top ? medals[r.rank - 1] : '#' + r.rank) + '</span>' +
      '<img class="ava" src="' + esc(safeImg(r.avatar_url)) + '" alt="" referrerpolicy="no-referrer" loading="lazy">' +
      '<span class="name">' + esc(r.username) + '</span>' +
      '<span class="pts">' + Number(r.score).toLocaleString() + '</span>' +
    '</li>';
  }

  function loadMini() {
    if (!mini) return;
    if (!sb) { mini.innerHTML = '<li class="mini-empty">' + esc(t('rank.offline')) + '</li>'; return; }
    sb.rpc('get_leaderboard', { p_game: GAME, p_period: 'all', p_limit: 3 })
      .then(function (res) {
        var rows = (!res.error && res.data) || [];
        var me = profile && profile.username;
        mini.innerHTML = rows.length
          ? rows.map(function (r) { return rowHtml(r, me); }).join('')
          : '<li class="mini-empty"><img src="/assets/lofi/head.webp" alt="" width="200" height="200"><span>' + esc(t(res.error ? 'rank.offline' : 'home.rankEmpty')) + '</span></li>';
      })
      .catch(function () { mini.innerHTML = '<li class="mini-empty">' + esc(t('rank.offline')) + '</li>'; });
  }

  function boardMessage(key) {
    list.innerHTML = '<li class="board-empty"><img src="/assets/lofi/head.webp" alt="" width="200" height="200"><p>' + esc(t(key)) + '</p></li>';
  }

  function loadBoard() {
    loadMini();
    if (!list) return;
    document.querySelectorAll('[data-period]').forEach(function (b) {
      b.setAttribute('aria-selected', String(b.dataset.period === period));
    });
    document.querySelectorAll('[data-game]').forEach(function (b) {
      b.setAttribute('aria-selected', String(b.dataset.game === boardGame));
    });
    if (!sb) return boardMessage('rank.offline');
    list.innerHTML = '<li class="board-loading">' + esc(t('rank.loading')) + '</li>';
    var asked = period + boardGame;
    sb.rpc('get_leaderboard', { p_game: boardGame, p_period: period, p_limit: 20 })
      .then(function (res) {
        if (asked !== period + boardGame) return;
        if (res.error) return boardMessage('rank.offline');
        var rows = res.data || [];
        if (!rows.length) return boardMessage('rank.empty');
        var me = profile && profile.username;
        list.innerHTML = rows.map(function (r) { return rowHtml(r, me); }).join('');
      })
      .catch(function () { if (asked === period + boardGame) boardMessage('rank.offline'); });
  }

  document.querySelectorAll('[data-period]').forEach(function (b) {
    b.addEventListener('click', function () { period = b.dataset.period; loadBoard(); });
  });
  document.querySelectorAll('[data-game]').forEach(function (b) {
    b.addEventListener('click', function () { boardGame = b.dataset.game; loadBoard(); });
  });

  /* ---------- Score submission for games ---------- */
  function submitScore(game, score, durationMs) {
    score = Math.floor(Number(score));
    if (!isFinite(score) || score < 0) return Promise.resolve({ saved: false, reason: 'invalid' });
    if (!sb) return Promise.resolve({ saved: false, reason: 'offline' });
    if (!user) {
      // Keep the run so it can be saved right after logging in, even if the
      // email link opens a new tab or reloads the page.
      try {
        localStorage.setItem(PENDING, JSON.stringify({ game: game, score: score, ms: durationMs, at: Date.now() }));
      } catch (e) {}
      openDialog(t('auth.saveScore').replace('{score}', score.toLocaleString()));
      return Promise.resolve({ saved: false, reason: 'guest' });
    }
    return insertScore(game, score, durationMs);
  }

  var PENDING = 'mg-pending-score';
  function insertScore(game, score, durationMs) {
    var row = { game: game, score: score };
    if (durationMs != null) row.duration_ms = Math.max(0, Math.floor(durationMs));
    return sb.from('scores').insert(row).then(function (res) {
      if (res.error) return { saved: false, reason: res.error.message };
      loadBoard();
      return { saved: true };
    }, function () { return { saved: false, reason: 'network' }; });
  }

  // A guest run from the last hour goes on the board once the player logs in.
  function savePending() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(PENDING) || 'null'); } catch (e) {}
    if (!raw || !user) return;
    localStorage.removeItem(PENDING);
    if (Date.now() - raw.at > 3600 * 1000 || !(raw.score > 0)) return;
    insertScore(raw.game, raw.score, raw.ms).then(function (r) {
      if (r.saved) {
        toast(t('auth.pendingSaved').replace('{score}', Number(raw.score).toLocaleString()));
        document.dispatchEvent(new CustomEvent('mg:signed-in', { detail: { saved: true } }));
      }
    });
  }

  window.MG_AUTH = {
    open: openDialog,
    submitScore: submitScore,
    user: function () { return user; },
    profile: function () { return profile; }
  };

  /* ---------- Start ---------- */
  document.addEventListener('mg:lang', function () { paintUser(); loadBoard(); });

  if (sb) {
    sb.auth.onAuthStateChange(function (event, session) {
      var next = session ? session.user : null;
      var changed = (next && next.id) !== (user && user.id);
      user = next;
      if (!changed) return;
      // Supabase advises against awaiting other calls inside this callback.
      setTimeout(function () {
        loadProfile().then(function () {
          paintUser();
          loadBoard();
          if (user) {
            savePending();
            document.dispatchEvent(new CustomEvent('mg:signed-in'));
          }
          if (event === 'SIGNED_IN' && user) toast(t('auth.welcome'));
        });
      }, 0);
    });
  }
  paintUser();
  loadBoard();
})();
