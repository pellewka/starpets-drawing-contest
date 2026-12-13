"use strict";
/* Host remote: written into a pop-up window by contest.js (press P on the overlay).
 * It only calls window.opener.API, so it never shows on stream. */
window.REMOTE_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Remote · Drawing Contest</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
html{-webkit-font-smoothing:antialiased}
body{font:600 15px/1.4 "Nunito","Segoe UI",Arial,sans-serif;background:#1E1246;color:#FFF5FF;padding:14px;user-select:none}
h1{font-size:19px;display:flex;justify-content:space-between;align-items:center;gap:8px}
.chat{font-size:12px;padding:4px 10px;border-radius:999px;background:#6B2E3E;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:260px}
.chat.live{background:#1F7A4D}
button{border:none;border-radius:12px;background:#3D2C86;color:#fff;font-weight:800;font-size:14px;font-family:inherit;cursor:pointer;transition:transform 120ms ease-out,filter 120ms ease-out}
button:hover{filter:brightness(1.18)}button:active{transform:scale(.96)}
.tabs{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-top:12px}
.tabs button{padding:10px 2px;font-size:13px}
button.on{background:#E0365F;box-shadow:0 0 0 2px #fff inset}
.card{margin-top:12px;background:#fff;color:#3A1A62;border-radius:18px;padding:12px}
.card .top{display:flex;justify-content:space-between;font-weight:900}
.card img{width:100%;height:220px;object-fit:contain;background:#F6F0FF;border-radius:12px;margin-top:8px}
.card .c{font-size:13px;margin-top:6px;max-height:38px;overflow:hidden;color:#6E4C9C}
.sc{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-top:12px}
.sc button{padding:14px 0;font-size:22px;background:#4A3A8C}
.sc button.f{background:#FFC54D;color:#4A2A00}
.sc button.cur{box-shadow:0 0 0 3px #fff inset}
.nav{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}
.nav button{padding:16px;font-size:20px;background:#E0365F}
.row{display:flex;gap:8px;margin-top:10px;align-items:center}
.row input{flex:1;min-width:0;padding:10px;border-radius:10px;border:none;font-weight:700;font-size:15px;font-family:inherit}
.row button{padding:10px 14px}
.st{margin-top:12px;font-size:14px;line-height:1.6;background:#2C1D66;border-radius:14px;padding:10px 12px}
.box{margin-top:12px;background:#2C1D66;border-radius:14px;padding:10px 12px;font-size:14px}
.warn{display:none;margin-top:8px;padding:8px 10px;border-radius:10px;background:#7A5200;color:#FFE7A8;font-size:13px}
.warn.on{display:block}
.danger{display:flex;gap:8px;margin-top:12px}.danger button{flex:1;padding:9px;font-size:12px;background:#6B2E3E}
.go{background:#1F7A4D!important}
.simrow{display:flex;gap:8px;align-items:center;margin-top:10px;padding:8px 12px;border-radius:12px;background:#4A3A12;font-weight:800;cursor:pointer}
.simrow input{width:18px;height:18px}
.hint{font-size:12px;opacity:.65;margin-top:10px;line-height:1.5}
</style></head><body>
<h1>Host remote <span class="chat" id="chat">chat…</span></h1>
<label class="simrow"><input type="checkbox" id="sim"> Fake chat for rehearsal (its votes are wiped when you untick it)</label>
<div class="tabs">
 <button data-s="intro">Hello</button><button data-s="judge">Drawings</button><button data-s="end">Chat vote</button><button data-s="gift">Gift</button><button data-s="res">Results</button>
</div>
<div class="card"><div class="top"><span id="num">#</span><span id="pos"></span></div><img id="img" alt=""><div class="c" id="com"></div></div>
<div class="sc" id="sc"></div>
<div class="nav"><button id="pv">◀ Back</button><button id="nx">Next ▶</button></div>
<div class="row"><button id="su" style="flex:1">Results list ▲</button><button id="sd" style="flex:1">Results list ▼</button></div>
<div class="row"><input id="jn" type="number" min="1" placeholder="Jump to drawing #"><button id="jb">Open</button></div>
<div class="st" id="st"></div>
<div class="box"><b>Gift (SMOrc)</b> <span id="gst"></span>
 <div class="warn" id="pwarn">Set the real promo code before the gift opens! It still shows the placeholder.</div>
 <div class="row"><input id="pin" placeholder="Promo code"><button id="pbt">Save</button></div>
 <div class="row"><input id="gin" type="number" min="10" placeholder="SMOrcs needed"><button id="gbt">Save</button></div>
 <div class="row"><button id="gopen" class="go" style="flex:1">Open the gift now</button><button id="greset" style="background:#6B2E3E">Reset bar</button></div>
</div>
<div class="box"><b>Chat's favorites</b> <span id="mst"></span>
 <div class="row"><input id="min" type="number" min="0" placeholder="Min. votes (0 = auto)"><button id="mbt">Save</button></div>
 <div class="row"><input id="ban" placeholder="Hide from results: numbers, comma-separated"><button id="bbt">Save</button></div>
 <div class="row"><button id="exp" class="go" style="flex:1">Download all votes (file)</button></div>
</div>
<div class="danger"><button id="rj">Erase my scores</button><button id="rv">Erase chat votes</button></div>
<div class="hint">Keys work in this window too: 1–9 and 0 (=10) score, arrows / clicker flip pages.</div>
<script>
const A = () => window.opener && !window.opener.closed ? window.opener.API : null;
const $ = (id) => document.getElementById(id);
const stop = (e) => e.stopPropagation();
let h = ""; for (let i = 1; i <= 10; i++) h += '<button data-v="' + i + '">' + i + '</button>'; $("sc").innerHTML = h;
$("sc").onclick = (e) => { const v = e.target.dataset.v; if (v && A()) A().score(+v); };
document.querySelectorAll(".tabs button").forEach((b) => { b.onclick = () => A() && A().show(b.dataset.s); });
$("pv").onclick = () => A() && A().prev(); $("nx").onclick = () => A() && A().next();
$("su").onclick = () => A() && A().scroll(-1); $("sd").onclick = () => A() && A().scroll(1);
$("jb").onclick = () => { const n = parseInt($("jn").value, 10); if (n && A()) A().jump(n); $("jn").value = ""; };
$("jn").onkeydown = (e) => { stop(e); if (e.key === "Enter") $("jb").click(); };
["min", "ban", "pin", "gin"].forEach((id) => { $(id).onkeydown = stop; });
$("bbt").onclick = () => A() && A().setBanned(($("ban").value.match(/\\d+/g) || []).map(Number));
$("mbt").onclick = () => A() && A().setMin(parseInt($("min").value, 10) || 0);
$("exp").onclick = () => A() && A().exportData();
$("sim").onchange = () => A() && A().sim($("sim").checked);
$("pbt").onclick = () => A() && A().setPromo($("pin").value.trim().toUpperCase());
$("gbt").onclick = () => { const v = parseInt($("gin").value, 10); if (v && A()) A().setGoal(v); };
$("gopen").onclick = () => A() && A().openGift();
$("greset").onclick = () => { if (confirm("Reset the SMOrc bar and close the gift?")) A() && A().resetGift(); };
$("rj").onclick = () => { if (confirm("Erase all of my scores?")) A() && A().resetJ(); };
$("rv").onclick = () => { if (confirm("Erase all chat votes?")) A() && A().resetV(); };
document.addEventListener("keydown", (e) => { if (e.target.tagName === "INPUT") return; if (/^[0-9]$|^Arrow|^Page| /.test(e.key)) { e.preventDefault(); A() && A().key(e.key); } });
let lastFile = "";
const keep = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v; };
window.update = (s) => {
  document.querySelectorAll(".tabs button").forEach((b) => b.classList.toggle("on", b.dataset.s === s.screen));
  $("chat").className = "chat " + s.chat; $("chat").textContent = s.chat === "live" ? "connected: #" + s.channel : "chat not connected";
  $("sim").checked = s.sim;
  $("mst").textContent = "· drawings need " + s.minv + "+ votes" + (s.minFixed ? "" : " (auto)");
  keep("ban", s.banned); keep("min", s.minFixed || ""); keep("pin", s.promo); keep("gin", s.goal);
  $("pwarn").classList.toggle("on", s.promoIsDefault);
  $("gst").textContent = "· " + Math.min(s.smN, s.goal) + " / " + s.goal + (s.smDone ? " · opened" : "");
  $("num").textContent = s.total ? "Drawing #" + s.n : "No drawings loaded"; $("pos").textContent = s.total ? (s.idx + 1) + " of " + s.total : "";
  if (s.file !== lastFile) { if (s.file) $("img").src = s.file; else $("img").removeAttribute("src"); lastFile = s.file; }
  $("com").textContent = [s.comment, s.author ? "by " + s.author : ""].filter(Boolean).join(" · ");
  document.querySelectorAll("#sc button").forEach((b) => { const v = +b.dataset.v; b.classList.toggle("f", Boolean(s.score && v <= s.score)); b.classList.toggle("cur", v === s.score); });
  $("st").innerHTML = "My score: <b>" + (s.score || "none") + "</b><br>Chat on this drawing: <b>" + (s.vc ? s.va.toFixed(1) + " (" + s.vc + ")" : "no votes") + "</b><br>All chat votes: <b>" + s.all + "</b> · scored by me: <b>" + s.judged + " of " + s.total + "</b>";
};
if (A()) update(A().state());
<\/script></body></html>`;
