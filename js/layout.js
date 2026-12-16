/* Shared page parts: icons, header, footer, mobile tab bar, login dialog.
   Each page loads this right after <body> so the header paints with the
   page; app.js calls MG_LAYOUT.finish() to add the rest at the end.
   Edit the header or footer here and every page follows. */
(function () {
  var page = document.body.getAttribute('data-page') || 'home';
  var TOP = `
  <svg width="0" height="0" style="position:absolute" aria-hidden="true">
    <defs>
      <symbol id="i-x" viewBox="0 0 24 24"><path fill="currentColor" d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></symbol>
      <symbol id="i-tg" viewBox="0 0 24 24"><path fill="currentColor" d="M21.94 4.3 18.9 19.05c-.23 1.02-.83 1.27-1.68.79l-4.64-3.42-2.24 2.16c-.25.25-.46.46-.94.46l.33-4.74 8.63-7.8c.38-.33-.08-.52-.58-.19l-10.67 6.72-4.6-1.44c-1-.31-1.02-1 .21-1.48l17.98-6.93c.83-.31 1.56.19 1.24 1.48z"/></symbol>
      <symbol id="i-gh" viewBox="0 0 24 24"><path fill="currentColor" d="M12 .5a12 12 0 0 0-3.8 23.39c.6.11.82-.26.82-.58v-2.03c-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.33-1.76-1.33-1.76-1.09-.74.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.5 1 .1-.78.42-1.31.76-1.61-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.18 0 0 1-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.3-1.55 3.3-1.23 3.3-1.23.66 1.66.24 2.88.12 3.18.77.84 1.24 1.91 1.24 3.22 0 4.61-2.8 5.62-5.48 5.92.43.37.81 1.1.81 2.22v3.29c0 .32.22.7.83.58A12 12 0 0 0 12 .5z"/></symbol>
      <symbol id="i-sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.5" fill="currentColor"/><g stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2v2M12 20v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M2 12h2M20 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/></g></symbol>
      <symbol id="i-moon" viewBox="0 0 24 24"><path fill="currentColor" d="M21 14.5A9 9 0 0 1 9.5 3a.6.6 0 0 0-.8-.7A10 10 0 1 0 21.7 15.3a.6.6 0 0 0-.7-.8z"/></symbol>
      <symbol id="i-user" viewBox="0 0 24 24"><path fill="currentColor" d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm0 2c-4.4 0-8 2.5-8 5.5V21a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-1.5c0-3-3.6-5.5-8-5.5z"/></symbol>
      <symbol id="i-mail" viewBox="0 0 24 24"><path fill="currentColor" d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm8 7.2L20 6H4zm0 2.3L4 8.3V18h16V8.3z"/></symbol>
      <symbol id="i-google" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9h-4v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.4 14.4a7.2 7.2 0 0 1 0-4.7V6.6h-4a12 12 0 0 0 0 10.8z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.4 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8z"/></symbol>
      <symbol id="i-wallet" viewBox="0 0 24 24"><path fill="currentColor" d="M3 6.5A2.5 2.5 0 0 1 5.5 4h12A1.5 1.5 0 0 1 19 5.5V7h.5A1.5 1.5 0 0 1 21 8.5v10a1.5 1.5 0 0 1-1.5 1.5h-14A2.5 2.5 0 0 1 3 17.5zM5.5 6a.5.5 0 0 0 0 1H17V6zM16 12.5a1.5 1.5 0 1 0 0 3h3v-3z"/></symbol>
      <symbol id="i-home" viewBox="0 0 24 24"><path fill="currentColor" d="M11.3 2.7a1 1 0 0 1 1.4 0l8.6 8.1c.6.6.2 1.7-.7 1.7H19v7.5a1 1 0 0 1-1 1h-4v-6h-4v6H6a1 1 0 0 1-1-1v-7.5H3.4c-.9 0-1.3-1.1-.7-1.7z"/></symbol>
      <symbol id="i-game" viewBox="0 0 24 24"><path fill="currentColor" d="M7 6h10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.3 2.1L14.5 15h-5l-1.2 1.6A3.5 3.5 0 0 1 2 14.5V11a5 5 0 0 1 5-5zm0 3a1 1 0 0 0-1 1v1H5a1 1 0 1 0 0 2h1v1a1 1 0 1 0 2 0v-1h1a1 1 0 1 0 0-2H8v-1a1 1 0 0 0-1-1zm9.5 1a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5zm-2 2.5a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5z"/></symbol>
      <symbol id="i-trophy" viewBox="0 0 24 24"><path fill="currentColor" d="M7 3h10v2h3a1 1 0 0 1 1 1v2a5 5 0 0 1-4.6 5A5 5 0 0 1 13 15.9V18h3a1 1 0 0 1 1 1v2H7v-2a1 1 0 0 1 1-1h3v-2.1A5 5 0 0 1 7.6 13 5 5 0 0 1 3 8V6a1 1 0 0 1 1-1h3zm0 4H5v1a3 3 0 0 0 2 2.8zm10 0v3.8A3 3 0 0 0 19 8V7z"/></symbol>
      <symbol id="i-meme" viewBox="0 0 24 24"><path fill="currentColor" d="M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm1 3v7h10V5zm2.5 10a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm5 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"/></symbol>
      <symbol id="i-info" viewBox="0 0 24 24"><path fill="currentColor" d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 8a1 1 0 0 0-1 1v6a1 1 0 1 0 2 0v-6a1 1 0 0 0-1-1zm0-4a1.3 1.3 0 1 0 0 2.6A1.3 1.3 0 0 0 12 6z"/></symbol>
    </defs>
  </svg>
  <canvas id="snow" aria-hidden="true"></canvas>
  <header class="topbar">
    <a class="brand" href="/" aria-label="Mystic Games home">
      <img src="/assets/logo.svg" alt="" width="40" height="40">
      <span>Mystic<b>Games</b></span>
    </a>
    <nav class="nav" aria-label="Main">
      <a href="/games/" data-nav="games" data-i18n="nav.games">Lofi Originals</a>
      <a href="/leaderboard/" data-nav="leaderboard" data-i18n="nav.ranking">Leaderboard</a>
      <a href="/memes/" data-nav="memes" data-i18n="nav.memes">Meme Arcade</a>
      <a href="/about/" data-nav="about" data-i18n="nav.about">About</a>
      <a href="/roadmap/" data-nav="roadmap" data-i18n="nav.roadmap">Roadmap</a>
    </nav>
    <div class="actions">
      <div class="lang" role="group" aria-label="Language">
        <button type="button" data-lang="en" aria-pressed="true">EN</button>
        <button type="button" data-lang="id" aria-pressed="false">ID</button>
      </div>
      <button type="button" class="icon-btn" id="theme-toggle" aria-label="Toggle dark mode">
        <svg class="when-light"><use href="#i-moon"/></svg>
        <svg class="when-dark"><use href="#i-sun"/></svg>
      </button>
      <button type="button" class="btn btn-login" id="login-btn" data-auth-open>
        <span class="who"><svg><use href="#i-user"/></svg></span><span class="label" data-i18n="auth.login">Log in</span>
      </button>
    </div>
  </header>
`;
  var END = `
  <footer class="footer">
    <div class="footer-top">
      <a class="brand" href="/">
        <img src="/assets/logo.svg" alt="" width="36" height="36">
        <span>Mystic<b>Games</b></span>
      </a>
      <ul class="socials">
        <li><a href="https://x.com/lofitheyeti" target="_blank" rel="noopener" aria-label="Lofi the Yeti on X"><svg><use href="#i-x"/></svg><span>@lofitheyeti</span></a></li>
        <li><a href="https://x.com/starsdefi" target="_blank" rel="noopener" aria-label="Builder on X"><svg><use href="#i-x"/></svg><span>@starsdefi</span></a></li>
        <li><a href="https://x.com/notcoinOrg" target="_blank" rel="noopener" aria-label="Builder second account on X"><svg><use href="#i-x"/></svg><span>@notcoinOrg</span></a></li>
        <li><span class="soon-link" title="Coming soon"><svg><use href="#i-tg"/></svg><span>Telegram</span><small data-i18n="common.soon">Soon</small></span></li>
        <li><a href="https://github.com/mysticgames-lofi/mysticgames-lofi-mysticgames" target="_blank" rel="noopener" aria-label="Source code on GitHub"><svg><use href="#i-gh"/></svg><span>GitHub</span></a></li>
      </ul>
    </div>
    <ul class="footer-pages">
      <li><a href="/games/" data-i18n="nav.games">Lofi Originals</a></li>
      <li><a href="/leaderboard/" data-i18n="nav.ranking">Leaderboard</a></li>
      <li><a href="/memes/" data-i18n="nav.memes">Meme Arcade</a></li>
      <li><a href="/about/" data-i18n="nav.about">About</a></li>
      <li><a href="/roadmap/" data-i18n="nav.roadmap">Roadmap</a></li>
    </ul>
    <div class="footer-lofi">
      <span class="footer-label" data-i18n="footer.lofi">Lofi the Yeti</span>
      <ul class="socials">
        <li><a href="https://lofitheyeti.com" target="_blank" rel="noopener"><img src="/assets/lofi/head.webp" alt="" width="18" height="18"><span>lofitheyeti.com</span></a></li>
        <li><a href="https://mysticyetissui.lofitheyeti.com" target="_blank" rel="noopener"><span>🧊</span><span>Mystic Yetis NFTs</span></a></li>
        <li><a href="https://t.me/lofitheyeti" target="_blank" rel="noopener" aria-label="Lofi the Yeti on Telegram"><svg><use href="#i-tg"/></svg><span data-i18n="footer.lofiTg">Lofi Telegram</span></a></li>
      </ul>
    </div>
    <p class="disclaimer" data-i18n="footer.note">A community project built for CLAY Hackathon III. Not an official Lofi the Yeti or Sui product.</p>
    <p class="copy">© <span id="year">2026</span> Mystic Games · <span data-i18n="footer.made">Built by</span> <a href="https://x.com/starsdefi" target="_blank" rel="noopener">@starsdefi</a></p>
  </footer>
  <nav class="tabbar" aria-label="Pages">
    <a href="/" data-nav="home"><svg><use href="#i-home"/></svg><span data-i18n="tab.home">Home</span></a>
    <a href="/games/" data-nav="games"><svg><use href="#i-game"/></svg><span data-i18n="tab.games">Games</span></a>
    <a href="/leaderboard/" data-nav="leaderboard"><svg><use href="#i-trophy"/></svg><span data-i18n="tab.rank">Ranking</span></a>
    <a href="/memes/" data-nav="memes"><svg><use href="#i-meme"/></svg><span data-i18n="tab.memes">Memes</span></a>
    <a href="/about/" data-nav="about"><svg><use href="#i-info"/></svg><span data-i18n="tab.about">About</span></a>
  </nav>
  <!-- LOGIN -->
  <dialog class="auth" id="auth-dialog" aria-labelledby="auth-title">
    <button type="button" class="auth-close" data-auth-close aria-label="Close">×</button>
    <div class="auth-out">
      <img class="auth-yeti" src="/assets/lofi/head.webp" alt="" width="200" height="200">
      <h2 id="auth-title" data-i18n="auth.title">Join the leaderboard</h2>
      <p class="auth-sub" data-i18n="auth.sub">Games are free to play without an account. Log in to save your scores and climb the ranks.</p>
      <p class="auth-reason" id="auth-reason" hidden></p>
      <button type="button" class="auth-btn" id="auth-google"><svg><use href="#i-google"/></svg><span data-i18n="auth.google">Continue with Google</span></button>
      <div class="auth-or"><span data-i18n="auth.or">or</span></div>
      <form class="auth-email" id="auth-email">
        <label for="auth-email-input" class="sr-only" data-i18n="auth.emailLabel">Email</label>
        <input id="auth-email-input" type="email" required autocomplete="email" placeholder="you@email.com">
        <button type="submit" class="auth-btn primary"><svg><use href="#i-mail"/></svg><span data-i18n="auth.emailBtn">Email me a login link</span></button>
      </form>
      <p class="auth-msg" id="auth-msg" role="status"></p>
      <button type="button" class="auth-btn" aria-disabled="true" data-wallet-soon><svg><use href="#i-wallet"/></svg><span data-i18n="auth.wallet">Sui wallet</span><small data-i18n="common.soon">Soon</small></button>
      <p class="auth-fine" data-i18n="auth.fine">No password. We only use your email to log you in.</p>
    </div>
    <div class="auth-in" hidden>
      <img class="auth-avatar" id="auth-avatar" src="/assets/lofi/head.webp" alt="" width="200" height="200">
      <h2 data-i18n="auth.hi">You're on the board</h2>
      <p class="auth-sub"><span data-i18n="auth.as">Logged in as</span> <b id="auth-email-show"></b></p>
      <form class="auth-name" id="auth-name">
        <label for="auth-name-input" data-i18n="auth.nameLabel">Leaderboard name</label>
        <div class="auth-row">
          <input id="auth-name-input" type="text" required minlength="3" maxlength="20" pattern="[A-Za-z0-9_]{3,20}" autocomplete="nickname" spellcheck="false">
          <button type="submit" class="auth-btn primary" data-i18n="auth.save">Save</button>
        </div>
        <p class="auth-hint" data-i18n="auth.nameHint">3–20 letters, numbers or _</p>
      </form>
      <p class="auth-msg" id="auth-name-msg" role="status"></p>
      <button type="button" class="auth-btn" id="auth-logout" data-i18n="auth.logout">Log out</button>
    </div>
  </dialog>
  <div class="toast" id="toast" role="status" aria-live="polite"></div>
`;

  // Game pages: icons, login dialog and toast only, no header or footer.
  if (document.body.hasAttribute('data-bare')) {
    TOP = TOP.slice(0, TOP.indexOf('</svg>') + 6);
    END = END.slice(END.indexOf('<!-- LOGIN -->'));
  }

  function markCurrent(root) {
    root.querySelectorAll('[data-nav]').forEach(function (a) {
      if (a.getAttribute('data-nav') === page) a.setAttribute('aria-current', 'page');
    });
  }

  var here = document.currentScript;
  here.insertAdjacentHTML('afterend', TOP);
  markCurrent(document);

  window.MG_LAYOUT = {
    page: page,
    finish: function () {
      if (document.getElementById('auth-dialog')) return;
      var main = document.querySelector('main');
      main.insertAdjacentHTML('afterend', END);
      markCurrent(document);
    }
  };
})();
