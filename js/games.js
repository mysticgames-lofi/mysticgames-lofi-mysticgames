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
      '<g fill="#fff"><circle cx="128" cy="140" r="5"/><circle cx="116" cy="146" r="3"/></g>'
  };

  window.MG_GAMES = [
    { id: 'surf', title: 'SUI Surfers', art: 'SUI<br>Surfers', scene: scenes.surf, img: '/assets/games/surf.webp', cat: 'arcade', tags: ['tag.runner', 'tag.arcade'], status: 'live', url: '/games/surf/' }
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
