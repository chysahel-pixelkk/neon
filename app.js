import { connect } from "./fb.js";
import { SITE_NAME } from "./config.js";
import { $, $$, esc, img, millis, fmt, uid, shuffle, TYPES, toast, math, compress, score, chapterTable } from "./common.js";

const db = connect("student");
const app = $("#app");
$("#site").textContent = SITE_NAME;
let me, offset = 0, ticker;
const now = () => Date.now() + offset;
const QUOTES = [
  "আজকের ছোট চেষ্টাই কালকের বড় সাফল্য।",
  "ভুল মানে থেমে যাওয়া নয়, শেখার আরেকটা সুযোগ।",
  "প্রতিদিন একটু একটু করে এগোলেই পাহাড় পার হওয়া যায়।",
  "নিজের গতিকালের সাথে প্রতিযোগিতা করো, অন্যের সাথে নয়।",
  "যে প্রশ্ন করতে জানে, সে শিখতেও জানে।",
  "মনোযোগ দিয়ে পড়া এক ঘণ্টা, অমনোযোগী পাঁচ ঘণ্টার চেয়ে দামি।"
];

async function syncClock() {
  try {
    const r = await fetch(location.pathname, { method: "HEAD", cache: "no-store" });
    const d = Date.parse(r.headers.get("date"));
    if (d && Math.abs(d - Date.now()) > 5000) offset = d - Date.now();
  } catch {}
}
const graceMs = e => (Number(e.grace) || 0) * 60000;
const released = e => now() > millis(e.end) + graceMs(e);
const deadline = (a, e) => Math.min((millis(a.startedAt) || now()) + e.duration * 60000, millis(e.end));

async function home() {
  clearInterval(ticker);
  const [exams, mine] = await Promise.all([db.list("exams", "published", true), db.list("attempts", "uid", me.uid)]);
  const byExam = Object.fromEntries(mine.map(a => [a.examId, a]));
  exams.sort((a, b) => millis(b.start) - millis(a.start));
  app.innerHTML = `<section class="hero"><h1>স্বাগতম! 👋</h1><p>“${QUOTES[Math.floor(Math.random() * QUOTES.length)]}”</p></section>
  ${mine.length ? `<button class="alt" id="prog">📊 আমার অগ্রগতি</button>` : ""}
  <h2>পরীক্ষাসমূহ</h2>` + (exams.map(e => {
    const a = byExam[e.id], t = now();
    let state = t < millis(e.start) ? "⏳ শুরু হয়নি" : t > millis(e.end) ? "🔒 সময় শেষ" : "🟢 চলছে";
    let btn = "";
    if (a && released(e)) btn = `<a class="btn" href="#result/${e.id}">ফলাফল দেখো</a>`;
    else if (a && (a.submitted || t > deadline(a, e) + graceMs(e))) btn = `<p class="muted">✅ জমা হয়েছে। ফলাফল: ${fmt(millis(e.end) + graceMs(e))} এর পর</p>`;
    else if (t >= millis(e.start) && t <= millis(e.end)) btn = `<a class="btn" href="#exam/${e.id}">${a ? "চালিয়ে যাও" : "পরীক্ষা দাও"}</a>`;
    return `<div class="card"><span class="tag">${esc(e.subjectName)}</span> ${state}<h3>${esc(e.title)}</h3>
      <p class="muted">${esc(e.chapter)}${e.topic ? " · " + esc(e.topic) : ""}<br>সময়: ${e.duration} মিনিট · পূর্ণমান: ${e.totalMarks} · প্রশ্ন: ${e.count}<br>${fmt(e.start)} → ${fmt(e.end)}</p>${btn}</div>`;
  }).join("") || `<p class="muted">এখনো কোনো পরীক্ষা নেই।</p>`);
  $("#prog")?.addEventListener("click", () => location.hash = "progress");
}

