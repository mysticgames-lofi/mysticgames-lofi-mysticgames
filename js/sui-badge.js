/* "100B MC Explorer" badge: a free NFT on Sui testnet for players who found
   the 100B flag on the moon in Road to 100B. Opens a small dialog, connects a
   Sui wallet and calls mystic_games::badge::claim. Loads the Sui code only
   when the dialog opens. Usage: MG_BADGE.open() */
(function () {
  var cfg = window.MG_SUI_CONFIG || {};
  var t = function (k, d) { var v = window.MG_T ? window.MG_T(k) : k; return v === k ? d : v; };
  var kit = null, box = null;
  var short = function (a) { return a ? a.slice(0, 6) + '…' + a.slice(-4) : ''; };
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function ready() { return !!(cfg.packageId && cfg.registryId); }

  function shell() {
    if (box) return box;
    box = document.createElement('div');
    box.className = 'sui-dlg';
    box.innerHTML = '<div class="sui-card" role="dialog" aria-modal="true">' +
      '<button type="button" class="sui-x" aria-label="Close">✕</button>' +
      '<img class="sui-img" src="/assets/badge-100b.png" alt="100B MC Explorer badge">' +
      '<h3>' + esc(t('badge.title', '100B MC Explorer')) + '</h3>' +
      '<p class="sui-net">⛓️ Sui Testnet</p>' +
      '<div class="sui-body"></div></div>';
    box.addEventListener('click', function (e) { if (e.target === box || e.target.closest('.sui-x')) close(); });
    document.body.appendChild(box);
    return box;
  }
  function body(html) { shell().querySelector('.sui-body').innerHTML = html; }
  function close() { if (box) box.classList.remove('show'); }

  function load() {
    if (kit) return Promise.resolve(kit);
    return import('/js/vendor/sui-kit.js').then(function (m) { kit = m; return m; });
  }

  function showWallets() {
    var ws = kit.wallets();
    var html = '<p>' + esc(t('badge.intro', 'Free NFT for explorers who found the 100B flag on the moon. One per wallet.')) + '</p>';
    if (!ws.length) html += '<p class="sui-note">' + esc(t('badge.noWallet', 'No Sui wallet found. Install Slush or another Sui wallet.')) + '</p>';
    html += '<div class="sui-wallets">' + ws.map(function (w, i) {
      return '<button type="button" class="sui-btn" data-w="' + i + '">' + (w.icon ? '<img src="' + esc(w.icon) + '" alt="">' : '') + esc(w.name) + '</button>';
    }).join('') + '</div>';
    html += '<p class="sui-note">' + esc(t('badge.testnetNote', 'Set your wallet to Testnet. Gas uses free testnet SUI.')) + '</p>';
    body(html);
    box.querySelectorAll('[data-w]').forEach(function (b) {
      b.addEventListener('click', function () {
        body('<p>' + esc(t('badge.connecting', 'Connecting…')) + '</p>');
        kit.connect(ws[+b.dataset.w]).then(showAccount).catch(function (e) { fail(e, showWallets); });
      });
    });
  }

  function showAccount() {
    var a = kit.current();
    body('<p>' + esc(t('badge.checking', 'Checking your wallet…')) + '</p>');
    kit.findBadge(cfg, a.address).then(function (id) {
      if (id) return done({ badgeId: id }, true);
      return kit.balance().catch(function () { return -1; }).then(function (bal) {
        var html = '<p class="sui-acc">👛 ' + esc(a.wallet) + ' · <code>' + esc(short(a.address)) + '</code></p>';
        if (bal === 0) html += '<p class="sui-note">' + esc(t('badge.noGas', 'Your wallet has no testnet SUI for gas. Get some free from the faucet first:')) +
          ' <a href="https://faucet.sui.io/?address=' + esc(a.address) + '" target="_blank" rel="noopener">faucet.sui.io</a></p>';
        html += '<button type="button" class="sui-btn sui-main" id="sui-claim">🏅 ' + esc(t('badge.claim', 'Claim badge')) + '</button>';
        html += '<button type="button" class="sui-link" id="sui-switch">' + esc(t('badge.switch', 'Use another wallet')) + '</button>';
        body(html);
        box.querySelector('#sui-claim').addEventListener('click', claim);
        box.querySelector('#sui-switch').addEventListener('click', function () { kit.disconnect().then(showWallets); });
      });
    }).catch(function (e) { fail(e, showAccount); });
  }

  function claim() {
    body('<p>' + esc(t('badge.signing', 'Approve the transaction in your wallet…')) + '</p>');
    kit.claimBadge(cfg).then(function (r) { done(r, false); }).catch(function (e) { fail(e, showAccount); });
  }

  function done(r, already) {
    var html = '<p class="sui-ok">' + esc(already ? t('badge.have', 'You already have this badge ✅') : t('badge.claimed', 'Badge claimed! It is in your wallet 🎉')) + '</p>';
    if (r.badgeId) html += '<a class="sui-btn sui-main" href="' + kit.explorer.object(r.badgeId) + '" target="_blank" rel="noopener">' + esc(t('badge.view', 'View on Suiscan (testnet)')) + ' ↗</a>';
    if (r.digest) html += '<a class="sui-link" href="' + kit.explorer.tx(r.digest) + '" target="_blank" rel="noopener">' + esc(t('badge.tx', 'Transaction')) + ' ↗</a>';
    body(html);
  }

  function fail(e, back) {
    var msg = (e && e.message) || String(e);
    if (/EAlreadyClaimed|abort.*\b0\b/i.test(msg)) msg = t('badge.have', 'You already have this badge ✅');
    else if (/reject|denied|cancel/i.test(msg)) msg = t('badge.cancelled', 'Cancelled in the wallet.');
    body('<p class="sui-note">' + esc(msg) + '</p><button type="button" class="sui-btn" id="sui-back">' + esc(t('badge.back', 'Try again')) + '</button>');
    box.querySelector('#sui-back').addEventListener('click', back);
  }

  function open() {
    shell().classList.add('show');
    if (!ready()) { body('<p class="sui-note">' + esc(t('badge.soon', 'The badge contract is being deployed. Come back soon!')) + '</p>'); return; }
    body('<p>' + esc(t('badge.loading', 'Loading…')) + '</p>');
    load().then(function () { if (kit.current()) showAccount(); else showWallets(); })
      .catch(function (e) { fail(e, open); });
  }

  window.MG_BADGE = { open: open, ready: ready };
})();
