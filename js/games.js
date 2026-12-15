/* The arcade's game list.
   To add a game: add an entry here, put the game in games/<id>/index.html,
   set `url` to "games/<id>/" and `status` to "live". Text lives in i18n.js. */

(function () {
  var Y = '<image href="/assets/lofi/head.webp"';
  var INK = '#1b2140';

  // Small SVG thumbnails, 320x200, drawn in code so the repo has no image licences to worry about.
  var scenes = {
    surf:
      '<rect width="320" height="200" fill="#bfe8ff"/>' +
      '<circle cx="60" cy="42" r="22" fill="#fff6c9"/>' +
      '<path d="M0 120 q40 -30 80 0 t80 0 t80 0 t80 0 V200 H0Z" fill="#4fb3ee"/>' +
      '<path d="M0 150 q40 -24 80 0 t80 0 t80 0 t80 0 V200 H0Z" fill="#2f86d4"/>' +
      '<path d="M140 132 q60 -18 120 0 q-60 14 -120 0Z" fill="#ffd166" stroke="' + INK + '" stroke-width="4"/>' +
      Y + ' x="160" y="58" width="86" height="76"/>' +
      '<g stroke="' + INK + '" stroke-width="3">' +
      '<circle cx="70" cy="96" r="12" fill="#6fd3ff"/><circle cx="104" cy="78" r="12" fill="#6fd3ff"/><circle cx="284" cy="88" r="12" fill="#6fd3ff"/></g>' +
      '<g fill="' + INK + '" font-family="Gluten, sans-serif" font-weight="800" font-size="13" text-anchor="middle">' +
      '<text x="70" y="101">S</text><text x="104" y="83">S</text><text x="284" y="93">S</text></g>' +
      '<g fill="#fff"><circle cx="128" cy="140" r="5"/><circle cx="116" cy="146" r="3"/></g>',
    moon:
      '<rect width="320" height="200" fill="#0f1838"/>' +
      '<g fill="#fff"><circle cx="30" cy="30" r="2"/><circle cx="90" cy="60" r="1.5"/><circle cx="150" cy="22" r="2"/><circle cx="300" cy="40" r="1.5"/><circle cx="250" cy="80" r="2"/></g>' +
      '<circle cx="262" cy="44" r="26" fill="#2f7cf0"/><path d="M246 36 q10 -10 22 -2 q-4 12 -18 10Z" fill="#3fbf6f"/>' +
      '<path d="M150 170 L215 60 L280 170Z" fill="#ffc93c" stroke="' + INK + '" stroke-width="4"/>' +
      '<path d="M215 60 v-34" stroke="#fff" stroke-width="3"/><rect x="216" y="26" width="34" height="18" fill="' + INK + '"/>' +
      '<text x="233" y="39" fill="#ffd166" font-family="Gluten, sans-serif" font-weight="800" font-size="9" text-anchor="middle">100B</text>' +
      '<rect y="160" width="320" height="40" fill="#c9ccd6"/>' +
      Y + ' x="40" y="88" width="86" height="76"/>',
    obby:
      '<rect width="320" height="200" fill="#8fd3ff"/>' +
      '<g stroke="' + INK + '" stroke-width="3">' +
      '<rect x="20" y="150" width="56" height="50" fill="#e9eef5"/><rect x="76" y="132" width="56" height="68" fill="#2fd67b"/>' +
      '<rect x="132" y="116" width="56" height="84" fill="#2fd67b"/><rect x="188" y="138" width="56" height="62" fill="#ff4d6d"/>' +
      '<rect x="244" y="100" width="56" height="100" fill="#ffcf40"/></g>' +
      '<path d="M262 76 h22 l-3 14 h-16z M270 90 h6 v8 h-6z" fill="#ffcf40" stroke="' + INK + '" stroke-width="3"/>' +
      Y + ' x="136" y="44" width="72" height="66"/>'
  };

  window.MG_GAMES = [
    { id: 'surf', title: 'SUI Surfers', art: 'SUI<br>Surfers', scene: scenes.surf, img: '/assets/games/surf.webp', cat: 'arcade', tags: ['tag.runner', 'tag.arcade'], status: 'live', url: '/games/surf/' },
    { id: 'moon', title: 'Road to 100B', art: 'Road to<br>100B', scene: scenes.moon, img: '/assets/games/moon.webp', cat: 'arcade', tags: ['tag.platformer', 'tag.arcade'], status: 'live', url: '/games/moon/' },
    { id: 'obby', title: 'Lofi Speed Obby', art: 'Speed<br>Obby', scene: scenes.obby, img: '/assets/games/obby.webp', cat: 'arcade', tags: ['tag.obby', 'tag.platformer'], status: 'live', url: '/games/obby/' }
  ];

  /* Sui meme community cabinets. Each open slot shows "Your meme here".
     When a community joins, replace a slot with:
     { name: 'Meme name', ticker: '$TICKER', color: '#hex', url: 'games/<id>/', status: 'live' } */
  window.MG_MEMES = [
    { slot: true, color: '#6fd3ff' },
    { slot: true, color: '#a98cff' },
    { slot: true, color: '#ff8fd1' },
    { slot: true, color: '#ffd166' }
  ];
})();