async function examPage(id) {
  const e = await db.get("exams/" + id);
  if (!e) return home();
  const aid = `${id}_${me.uid}`;
  let a = await db.get("attempts/" + aid);
  if (a) return runExam(e, a);
  if (now() < millis(e.start) || now() > millis(e.end)) { toast("এখন এই পরীক্ষার সময় নয়"); location.hash = ""; return; }
  app.innerHTML = `<div class="card"><h2>${esc(e.title)}</h2><p class="muted">সময় ${e.duration} মিনিট। শুরু করলে ঘড়ি আর থামবে না।</p>
    <label>তোমার নাম<input id="name" maxlength="60" value="${esc(localStorage.getItem("name") || "")}"></label><button id="go">শুরু করো</button></div>`;
  $("#go").onclick = async ev => {
    const name = $("#name").value.trim();
    if (!name) return toast("আগে নাম লেখো");
    ev.target.disabled = true;
    try {
      localStorage.setItem("name", name);
      const qs = await db.list(`exams/${id}/questions`);
      qs.sort((x, y) => x.order - y.order);
      const order = (e.random ? shuffle(qs) : qs).map(q => q.id);
      await db.set("attempts/" + aid, { examId: id, uid: me.uid, name, order, startedAt: db.now(), submitted: false });
      runExam(e, await db.get("attempts/" + aid));
    } catch (err) { console.error(err); toast("শুরু করা গেল না। আবার চেষ্টা করো"); ev.target.disabled = false; }
  };
}

