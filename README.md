# StarPets Holiday Drawing Contest: stream overlay

A 1920×1080 browser overlay for running a drawing-contest stream on Twitch (default channel: `starpetsam_usa`).

- **Five screens:** Hello → Drawings (the host scores each one) → Chat vote → Gift (chat spams SMOrc to open it and reveal a promo code) → Results.
- **Chat votes:** viewers type `!vote <drawing #> <score 1-10>`. Chat is read anonymously, so no login is needed.
- **Host remote:** a pop-up window (press **P**) to score, switch screens, set the promo code, and rehearse with fake chat.
- **Drawings from Discord in one go:** `import_drawings.py` downloads every image from the contest channel with a Discord bot.

## Quick start

1. Import the drawings:
   `python3 import_drawings.py discord <channel id>`, or `python3 import_drawings.py folder <path>`.
2. Open `index.html` in Chrome, go fullscreen (F11), and add a **Window Capture** of that window in OBS or Streamlabs Desktop.
3. Press **P** for the remote and set the real promo code.

Full steps: [HOW_TO.md](HOW_TO.md), or the illustrated [host guide (PDF)](StarPets_Contest_Host_Guide.pdf).
