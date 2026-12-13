# StarPets Holiday Drawing Contest: stream overlay

## 1. Get the drawings in (once)

### From Discord: all images in one go

Uses a Discord bot, so nobody has to save pictures one by one. Setup takes about 3 minutes.
You need "Manage Server" on the StarPets Discord, or ask an admin to do step 3.

1. Go to https://discord.com/developers/applications, click **New Application**, and give it any name.
2. Open **Bot**:
   - click **Reset Token** and copy the token;
   - on the same page, turn on **Message Content Intent** and save. Without it the bot can't see pictures.
3. Open **OAuth2 → URL Generator**:
   - tick **bot**;
   - under Bot Permissions tick **View Channels** and **Read Message History**;
   - open the generated link and add the bot to the server.
4. In Discord, go to **User Settings → Advanced** and turn on **Developer Mode**. Then right-click the contest channel and choose **Copy Channel ID**.
5. In Terminal, inside this folder, run:

```bash
python3 import_drawings.py discord PASTE_CHANNEL_ID
```

It asks for the token (typing stays hidden), downloads every image in posting order into `drawings/`, and saves each artist's name and message as the caption.

Optional extras:

- Only take posts from the contest dates: `--since 2026-12-01 --until 2026-12-12`
- A forum channel, a media channel or a thread ID works too.
- A message with several images becomes several numbered drawings. You can hide extras from the results in the remote.

On Windows, use `py` instead of `python3`.

### Already have the images in a folder?

```bash
python3 import_drawings.py folder /path/to/the/images
```

Running either command again replaces the old drawings. If a download fails halfway, the old drawings are kept.

## 2. Going live

1. Open `index.html` in Chrome and go fullscreen (F11 on Windows, Cmd+Ctrl+F on Mac).
   Then capture that Chrome window ("StarPets · Holiday Drawing Contest") in your streaming app:
   - **OBS Studio:** Sources → **+** → **Window Capture** → pick the Chrome window.
   - **Streamlabs Desktop:** Sources → **+** → **Window Capture** → **Add Source** → pick the Chrome window under **Window** → **Done**.

   In both, right-click the source → **Transform → Fit to screen**.
   - **Black capture on Windows?** Set **Capture Method → Windows 10 (1903 and up)** in the source settings, or turn off **Use graphics acceleration when available** in Chrome (Settings → System) and restart Chrome.
   - **Don't minimize Chrome.** Covering it with other windows is fine.
   - **On a Mac**, allow Screen Recording for OBS / Streamlabs when asked.
   - **Sound:** the overlay's sound effects reach the stream through Desktop Audio.
   - **Browser Source** (OBS or Streamlabs) also works: tick **Local file**, choose `index.html`, size 1920 × 1080, and control it with right-click → **Interact**. The catch is that the host remote (P) can't open there, so Window Capture is the better choice.
2. Press **P** to open the host remote in its own window (allow pop-ups if Chrome asks). Keep it off-stream.
3. In the remote, **set the real promo code** and how many SMOrcs open the gift.
4. Rehearse with **Fake chat** if you like. Its votes, and any gift progress it made, are wiped as soon as you untick it.
   If you test-scored drawings yourself, press **Erase my scores** before going live. Real scores and votes are kept between reloads.
5. If you re-import drawings after scoring, press **Erase my scores** and **Erase chat votes**, because the numbers may have changed.

Chat connects to **twitch.tv/starpetsam_usa** automatically (green dot = connected).
For another channel, open `index.html?channel=othername`.

### Controls

| Key | Action |
| --- | --- |
| → / Space / clicker | next drawing / next screen |
| ← | back |
| 1–9, 0 | give the drawing 1–9, or 10 |
| P | open the remote |

Screens: Hello → Drawings (you score them) → Chat vote → Gift (chat spams SMOrc to open it) → Results.

### What chat types

`!vote 5 10` means drawing #5 gets a 10. Only each person's first vote per drawing counts.
`!art 5 10`, `!rate 5 10` and `vote #5 - 10` also work.

Results show your top 20 and chat's top 5, with one entry per artist. The remote can hide a drawing from the results, set the minimum votes, and download every vote to a file.
