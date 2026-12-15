# Games

Each game lives in its own folder here, for example `games/surf/index.html`.

To add a game to the arcade:

1. Put the game in `games/<id>/` with an `index.html`.
2. In `js/games.js`, set that game's `status` to `"live"` and `url` to `"/games/<id>/"`.
3. Add its description to both languages in `js/i18n.js` (`game.<id>.desc`).

The card then shows a **Play** button instead of **Soon**.
