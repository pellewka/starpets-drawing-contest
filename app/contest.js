"use strict";
/* StarPets Holiday Drawing Contest: stream overlay.
 * Drawings come from drawings/drawings.js (written by import_drawings.py).
 * Twitch chat is read anonymously; nothing is ever posted to chat. */

/* ---------- config ---------- */
const params = new URLSearchParams(location.search);
const CHANNEL = (params.get("channel") || "starpetsam_usa").replace(/^#/, "").trim().toLowerCase();
const CMD = "!vote";
const DEFAULT_PROMO = "SNOWBALL";
const DEFAULT_GOAL = 500;
const JUDGE_TOP = 20;
const VIEWER_TOP = 5;
const FEED_MAX = 40;
const SNOWFLAKES = 60;
const STORE_PREFIX = "spdraw_us_";

const DRAWINGS = (Array.isArray(window.DRAWINGS) ? window.DRAWINGS : [])
  .filter((d) => d && typeof d.file === "string" && d.file)
  .map((d, i) => ({ n: Number.isInteger(d.n) && d.n > 0 ? d.n : i + 1, file: d.file, author: String(d.author || ""), authorId: String(d.author_id || ""), comment: String(d.comment || "") }));
const N = DRAWINGS.length;
const byN = new Map(DRAWINGS.map((d) => [d.n, d]));

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const store = {
  get(k, d) { try { const v = localStorage.getItem(STORE_PREFIX + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(STORE_PREFIX + k, JSON.stringify(v)); } catch (e) { console.warn("Could not save", k, e); } }
};

let scores = store.get("scores", {});   // {n: 1..10}
let votes = store.get("votes", {});     // {n: {nick: score}}
let cur = N ? clamp(store.get("cur", 0), 0, N - 1) : 0;
let screen = "intro";
const curDrawing = () => (N ? DRAWINGS[cur] : null);

/* ---------- scale the 1920x1080 canvas to the window ---------- */
function fit() {
  const k = Math.min(innerWidth / 1920, innerHeight / 1080), s = document.documentElement.style;
  s.setProperty("--k", k); s.setProperty("--cw", innerWidth / k + "px"); s.setProperty("--ch", innerHeight / k + "px");
}
addEventListener("resize", fit); fit();

/* ---------- snow ---------- */
(function makeSnow() {
  let h = "";
  for (let i = 0; i < SNOWFLAKES; i++) {
    const bokeh = i % 9 === 0, z = bokeh ? 12 + Math.random() * 8 : 3 + Math.random() * 6;
    h += `<i class="${bokeh ? "bk" : ""}" style="left:${Math.random() * 100}%;width:${z}px;height:${z}px;opacity:${(bokeh ? .25 : .35) + Math.random() * .5};--dx:${Math.random() * 120 - 60}px;animation-duration:${(bokeh ? 7 : 10) + Math.random() * 10}s;animation-delay:${-Math.random() * 20}s"></i>`;
  }
  $("snow").innerHTML = h;
})();

/* ---------- screens ---------- */
const SCREENS = { intro: "sIntro", judge: "sJudge", end: "sEnd", gift: "sGift", res: "sRes" };
function show(name) {
  screen = name;
  Object.entries(SCREENS).forEach(([key, id]) => $(id).classList.toggle("on", key === name));
  $("chat").style.display = name === "res" ? "none" : "flex";
  if (name === "judge") render();
  if (name === "end") drawEnd();
  if (name === "res") drawRes();
  if (name === "gift") drawGift();
  drawVstat(); drawHow(); upd();
}

/* ---------- judging ---------- */
(function buildStars() {
  let h = "";
  for (let i = 10; i >= 1; i--) h += `<div class="st" data-v="${i}"><b>${i}</b><span class="sw"><img src="landing_assets/star_off.png" alt=""><img class="on" src="landing_assets/star_on.png" alt=""></span></div>`;
  $("stars").innerHTML = h;
  $("stars").querySelectorAll(".st").forEach((el) => { el.onclick = () => setScore(+el.dataset.v); });
})();
function drawStars(v, animate) {
  $("stars").querySelectorAll(".st").forEach((el) => {
    const s = +el.dataset.v, f = v && s <= v;
    el.classList.remove("f"); el.classList.toggle("top", Boolean(f && s === v));
    el.style.setProperty("--d", animate ? (s - 1) * 0.05 + "s" : "0s");
    if (f) { if (animate) void el.offsetWidth; el.classList.add("f"); }
  });
  $("big").innerHTML = v ? `${v}<small>/10</small>` : "–";
  const st = $("stamp");
  st.classList.remove("on");
  if (v) { $("stampV").textContent = v + " / 10"; if (animate) void st.offsetWidth; st.classList.add("on"); }
}
function setScore(v) {
  const d = curDrawing(); if (!d) return;
  scores = { ...scores, [d.n]: v }; store.set("scores", scores);
  drawStars(v, true); ding(v); upd();
}
function render() {
  const d = curDrawing(), pic = $("pic");
  pic.querySelector(".empty")?.remove();
  if (!d) {
    $("tag").textContent = "#–"; $("prog").textContent = "0 drawings";
    $("img").removeAttribute("src"); $("amb").removeAttribute("src");
    pic.insertAdjacentHTML("beforeend", '<div class="empty"><b>No drawings loaded yet</b>Run import_drawings.py (see HOW_TO.md), then reload this page.</div>');
    $("capT").textContent = ""; $("capA").textContent = "";
    drawStars(0, false); upd(); return;
  }
  $("tag").textContent = "#" + d.n;
  $("prog").textContent = (cur + 1) + " of " + N;
  [$("img"), $("amb")].forEach((img) => { img.classList.remove("in"); img.src = d.file; void img.offsetWidth; img.classList.add("in"); });
  $("capT").textContent = d.comment;
  $("capA").textContent = d.author ? "by " + d.author : "";
  drawStars(scores[d.n] || 0, false);
  drawVstat();
  store.set("cur", cur);
  upd();
}
function go(step) {
  if (screen !== "judge") return;
  const nx = cur + step;
  if (nx >= N) { show("end"); return; }
  if (nx < 0) { show("intro"); return; }
  cur = nx; render();
}
function scrollRes(d) { const l = $("listJ"); l.scrollTop += d * (l.clientHeight - 80); }
const NEXT = { intro: () => show("judge"), judge: () => go(1), end: () => show("gift"), gift: () => show("res"), res: () => scrollRes(1) };
const PREV = { judge: () => go(-1), end: () => show("judge"), gift: () => show("end"), res: () => show("gift") };
function next() { NEXT[screen]?.(); }
function prev() { PREV[screen]?.(); }
$("prev").onclick = prev;
$("next").onclick = next;
$("toRes").onclick = () => show("gift");
$("backJ").onclick = () => show("judge");
$("backE").onclick = () => show("gift");

function onKey(e) {
  if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
  if (screen === "judge" && /^[0-9]$/.test(e.key)) { setScore(e.key === "0" ? 10 : +e.key); return; }
  if (screen === "res" && ["ArrowDown", "PageDown", " "].includes(e.key)) { e.preventDefault(); scrollRes(1); return; }
  if (screen === "res" && ["ArrowUp", "PageUp"].includes(e.key)) { e.preventDefault(); scrollRes(-1); return; }
  if (["ArrowRight", "PageDown", "ArrowDown", " "].includes(e.key)) { e.preventDefault(); next(); }
  else if (["ArrowLeft", "PageUp", "ArrowUp"].includes(e.key)) { e.preventDefault(); prev(); }
  else if (/^[pPзЗ]$/.test(e.key)) openRemote();
}
addEventListener("keydown", onKey);

/* ---------- sound ---------- */
let ac = null;
function tone(freq, at, len, vol) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = "triangle"; o.frequency.value = freq; g.gain.value = vol;
  o.connect(g); g.connect(ac.destination);
  const t = ac.currentTime + at; o.start(t); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.stop(t + len + .05);
}
function withAudio(fn) { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); fn(); } catch (e) { console.warn("Sound unavailable", e); } }
function ding(v) { withAudio(() => { const n = Math.max(2, Math.round(v / 2)); for (let i = 0; i < n; i++) tone(520 * Math.pow(1.122, i), i * .07, .25, .05); }); }
function fanfare() { withAudio(() => [523, 659, 784, 1047].forEach((fr, i) => tone(fr, i * .12, .5, .07))); }

