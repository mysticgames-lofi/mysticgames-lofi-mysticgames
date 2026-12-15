# Mystic Games

The Sui meme arcade, hosted by **Lofi the Yeti**. Built for **CLAY Hackathon III**.

🌐 **Live:** https://mysticgames.tech

## Features

- Lofi Originals plus open cabinets for Sui meme community games
- Play free without an account; log in (Google or email link) only to join the leaderboard
- Daily, weekly and all-time leaderboard backed by Supabase
- Light and dark themes
- English and Indonesian, switchable in the header
- Works on phone and desktop, no build step
- Snowfall, because yetis

## Run locally

It is a plain static site. Open `index.html`, or serve the folder:

```bash
npx serve .
# or
python3 -m http.server 8000
```

## Structure

```
index.html          home page
games/              Lofi Originals page, plus one folder per playable game
leaderboard/        leaderboard page
memes/              Meme Arcade page
about/              about page and the Lofi gallery
roadmap/            roadmap page
js/layout.js        shared header, footer, mobile tab bar and login dialog
css/style.css       styles, light/dark theme variables
js/i18n.js          all text, English and Indonesian
js/games.js         the game list and card artwork
js/app.js           cards, language, theme, parallax, snowfall
js/auth.js          login dialog, leaderboard, MG_AUTH.submitScore()
js/config.js        Supabase URL and publishable key (public by design)
js/vendor/          supabase-js browser bundle
supabase/schema.sql tables, security rules and leaderboard function
assets/             logo and Lofi artwork
CNAME               custom domain for GitHub Pages
.github/workflows/  deploys to GitHub Pages on every push to main
```

## Login and leaderboard

1. In Supabase, open **SQL Editor**, paste `supabase/schema.sql` and run it.
2. Under **Authentication → URL Configuration**, set the Site URL to `https://mysticgames.tech` and add `https://mysticgames.tech/**` as a redirect URL.
3. Email links work out of the box. For Google, enable the Google provider in Supabase, then set `google: true` in `js/config.js`.

A game saves a score with:

```js
MG_AUTH.submitScore('surf', score, durationMs).then(function (r) { /* r.saved */ });
```

Guests get the login dialog instead. Scores can only be added by their owner, never edited, and at most one every 5 seconds.

## Deploy

Pushing to `main` deploys to GitHub Pages. In the repository settings, under **Pages**, set the source to **GitHub Actions** and the custom domain to `mysticgames.tech`.

## Links

- Lofi the Yeti: [@lofitheyeti](https://x.com/lofitheyeti)
- Builder: [@starsdefi](https://x.com/starsdefi)
- CLAY Hackathon: https://hackathon.lofitheyeti.com

A community project. Not an official Lofi the Yeti or Sui product.
