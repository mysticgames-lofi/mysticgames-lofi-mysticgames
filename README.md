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
- 100B MC Explorer badge NFT on Sui testnet for players who find the easter egg in Road to 100B
- Snowfall, because yetis

## Built entirely on a phone

Mystic Games — the site, the three games, the leaderboard, and the Sui badge
contract — was built entirely on a phone. My laptop broke, and I could have
stopped there. Instead I kept building, one screen at a time, because I
refused to give up on this. Nothing is impossible if you keep going.

No build step: plain HTML, CSS, and JavaScript served as a static site, with
Supabase for login and scores.

## Roadmap

- More Lofi Originals and the first community cabinets in the Meme Arcade
- If Lofi backs the project: move the 100B MC Explorer badge to Sui mainnet,
  harden the leaderboard against score manipulation, and grow Mystic Games
  into the home arcade for Sui meme communities

## Sui smart contract (testnet)

Road to 100B, our main game, hides a **100B MC** flag on the moon. Players who find it can claim the
**100B MC Explorer** badge, an NFT on Sui. One badge per wallet, numbered in claim order.

| | |
|---|---|
| Network | **Sui Testnet** |
| Package ID | [`0x1be8eff21ee96cbc7ab651866a6162a558187b0a086dcc3fe3bd98e1df29a2aa`](https://suiscan.xyz/testnet/object/0x1be8eff21ee96cbc7ab651866a6162a558187b0a086dcc3fe3bd98e1df29a2aa) |
| Registry (shared object) | [`0x23da7516007620ae8959474247f2cd4a7be0e82d9a9d77809952dc72eca07f38`](https://suiscan.xyz/testnet/object/0x23da7516007620ae8959474247f2cd4a7be0e82d9a9d77809952dc72eca07f38) |
| Module | `mystic_games::badge` |
| Source | [`move/mystic_games`](move/mystic_games) |

- `claim(registry)` mints a `Badge { name, description, image_url, number }` to the caller and emits `BadgeClaimed`.
  A second claim from the same wallet aborts with `EAlreadyClaimed`.
- `setup_display` registers how wallets and explorers show the badge (Display V2).
- The claim button is on the easter egg screen of Road to 100B. The site connects a Sui wallet
  (Slush or any wallet-standard wallet) through `js/sui-badge.js` and `js/vendor/sui-kit.js`
  (bundled from `js/src/sui-kit.src.js` with `@mysten/sui`, `@mysten/wallet-standard` and `@mysten/slush-wallet`).
- The easter egg is found in the browser, so the contract cannot verify how a player got there.
  The badge is a fun collectible, not a prize.

Build and test the package:

```bash
cd move/mystic_games
sui move test
sui move build
```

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
move/mystic_games/  Sui Move package (the 100B badge)
sui/publish/        one-time page the owner used to publish the package with their own wallet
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