/* ---------- viewer votes ---------- */
// "!vote 7 9", "vote #7 - 9", "!art 7 9/10", "rate 7: 9" (old Russian "!рисунок 7 9" still works)
const VOTE_RE = /(?:^|[^a-zа-я0-9_])[!\/]?\s*(?:vote|art|draw(?:ing)?|rate|pic|рис[а-я]{0,8})\.?\s*[№#]?\s*(\d{1,3})(?!\d)/gi;
const SCORE_RE = /^\s*(?:[-–—:=.,;]|\s)*\s*(\d{1,2})(?!\d)/;
function parseVote(text) {
  const t = String(text).toLowerCase().replace(/ё/g, "е");
  for (const m of t.matchAll(VOTE_RE)) {        // "pic 3 is cool !vote 3 9" still finds the vote
    const s = t.slice(m.index + m[0].length).match(SCORE_RE); if (!s) continue;
    const n = +m[1], score = +s[1];
    if (score >= 1 && score <= 10 && byN.has(n)) return { n, score };
  }
  return null;
}
function addVote(nick, text) {
  const v = parseVote(text); if (!v) return null;
  const k = nick.toLowerCase(), box = votes[v.n] || {};
  if (Object.hasOwn(box, k)) return null;     // only the first vote per drawing counts
  votes = { ...votes, [v.n]: { ...box, [k]: v.score } }; store.set("votes", votes);
  return v;
}
function stat(n) { const a = Object.values(votes[n] || {}); return { c: a.length, avg: a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0 }; }
const plural = (c, word = "vote") => c + " " + word + (c === 1 ? "" : "s");
function totals() { let all = 0, drw = 0; for (const n in votes) { const c = Object.keys(votes[n]).length; all += c; if (c) drw++; } return { all, drw }; }
function drawVstat() {
  const d = curDrawing();
  if (screen === "intro" || (screen === "judge" && !d)) { $("vAvg").textContent = ""; $("vCnt").textContent = "votes will show up here"; return; }
  if (screen === "judge") { const s = stat(d.n); $("vAvg").textContent = s.c ? s.avg.toFixed(1) : "–"; $("vCnt").textContent = s.c ? "· " + plural(s.c) : "no votes yet"; return; }
  const t = totals(); $("vAvg").textContent = t.all; $("vCnt").textContent = "votes on " + plural(t.drw, "drawing");
}
function drawEnd() { $("endCnt").textContent = plural(totals().all); drawVstat(); }

/* ---------- chat feed ---------- */
const FALLBACK_COLORS = ["#FF8FB1", "#7CC8FF", "#7CF0B4", "#C9A2FF", "#FFB86B", "#FF9AE8", "#6FE3D6", "#FFE07A"];
// Twitch name colors are picked for white/black chat; lift dark ones so they read on the purple glass.
function readable(hex, nick) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || "");
  if (!m) return FALLBACK_COLORS[[...nick].reduce((a, ch) => a + ch.charCodeAt(0), 0) % FALLBACK_COLORS.length];
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255, f = lum < .6 ? (.6 - lum) / (1 - lum) + .15 : 0;
  return `rgb(${[r, g, b].map((c) => Math.round(c + (255 - c) * f)).join(",")})`;
}
const SMORC_IMG = '<img class="emo" src="landing_assets/smorc.webp" alt="SMOrc">';
function onChat(nick, color, text) {
  if (!nick || nick.toLowerCase() === CHANNEL) return;
  if (screen === "gift" && !smDone) countSmorc(nick, text);
  const v = addVote(nick, text);
  const el = document.createElement("div");
  el.className = "m" + (v ? " vote" : "");
  el.innerHTML = (v ? `<span class="ok">#${v.n} · ${v.score}</span>` : "") + `<b style="color:${readable(color, nick)}">${esc(nick)}:</b>${esc(text).replace(/smorc/gi, SMORC_IMG)}`;
  const f = $("feedIn"); f.appendChild(el);
  while (f.children.length > FEED_MAX) f.firstChild.remove();
  while (f.offsetHeight > $("feed").clientHeight && f.children.length > 1) f.firstChild.remove();
  if (v) { drawVstat(); if (screen === "end") drawEnd(); upd(); }
}

