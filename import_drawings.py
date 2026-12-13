#!/usr/bin/env python3
"""Bulk-import contest drawings for the StarPets drawing-contest overlay.

Two ways in:

  discord  Download every image posted in a Discord channel (also a thread, forum
           or media channel) with a Discord bot. No saving pictures one by one.
  folder   You already have the images in a folder: number them and list them.

Both write into the drawings/ folder next to this script:
  drawings/001.png, 002.jpg, ...   the images, in posting order
  drawings/drawings.js             the list the overlay reads (artist name + message text)

Examples:
  python3 import_drawings.py discord 123456789012345678
  python3 import_drawings.py discord https://discord.com/channels/111/222 --since 2026-12-01
  python3 import_drawings.py folder ~/Downloads/contest-art

The bot token comes from the DISCORD_BOT_TOKEN environment variable, or is asked
for with hidden input. It is never written to disk. Setup steps: HOW_TO.md.
"""

from __future__ import annotations

import argparse
import getpass
import json
import os
import re
import shutil
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

API = "https://discord.com/api/v10"
USER_AGENT = "DiscordBot (https://discord.com/developers/docs, 1.0)"
DISCORD_EPOCH_MS = 1420070400000
FORUM_TYPES = {15, 16}  # forum channel, media channel: posts are threads
PAGE_SIZE = 100
MAX_RETRIES = 5
TIMEOUT_S = 60
COMMENT_LIMIT = 280
SHOWABLE_EXTS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".bmp"}
GENERATED_RE = re.compile(r"^\d{3,4}\.(png|jpe?g|gif|webp|avif|bmp)$", re.IGNORECASE)
SCRIPT_DIR = Path(__file__).resolve().parent


class ImporterError(Exception):
    """A problem the person running the script can fix; the message says how."""


# ---------------------------------------------------------------- pure helpers

def parse_channel_id(value: str) -> str:
    """Accept a bare channel ID or a discord.com/channels/<guild>/<channel>[/<msg>] link."""
    ids = re.findall(r"\d{15,21}", value or "")
    if not ids:
        raise ImporterError(
            f"'{value}' is not a channel ID. In Discord: Settings > Advanced > Developer Mode on, "
            "then right-click the channel > Copy Channel ID."
        )
    if "channels/" in value and len(ids) >= 2:
        return ids[1]
    return ids[0]


def date_to_snowflake(day: str, end_of_day: bool = False) -> int:
    """YYYY-MM-DD (UTC) -> Discord snowflake at the start (or end) of that day."""
    try:
        moment = datetime.strptime(day, "%Y-%m-%d").replace(tzinfo=timezone.utc)
    except ValueError:
        raise ImporterError(f"Dates look like 2026-12-01, got '{day}'.") from None
    if end_of_day:
        moment += timedelta(days=1)
    ms = int(moment.timestamp() * 1000)
    return max(0, ms - DISCORD_EPOCH_MS) << 22


def clean_comment(content: str) -> str:
    """Turn Discord markup into plain caption text."""
    text = re.sub(r"<a?:(\w+):\d+>", r":\1:", content or "")      # custom emoji
    text = re.sub(r"<@[!&]?\d+>|<#\d+>|@everyone|@here", "", text)  # mentions
    text = re.sub(r"https?://\S+", "", text)
    text = re.sub(r"[*_~`|>]{1,3}", "", text)                      # markdown
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) > COMMENT_LIMIT:
        text = text[: COMMENT_LIMIT - 1].rstrip() + "…"
    return text


def author_name(message: dict) -> str:
    author = message.get("author") or {}
    return author.get("global_name") or author.get("username") or "unknown"


def file_ext(filename: str) -> str:
    ext = Path(filename or "").suffix.lower()
    return ".jpg" if ext == ".jpeg" else ext


def is_image(attachment: dict) -> bool:
    ctype = (attachment.get("content_type") or "").lower()
    return ctype.startswith("image/") or file_ext(attachment.get("filename", "")) in SHOWABLE_EXTS


def natural_key(path: Path) -> list:
    return [int(part) if part.isdigit() else part for part in re.split(r"(\d+)", path.name.lower())]


def pick_entries(messages: list[dict]) -> tuple[list[dict], list[str]]:
    """Image attachments from human-posted messages, oldest first.

    Returns (entries, skipped) where each entry has url/ext/author/comment and
    skipped lists images a browser cannot show (HEIC and similar)."""
    entries, skipped = [], []
    for msg in sorted(messages, key=lambda m: int(m["id"])):
        if (msg.get("author") or {}).get("bot"):
            continue
        for att in msg.get("attachments") or []:
            if not is_image(att):
                continue
            ext = file_ext(att.get("filename", ""))
            if ext not in SHOWABLE_EXTS:
                skipped.append(f"{att.get('filename')} from {author_name(msg)}")
                continue
            entries.append({"url": att["url"], "ext": ext, "author": author_name(msg),
                            "author_id": str((msg.get("author") or {}).get("id", "")),
                            "comment": clean_comment(msg.get("content", ""))})
    return entries, skipped


