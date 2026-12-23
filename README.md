# Portfolio

## Playful parts

- `src/games/`: the four milkshake games. `src/play/`: the Mess Machine, the red account, the broken page, the receipt and the kindness wall.
- **Approve a kind note:** notes arrive in Netlify under Forms, "kindness" (form detection must be switched on there). Copy the ones you like into `src/play/kind-notes.json`, newest first: `[{ "note": "...", "from": "..." }]`. The wall shows the first six.
- **Losers' board:** `netlify/functions/losers.mjs`, stored in Netlify Blobs. It keeps a game, a score, a time and a made-up name, and starts again every Monday.