/* ---------- Twitch chat (anonymous, read only) ---------- */
let ws = null, retry = 0, retryT = null, chatState = "";
function setChat(state, txt) { chatState = state; $("cstat").className = state; $("ctxt").textContent = txt; upd(); }
function connect() {
  clearTimeout(retryT);
  if (ws) { ws.onclose = null; try { ws.close(); } catch (e) { /* already closed */ } }
  setChat("", "Connecting…");
  try { ws = new WebSocket("wss://irc-ws.chat.twitch.tv:443"); } catch (e) { setChat("err", "Offline"); return sched(); }
  ws.onopen = () => { ws.send("CAP REQ :twitch.tv/tags"); ws.send("PASS SCHMOOPIIE"); ws.send("NICK justinfan" + Math.floor(10000 + Math.random() * 80000)); ws.send("JOIN #" + CHANNEL); };
  ws.onmessage = (ev) => String(ev.data).split("\r\n").forEach((line) => {
    if (!line) return;
    if (line.startsWith("PING")) { ws.send("PONG :tmi.twitch.tv"); return; }
    if (/ 366 /.test(line) || / JOIN #/.test(line)) { retry = 0; setChat("live", "#" + CHANNEL); return; }
    const m = line.match(/^(?:@(\S+) )?:(\w+)!\S+ PRIVMSG #\S+ :(.*)$/); if (!m) return;
    const tags = Object.fromEntries((m[1] || "").split(";").map((kv) => kv.split("=")));
    onChat(tags["display-name"] || m[2], tags.color, m[3]);
  });
  ws.onerror = () => setChat("err", "Offline");
  ws.onclose = () => { setChat("err", "Reconnecting…"); sched(); };
}
function sched() { retry++; retryT = setTimeout(connect, Math.min(15000, 1500 * retry)); }
window.__testChat = (n, t, c) => onChat(n, c || null, t);

/* ---------- gift challenge ---------- */
let GOAL = store.get("goal", DEFAULT_GOAL), PROMO = store.get("promo", DEFAULT_PROMO);
let smN = store.get("smN", 0), smDone = store.get("smDone", false), smBy = {};
function countSmorc(nick, text) {
  const k = Math.min(20, (String(text).match(/smorc/gi) || []).length); if (!k) return;
  if (isFake(nick)) store.set("simGift", true);
  smN += k; smBy = { ...smBy, [nick]: (Object.hasOwn(smBy, nick) ? smBy[nick] : 0) + k }; store.set("smN", smN);
  drawGift(); if (smN >= GOAL) openGift();
}
function drawHow() {
  const g = screen === "gift", d = curDrawing();
  $("howL1").textContent = g ? "Open the gift together:" : "Rate a drawing from 1 to 10:";
  $("howCmd").innerHTML = g ? "SMOrc " + SMORC_IMG : CMD + " " + (screen === "judge" && d ? d.n : 5) + " 10";
  $("howL2").textContent = g ? "every SMOrc you type fills the bar" : "drawing number, then your score · first vote counts";
  $("vstat").style.display = g ? "none" : "flex";
}
function drawGift() {
  const f = Math.min(1, smN / GOAL);
  $("gbar").querySelector("i").style.width = f * 100 + "%";
  $("gbar").classList.toggle("full", f >= 1);
  $("gN").textContent = Math.min(smN, GOAL) + " / " + GOAL;
  $("pCode").textContent = PROMO;
  const gf = $("gift");
  gf.classList.remove("lv1", "lv2", "lv3");
  gf.classList.toggle("open", smDone);
  if (!smDone) { if (f > .66) gf.classList.add("lv3"); else if (f > .33) gf.classList.add("lv2"); else if (f > 0) gf.classList.add("lv1"); }
  $("rays").classList.toggle("on", smDone);
  $("promo").classList.toggle("on", smDone);
  $("gTitle").textContent = smDone ? "The gift is open!" : "Open the gift!";
  $("gSub").innerHTML = smDone ? "Thanks, chat! Here's your promo code:" : "Spam <b>SMOrc</b>" + SMORC_IMG + " in chat, every one fills the bar";
  const top = Object.entries(smBy).sort((a, b) => b[1] - a[1]).slice(0, 3);
  $("gtop").innerHTML = top.length && !smDone ? "Top spammers:<br>" + top.map((x, i) => `${i + 1}. <b>${esc(x[0])}</b> · ${x[1]}`).join("<br>") : "";
  upd();
}
function openGift() {
  if (smDone) return;
  smDone = true; store.set("smDone", true); drawGift(); confetti(); fanfare();
}
function resetGift() { smN = 0; smDone = false; smBy = {}; store.set("smN", 0); store.set("smDone", false); drawGift(); }
function confetti() {
  const cols = ["#FFC54D", "#FF6E90", "#FFFFFF", "#7CC8FF", "#C9A2FF", "#7CF0B4"], cv = $("canvas"), W = cv.offsetWidth;
  for (let i = 0; i < 140; i++) {
    const c = document.createElement("i"); c.className = "cf";
    c.style.left = Math.random() * W + "px"; c.style.background = cols[i % cols.length];
    c.style.setProperty("--dx", Math.random() * 200 - 100 + "px"); c.style.animationDelay = Math.random() * .9 + "s";
    cv.appendChild(c); setTimeout(() => c.remove(), 3800);
  }
}

/* ---------- results ---------- */
// Chat's favorites need a minimum number of votes: set in the remote, otherwise automatic
// (the highest threshold up to 10 that still lets at least 5 drawings in).
let BANNED = store.get("banned", []);      // drawing numbers hidden from results
const okD = (d) => !BANNED.includes(d.n);
// one artist = one place: keep their best entry (Discord user id when known, so two "Luna"s stay apart)
const authorKey = (d) => (d.authorId ? "id:" + d.authorId : (d.author || ("#" + d.n)).normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase());
function uniqueAuthors(list, taken, max) {
  const seen = new Set(taken || []), out = [];
  for (const d of list) { const k = authorKey(d); if (seen.has(k)) continue; seen.add(k); out.push(d); if (out.length >= max) break; }
  return out;
}
function judgeTop() { return uniqueAuthors(DRAWINGS.filter((d) => scores[d.n] && okD(d)).sort((a, b) => scores[b.n] - scores[a.n] || a.n - b.n), [], JUDGE_TOP); }
function minVotes() {
  const fixed = store.get("minv", 0); if (fixed > 0) return fixed;
  const jt = judgeTop(), ex = new Set(jt.map((d) => d.n)), exA = new Set(jt.map(authorKey));
  const counts = DRAWINGS.filter((d) => !ex.has(d.n) && !exA.has(authorKey(d)) && okD(d)).map((d) => stat(d.n).c);
  for (let t = 10; t > 1; t--) if (counts.filter((c) => c >= t).length >= VIEWER_TOP) return t;
  return 1;
}
function exportData() {
  const rows = DRAWINGS.map((d) => { const s = stat(d.n); return { n: d.n, author: d.author, judge_score: scores[d.n] || null, chat_votes: s.c, chat_avg: s.c ? +s.avg.toFixed(2) : null }; });
  const blob = new Blob([JSON.stringify({ exported: new Date().toISOString(), channel: CHANNEL, min_votes: minVotes(), drawings: rows, scores, votes }, null, 1)], { type: "application/json" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "starpets-contest-votes.json"; document.body.appendChild(a); a.click(); a.remove();
}
function row(i, d, val) {
  return `<div class="row ${i < 3 ? "p" + (i + 1) : ""}" style="animation-delay:${i * .06}s"><span class="pl">${i + 1}</span><img src="${esc(d.file)}" alt=""><span class="n">#${d.n}</span><span class="t">${esc(d.comment || d.author || "")}</span><span class="v num">${val}</span></div>`;
}
function drawRes() {
  const j = judgeTop(), ex = new Set(j.map((d) => d.n));
  $("listJ").scrollTop = 0;
  $("listJ").innerHTML = j.length ? j.map((d, i) => row(i, d, scores[d.n] + "<small>/10</small>")).join("") : '<div class="empty">No scores yet</div>';
  const T = minVotes();
  $("minNote").textContent = "one entry per artist, skipping artists already in my top" + (T > 1 ? " · at least " + plural(T) : "");
  const ranked = DRAWINGS.filter((d) => !ex.has(d.n) && okD(d)).map((d) => ({ d, s: stat(d.n) })).filter((x) => x.s.c >= T).sort((a, b) => b.s.avg - a.s.avg || b.s.c - a.s.c || a.d.n - b.d.n);
  const keep = new Set(uniqueAuthors(ranked.map((x) => x.d), j.map(authorKey), VIEWER_TOP).map((d) => d.n));
  const v = ranked.filter((x) => keep.has(x.d.n));
  $("listV").innerHTML = v.length ? v.map((x, i) => row(i, x.d, x.s.avg.toFixed(2) + ` <small>(${x.s.c})</small>`)).join("") : '<div class="empty">No votes yet</div>';
}

/* ---------- chat simulation (for rehearsing) ----------
 * Fake chatters carry a " (fake)" tag (a space is impossible in a Twitch name), so their votes
 * and any gift progress they made are wiped when fake chat is turned off or the page reloads. */
const FAKE_TAG = " (fake)";
const isFake = (nick) => String(nick).toLowerCase().endsWith(FAKE_TAG);
function purgeFake() {
  const clean = Object.fromEntries(Object.entries(votes).map(([n, box]) => [n, Object.fromEntries(Object.entries(box).filter(([k]) => !isFake(k)))]));
  if (JSON.stringify(clean) !== JSON.stringify(votes)) { votes = clean; store.set("votes", votes); }
  if (store.get("simGift", false)) { store.set("simGift", false); resetGift(); }
}
const SIM =["snowy_mila", "PetLover22", "xX_Frost_Xx", "candy_cane7", "adoptme_fan", "lucky_luna", "pixel_pup", "GiftHunter", "ice_queen", "tommy2014", "NinjaPanda", "sparkle_sam", "kitty_kat", "Max2013", "bunny_hop", "cocoa_cat", "RobloxRex", "jelly_bean", "frosty_fox", "MegaNeonGirl"];
const TALK = ["hi!", "hello everyone 👋", "wow so pretty", "is mine next??", "😍😍😍", "this one is the best!", "happy holidays!", "aww so cute", "next!", "what a cute pet", "love it", "❤️❤️"];
let simT = null, simOn = false;
const pick = (a) => a[Math.floor(Math.random() * a.length)];
function simTick() {
  const nick = pick(SIM) + FAKE_TAG, r = Math.random(), d = curDrawing(); let txt, delay = 900;
  if (screen === "gift" && !smDone) { txt = r < .85 ? Array(1 + Math.floor(Math.random() * 6)).fill("SMOrc").join(" ") : pick(TALK); delay = 260; }
  else if (screen === "judge" && d) { const sc = 5 + Math.floor(Math.random() * 6); txt = r < .6 ? pick([`!vote ${d.n} ${sc}`, `vote ${d.n} ${sc}`, `!vote #${d.n} - ${sc}`, `!vote ${d.n} ${sc}/10`]) : pick(TALK); }
  else if (screen === "end" && N) { txt = r < .7 ? `!vote ${pick(DRAWINGS).n} ${3 + Math.floor(Math.random() * 8)}` : pick(TALK); }
  else txt = pick(TALK);
  onChat(nick, null, txt);
  simT = setTimeout(simTick, delay * (.5 + Math.random()));
}
function setSim(on) {
  simOn = !!on; clearTimeout(simT);
  if (simOn) simTick(); else { purgeFake(); drawVstat(); if (screen === "end") drawEnd(); if (screen === "res") drawRes(); }
  upd();
}

/* ---------- host remote (separate pop-up window) ---------- */
let rw = null;
window.API = {
  next, prev,
  score: (v) => { if (screen !== "judge") show("judge"); setScore(v); },
  show: (n) => show(n),
  jump: (n) => { const i = DRAWINGS.findIndex((d) => d.n === n); if (i >= 0) { cur = i; show("judge"); } },
  key: (k) => onKey({ key: k, target: null, preventDefault() {} }),
  openGift: () => { if (simOn) store.set("simGift", true); if (screen !== "gift") show("gift"); openGift(); },
  resetGift: () => resetGift(),
  sim: (on) => setSim(on),
  setMin: (v) => { store.set("minv", v > 0 ? v : 0); if (screen === "res") drawRes(); upd(); },
  exportData: () => exportData(),
  setBanned: (arr) => { BANNED = arr; store.set("banned", arr); if (screen === "res") drawRes(); upd(); },
  scroll: (d) => { if (screen !== "res") show("res"); scrollRes(d); },
  setPromo: (v) => { PROMO = v || DEFAULT_PROMO; store.set("promo", PROMO); drawGift(); },
  setGoal: (v) => { if (v >= 10) { GOAL = v; store.set("goal", v); drawGift(); if (screen === "gift" && smN >= GOAL) openGift(); } },
  resetJ: () => { scores = {}; store.set("scores", scores); render(); upd(); },
  resetV: () => { votes = {}; store.set("votes", votes); drawVstat(); if (screen === "end") drawEnd(); upd(); },
  state: () => {
    const d = curDrawing(), s = d ? stat(d.n) : { c: 0, avg: 0 };
    return {
      screen, idx: cur, total: N, n: d ? d.n : 0, file: d ? new URL(d.file, location.href).href : "", comment: d ? d.comment : "", author: d ? d.author : "",
      score: d ? scores[d.n] || 0 : 0, sim: simOn, minv: minVotes(), banned: BANNED.join(", "), minFixed: store.get("minv", 0),
      smN, goal: GOAL, promo: PROMO, promoIsDefault: PROMO === DEFAULT_PROMO, smDone, vc: s.c, va: s.avg, all: totals().all,
      judged: Object.keys(scores).length, chat: chatState, channel: CHANNEL
    };
  }
};
function upd() { try { if (rw && !rw.closed && rw.update) rw.update(API.state()); } catch (e) { console.warn("Remote update failed", e); } }
function openRemote() {
  if (rw && !rw.closed) { rw.focus(); return; }
  rw = window.open("", "spdraw_us_remote", "width=480,height=940");
  if (!rw) { alert("The browser blocked the remote window. Allow pop-ups for this page, then press P again."); return; }
  try { if (!rw.update) { rw.document.open(); rw.document.write(window.REMOTE_HTML); rw.document.close(); } } catch (e) { console.error("Could not open the remote", e); }
  upd();
}
$("gear").onclick = openRemote;

/* ---------- start ---------- */
purgeFake();
$("introCmd").textContent = CMD + " 5 10";
$("stepCmd").textContent = CMD;
$("endCmd").textContent = CMD + " number score";
render();
show("intro");
connect();