async function runExam(e, a) {
  clearInterval(ticker);
  const base = `attempts/${a.id}`;
  const end = deadline(a, e), hardEnd = end + graceMs(e);
  if (a.submitted || now() > hardEnd) { location.hash = ""; return toast("পরীক্ষা জমা হয়ে গেছে"); }
  const [qs, saved, photos] = await Promise.all([db.list(`exams/${e.id}/questions`), db.list(base + "/answers"), db.list(base + "/photos")]);
  const byId = Object.fromEntries(qs.map(q => [q.id, q]));
  const ordered = a.order.map(i => byId[i]).filter(Boolean);
  const answers = Object.fromEntries(saved.map(x => [x.id, x]));
  const dirty = new Set(), timers = {};
  // নেট না থাকলে ফোনে রাখা কপি
  const backup = JSON.parse(localStorage.getItem("bk_" + a.id) || "{}");
  for (const [qid, v] of Object.entries(backup)) if (now() <= end) { answers[qid] = v; dirty.add(qid); }

  app.innerHTML = `<div class="timer"><span id="left"></span><span id="state">✓ সেভ আছে</span></div>
  <h2>${esc(e.title)}</h2>` + ordered.map((q, i) => `<div class="card" data-q="${q.id}">
    <span class="tag">${TYPES[q.type]} · ${q.marks} নম্বর</span><p class="pre"><b>${i + 1}.</b> ${esc(q.text)}</p>${img(q.image)}
    ${q.type === "mcq" ? q.options.map((o, k) => `<label class="opt"><input type="radio" name="${q.id}" value="${k}" ${answers[q.id]?.choice === k ? "checked" : ""}>${esc(o)}</label>`).join("")
      : `<textarea placeholder="উত্তর লেখো…" maxlength="20000">${esc(answers[q.id]?.text)}</textarea>`}
    ${q.type === "broad" ? `<label class="btn">📷 খাতার ছবি দাও<input type="file" accept="image/*" multiple hidden></label><div class="thumbs"></div>` : ""}
  </div>`).join("") + `<button id="submit">জমা দাও</button>`;
  math(app);

  const drawPhotos = qid => {
    const box = $(`[data-q="${qid}"] .thumbs`);
    box.innerHTML = photos.filter(p => p.qid === qid).map(p => `<div>${img(p.data)}<button class="bad" data-del="${p.id}">মুছো</button></div>`).join("");
    $$("[data-del]", box).forEach(b => b.onclick = async () => {
      try { await db.del(`${base}/photos/${b.dataset.del}`); photos.splice(photos.findIndex(p => p.id === b.dataset.del), 1); drawPhotos(qid); save(qid); }
      catch { toast("মোছা গেল না"); }
    });
  };

  const save = async qid => {
    clearTimeout(timers[qid]);
    const v = answers[qid] ||= {};
    const count = photos.filter(p => p.qid === qid).length;
    try {
      await db.set(`${base}/answers/${qid}`, { choice: v.choice ?? null, text: v.text || "", photoCount: count });
      dirty.delete(qid);
    } catch (err) { console.error(err); }
    if (!dirty.size) { localStorage.removeItem("bk_" + a.id); $("#state") && ($("#state").textContent = "✓ সেভ আছে"); }
  };
  const changed = (qid, patch) => {
    if (now() > end) return;
    answers[qid] = { ...answers[qid], ...patch };
    dirty.add(qid);
    localStorage.setItem("bk_" + a.id, JSON.stringify(Object.fromEntries([...dirty].map(i => [i, answers[i]]))));
    $("#state").textContent = "সেভ হচ্ছে…";
    clearTimeout(timers[qid]);
    timers[qid] = setTimeout(() => save(qid), 1500);
  };

  for (const q of ordered) {
    const card = $(`[data-q="${q.id}"]`);
    $$("input[type=radio]", card).forEach(r => r.onchange = () => changed(q.id, { choice: Number(r.value) }));
    const ta = $("textarea", card);
    if (ta) ta.oninput = () => changed(q.id, { text: ta.value });
    const file = $("input[type=file]", card);
    if (file) {
      drawPhotos(q.id);
      file.onchange = async () => {
        for (const f of file.files) {
          if (photos.filter(p => p.qid === q.id).length >= 6) { toast("এক প্রশ্নে সর্বোচ্চ ৬টা ছবি"); break; }
          try {
            toast("ছবি আপলোড হচ্ছে…");
            const data = await compress(f), pid = uid();
            await db.set(`${base}/photos/${pid}`, { qid: q.id, data });
            photos.push({ id: pid, qid: q.id, data });
            drawPhotos(q.id); await save(q.id);
          } catch (err) { console.error(err); toast("ছবি আপলোড হয়নি, আবার দাও"); }
        }
        file.value = "";
      };
    }
  }
  [...dirty].forEach(save);

  let finishing = false;
  const finish = async () => {
    if (finishing) return; finishing = true;
    clearInterval(ticker);
    await Promise.all([...dirty].map(save));
    try { await db.update(base, { submitted: true, submittedAt: db.now() }); toast("উত্তর জমা হয়েছে ✅"); }
    catch (err) { console.error(err); toast("সময় শেষ। সেভ হওয়া উত্তর জমা থাকবে"); }
    if (location.hash) location.hash = ""; else home();
  };
  $("#submit").onclick = () => confirm("জমা দিলে আর বদলানো যাবে না। জমা দেবে?") && finish();

  let locked = false, flushed = false;
  const tick = () => {
    const t = now();
    if (!$("#left")) return clearInterval(ticker);
    const ms = Math.max(0, (t <= end ? end : hardEnd) - t), s = Math.ceil(ms / 1000);
    $("#left").textContent = `${t <= end ? "⏱ বাকি" : "📷 শুধু ছবি আপলোড"} ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    // সময় শেষের ঠিক আগে না-সেভ হওয়া লেখা পাঠিয়ে দেয়
    if (!flushed && end - t <= 4000 && t <= end) { flushed = true; [...dirty].forEach(save); }
    if (t > end && !locked) {
      locked = true;
      $$("textarea, input[type=radio]").forEach(x => x.disabled = true);
      if (!graceMs(e) || !ordered.some(q => q.type === "broad")) finish();
      else toast("লেখার সময় শেষ। এখন খাতার ছবি আপলোড করো");
    }
    if (t >= hardEnd) finish();
  };
  ticker = setInterval(tick, 1000); tick();
}

async function loadResult(e, a) {
  const [qs, ans, keys, grades] = await Promise.all([
    db.list(`exams/${e.id}/questions`), db.list(`attempts/${a.id}/answers`),
    db.list(`exams/${e.id}/keys`), db.list(`attempts/${a.id}/grades`)]);
  const map = l => Object.fromEntries(l.map(x => [x.id, x]));
  const A = map(ans), K = map(keys), G = map(grades);
  qs.forEach(q => q.chapter ||= e.chapter);
  qs.sort((x, y) => a.order.indexOf(x.id) - a.order.indexOf(y.id));
  return { qs, A, K, G, s: score(qs, A, K, G) };
}

async function resultPage(id) {
  const e = await db.get("exams/" + id), a = await db.get(`attempts/${id}_${me.uid}`);
  if (!e || !a || !released(e)) { location.hash = ""; return; }
  const [{ qs, A, K, G, s }, photos] = await Promise.all([loadResult(e, a), db.list(`attempts/${a.id}/photos`)]);
  app.innerHTML = `<div class="card"><h2>${esc(e.title)}</h2><h1>${s.got} / ${s.total}</h1>
    ${s.pending ? `<p class="muted">${s.pending}টি উত্তর এখনো দেখা বাকি</p>` : ""}${chapterTable(s.chapters)}</div>` +
    qs.map((q, i) => `<div class="card"><span class="tag">${TYPES[q.type]} · ${s.per[q.id] ?? "?"}/${q.marks}</span>
      <p class="pre"><b>${i + 1}.</b> ${esc(q.text)}</p>${img(q.image)}
      ${q.type === "mcq" ? q.options.map((o, k) => `<div class="opt ${k === K[q.id]?.answer ? "right" : k === A[q.id]?.choice ? "wrong" : ""}">${esc(o)}${k === A[q.id]?.choice ? " ← তোমার উত্তর" : ""}</div>`).join("")
        : `<p class="pre"><b>তোমার উত্তর:</b> ${esc(A[q.id]?.text || "—")}</p>${photos.filter(p => p.qid === q.id).map(p => img(p.data)).join("")}`}
      ${K[q.id]?.explanation ? `<p class="pre muted"><b>ব্যাখ্যা:</b> ${esc(K[q.id].explanation)}</p>` : ""}
      ${G[q.id]?.comment ? `<p class="pre">💬 ${esc(G[q.id].comment)}</p>` : ""}</div>`).join("");
  math(app);
}

async function progressPage() {
  const [exams, mine] = await Promise.all([db.list("exams", "published", true), db.list("attempts", "uid", me.uid)]);
  const chapters = {}, rows = [];
  for (const a of mine) {
    const e = exams.find(x => x.id === a.examId);
    if (!e || !released(e)) continue;
    const { s } = await loadResult(e, a);
    rows.push(`<tr><td>${esc(e.title)}</td><td>${s.got}/${s.total}${s.pending ? " *" : ""}</td></tr>`);
    for (const [c, v] of Object.entries(s.chapters)) {
      const k = `${e.subjectName} · ${c}`;
      chapters[k] ??= { got: 0, total: 0 };
      chapters[k].got += v.got; chapters[k].total += v.total;
    }
  }
  app.innerHTML = `<div class="card"><h2>অগ্রগতি রিপোর্ট — ${esc(mine[0]?.name)}</h2>
    <table><tr><th>পরীক্ষা</th><th>নম্বর</th></tr>${rows.join("")}</table><h3>অধ্যায়ভিত্তিক</h3>${chapterTable(chapters)}
    <p class="muted">* কিছু উত্তর দেখা বাকি</p><button onclick="print()">PDF ডাউনলোড</button></div>`;
}

async function route() {
  clearInterval(ticker);
  const [page, id] = location.hash.slice(1).split("/");
  try {
    if (page === "exam") await examPage(id);
    else if (page === "result") await resultPage(id);
    else if (page === "progress") await progressPage();
    else await home();
  } catch (err) { console.error(err); app.innerHTML = `<div class="card">লোড করা যায়নি। নেট চেক করে রিফ্রেশ দাও।</div>`; }
}

(async () => {
  try {
    [me] = await Promise.all([db.anon(), syncClock()]);
    addEventListener("hashchange", route);
    route();
  } catch (err) { console.error(err); app.innerHTML = `<div class="card">সংযোগ হয়নি। config.js আর Anonymous login চালু আছে কিনা দেখো।</div>`; }
})();
