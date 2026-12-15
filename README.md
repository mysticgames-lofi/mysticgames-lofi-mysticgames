# Mystic Games

A community arcade of mini-games starring **Lofi the Yeti**, built on Sui for **CLAY Hackathon III**.

🌐 **Live:** https://mysticgames.tech

## Features

- Game collection with filters (Arcade, Adventure, Simulation)
- Light and dark themes
- English and Indonesian, switchable in the header
- Works on phone and desktop, no build step and no dependencies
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
index.html          page layout
css/style.css       styles, light/dark theme variables
js/i18n.js          all text, English and Indonesian
js/games.js         the game list and card artwork
js/app.js           cards, filters, language, theme, snowfall
assets/             logo and Lofi artwork (SVG)
games/              one folder per playable game (see games/README.md)
CNAME               custom domain for GitHub Pages
.github/workflows/  deploys to GitHub Pages on every push to main
```

## Deploy

Pushing to `main` deploys to GitHub Pages. In the repository settings, under **Pages**, set the source to **GitHub Actions** and the custom domain to `mysticgames.tech`.

## Links

- Lofi the Yeti: [@lofitheyeti](https://x.com/lofitheyeti)
- Builder: [@starsdefi](https://x.com/starsdefi)
- CLAY Hackathon: https://hackathon.lofitheyeti.com

A community project. Not an official Lofi the Yeti or Sui product.