def render_list_js(items: list[dict]) -> str:
    stamp = datetime.now().strftime("%Y-%m-%d %H:%M")
    body = json.dumps(items, ensure_ascii=False, indent=1)
    return f"// Generated by import_drawings.py on {stamp}. Run it again to refresh.\nwindow.DRAWINGS = {body};\n"


# ---------------------------------------------------------------- Discord API

def explain_http(code: int, body: str) -> str:
    if code == 401:
        return "Discord rejected the bot token. Copy it again: Developer Portal > your app > Bot > Reset Token."
    if code == 403:
        return ("The bot can't read that channel. Check it was added to the server and has "
                "'View Channel' and 'Read Message History' on this channel.")
    if code == 404:
        return "Channel not found. Check the channel ID and that the bot is in that server."
    return f"Discord answered {code}: {body[:200]}"


def http_get(url: str, headers: dict) -> bytes:
    """GET with retries for rate limits (429), server errors and network blips."""
    for attempt in range(MAX_RETRIES):
        try:
            with urlopen(Request(url, headers=headers), timeout=TIMEOUT_S) as resp:
                return resp.read()
        except HTTPError as err:
            body = err.read().decode("utf-8", "replace")
            if err.code == 429:
                try:
                    wait = float(json.loads(body).get("retry_after", 1))
                except (ValueError, AttributeError):
                    wait = float(err.headers.get("Retry-After", 1) or 1)
                time.sleep(wait + 0.25)
                continue
            if err.code >= 500:
                time.sleep(1 + attempt)
                continue
            raise ImporterError(explain_http(err.code, body)) from None
        except (URLError, TimeoutError) as err:
            if attempt == MAX_RETRIES - 1:
                raise ImporterError(f"Could not reach Discord ({getattr(err, 'reason', err)}). Check the internet connection.") from None
            time.sleep(1 + attempt)
    raise ImporterError("Discord kept refusing; wait a minute and run the script again.")


class Discord:
    def __init__(self, token: str):
        self.headers = {"Authorization": f"Bot {token}", "User-Agent": USER_AGENT}

    def get(self, path: str, params: dict | None = None):
        url = API + path + ("?" + urlencode(params) if params else "")
        return json.loads(http_get(url, self.headers))

    def channel(self, channel_id: str) -> dict:
        return self.get(f"/channels/{channel_id}")

    def messages(self, channel_id: str, since: int | None, until: int | None) -> list[dict]:
        """All messages in a channel/thread between two snowflakes, newest pages first."""
        found, before = [], until
        while True:
            params = {"limit": PAGE_SIZE, **({"before": before} if before else {})}
            page = self.get(f"/channels/{channel_id}/messages", params)
            if not page:
                break
            found.extend(m for m in page if since is None or int(m["id"]) > since)
            oldest = min(int(m["id"]) for m in page)
            if len(page) < PAGE_SIZE or (since is not None and oldest <= since):
                break
            before = oldest
            print(f"  read {len(found)} messages…", flush=True)
        return found

    def forum_threads(self, channel: dict) -> list[str]:
        """Thread IDs of every post in a forum/media channel (open and archived)."""
        active = self.get(f"/guilds/{channel['guild_id']}/threads/active")
        ids = [t["id"] for t in active.get("threads", []) if t.get("parent_id") == channel["id"]]
        before = None
        while True:
            params = {"limit": 100, **({"before": before} if before else {})}
            page = self.get(f"/channels/{channel['id']}/threads/archived/public", params)
            threads = page.get("threads", [])
            ids.extend(t["id"] for t in threads)
            if not page.get("has_more") or not threads:
                break
            before = threads[-1]["thread_metadata"]["archive_timestamp"]
        return ids


# ---------------------------------------------------------------- output

def write_output(entries: list[dict], out_dir: Path, fetch, version: int | None = None) -> int:
    """Save images as 001.ext… plus drawings.js. Builds in a temp folder first so a
    failed run never wipes the drawings you already had. The ?v= tag on each file
    stops the browser from showing a cached picture from an earlier import."""
    version = version if version is not None else int(time.time())
    tmp = out_dir.with_name(out_dir.name + ".tmp")
    shutil.rmtree(tmp, ignore_errors=True)
    tmp.mkdir(parents=True)
    listed = []
    try:
        for i, entry in enumerate(entries, 1):
            name = f"{i:03d}{entry['ext']}"
            (tmp / name).write_bytes(fetch(entry))
            listed.append({"n": i, "file": f"{out_dir.name}/{name}?v={version}", "author": entry["author"],
                           "author_id": entry.get("author_id", ""), "comment": entry["comment"]})
            print(f"  [{i}/{len(entries)}] {name}  {entry['author']}", flush=True)
        (tmp / "drawings.js").write_text(render_list_js(listed), encoding="utf-8")
        out_dir.mkdir(parents=True, exist_ok=True)
        for old in out_dir.iterdir():
            if old.is_file() and (GENERATED_RE.match(old.name) or old.name == "drawings.js"):
                old.unlink()
        for new in tmp.iterdir():
            new.replace(out_dir / new.name)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    return len(listed)


# ---------------------------------------------------------------- commands

def read_token() -> str:
    token = os.environ.get("DISCORD_BOT_TOKEN", "").strip()
    if not token:
        if not sys.stdin.isatty():
            raise ImporterError("Set DISCORD_BOT_TOKEN or run this in a terminal so it can ask for the token.")
        token = getpass.getpass("Paste the bot token (typing stays hidden), then Enter: ").strip()
    token = re.sub(r"^Bot\s+", "", token)
    if len(token) < 50:
        raise ImporterError("That doesn't look like a bot token (too short). Copy it from Developer Portal > Bot > Reset Token.")
    return token


def import_discord(args, out_dir: Path) -> None:
    channel_id = parse_channel_id(args.channel)
    since = date_to_snowflake(args.since) if args.since else None
    until = date_to_snowflake(args.until, end_of_day=True) if args.until else None
    api = Discord(read_token())

    channel = api.channel(channel_id)
    print(f"Channel: #{channel.get('name', channel_id)}")
    sources = api.forum_threads(channel) if channel.get("type") in FORUM_TYPES else [channel_id]
    messages = []
    for source in sources:
        messages.extend(api.messages(source, since, until))
    print(f"Read {len(messages)} messages.")

    entries, skipped = pick_entries(messages)
    if not entries:
        if messages and not any(m.get("content") or m.get("attachments") for m in messages):
            raise ImporterError("The bot sees messages but not their pictures: turn on 'Message Content Intent' "
                                "(Developer Portal > your app > Bot) and run again.")
        raise ImporterError("No images found in that channel" + (" for those dates." if since or until else "."))

    count = write_output(entries, out_dir, lambda e: http_get(e["url"], {"User-Agent": USER_AGENT}))
    artists = len({e["author"] for e in entries})
    print(f"\nDone: {count} drawings from {artists} artists saved to {out_dir}")
    if skipped:
        print("Skipped (browsers can't show these, save them as PNG/JPG by hand):")
        for item in skipped:
            print("  -", item)


def import_folder(args, out_dir: Path) -> None:
    src = Path(args.folder).expanduser().resolve()
    if not src.is_dir():
        raise ImporterError(f"Folder not found: {src}")
    if src == out_dir.resolve():
        raise ImporterError("Point it at the folder with your saved pictures, not at the drawings folder itself.")
    files = sorted((p for p in src.iterdir() if p.is_file() and file_ext(p.name) in SHOWABLE_EXTS), key=natural_key)
    if not files:
        raise ImporterError(f"No PNG/JPG/GIF/WEBP images in {src}")
    entries = [{"path": p, "ext": file_ext(p.name), "author": "", "comment": ""} for p in files]
    count = write_output(entries, out_dir, lambda e: e["path"].read_bytes())
    print(f"\nDone: {count} drawings copied to {out_dir}")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Import contest drawings for the overlay.")
    parser.add_argument("--out", default=str(SCRIPT_DIR / "drawings"), help="output folder (default: drawings/ next to this script)")
    sub = parser.add_subparsers(dest="mode", required=True)
    d = sub.add_parser("discord", help="download every image from a Discord channel")
    d.add_argument("channel", help="channel ID or channel link")
    d.add_argument("--since", help="only posts from this day on, e.g. 2026-12-01 (UTC)")
    d.add_argument("--until", help="only posts up to and including this day (UTC)")
    f = sub.add_parser("folder", help="use images you already saved in a folder")
    f.add_argument("folder", help="folder with the images")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    out_dir = Path(args.out).expanduser().resolve()
    try:
        (import_discord if args.mode == "discord" else import_folder)(args, out_dir)
    except ImporterError as err:
        print(f"\nProblem: {err}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("\nStopped. Your old drawings folder was left as it was.", file=sys.stderr)
        return 130
    return 0


if __name__ == "__main__":
    sys.exit(main())
