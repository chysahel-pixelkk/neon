import { connect } from "./fb.js";
import { SITE_NAME, ADMIN_EMAIL } from "./config.js";
import { $, $$, esc, img, millis, fmt, uid, shuffle, TYPES, toast, math, compress, score, chapterTable } from "./common.js";
import { parseQuestions, normalize } from "./parser.js";

const db = connect("admin");
const app = $("#app");
$("#site").textContent = SITE_NAME + " · Admin";
let subjects = [], bank = [];
const opts = (list, sel) => list.map(s => `<option value="${esc(s.id)}" ${s.id === sel ? "selected" : ""}>${esc(s.name)}</option>`).join("");
const subjectName = id => subjects.find(s => s.id === id)?.name || "";
const chaptersOf = sid => [...new Set(bank.filter(q => q.subjectId === sid).map(q => q.chapter || "অন্যান্য"))].sort();
const map = l => Object.fromEntries(l.map(x => [x.id, x]));

db.watch(async user => {
  if (!user || user.email !== ADMIN_EMAIL) {
    if (user) { await db.logout(); toast("এই Gmail এর admin অনুমতি নেই"); }
    app.innerHTML = `<div class="card"><h2>Admin login</h2><button id="g">Google দিয়ে login</button></div>`;
    $("#g").onclick = () => db.google().catch(e => toast("Login হয়নি: " + e.code));
    return;
  }
  try {
    subjects = await db.list("subjects");
    if (!subjects.length) {
      for (const [id, name] of [["physics", "Physics"], ["chemistry", "Chemistry"], ["biology", "Biology"]]) await db.set("subjects/" + id, { name });
      subjects = await db.list("subjects");
    }
    bank = await db.list("bank");
    shell("exams");
  } catch (e) { console.error(e); app.innerHTML = `<div class="card">ডাটা লোড হয়নি। firestore.rules publish হয়েছে কিনা দেখো।</div>`; }
});

const TABS = { exams: ["পরীক্ষা", exams], bank: ["প্রশ্ন ব্যাংক", bankTab], import: ["Import", importTab], check: ["খাতা দেখা", checkTab], report: ["রিপোর্ট", reportTab], subjects: ["বিষয়", subjectTab] };
function shell(tab) {
  app.innerHTML = `<nav>${Object.entries(TABS).map(([k, [n]]) => `<button class="${k === tab ? "" : "alt"}" data-tab="${k}">${n}</button>`).join("")}<button class="alt" id="out">Logout</button></nav><div id="view"></div>`;
  $$("[data-tab]").forEach(b => b.onclick = () => shell(b.dataset.tab));
  $("#out").onclick = () => db.logout();
  TABS[tab][1]($("#view"));
}

async function subjectTab(v) {
  v.innerHTML = `<div class="card">${subjects.map(s => `<p>${esc(s.name)}</p>`).join("")}<input id="n" placeholder="নতুন বিষয়"><button id="add">যোগ করো</button></div>`;
  $("#add").onclick = async () => {
    const name = $("#n").value.trim(); if (!name) return;
    await db.add("subjects", { name }); subjects = await db.list("subjects"); shell("subjects");
  };
}

// ---------- প্রশ্ন ব্যাংক ----------
function bankTab(v) {
  v.innerHTML = `<div class="row"><label>বিষয়<select id="s">${opts(subjects)}</select></label><label>অধ্যায়<select id="c"></select></label></div>
    <button id="new">+ নতুন প্রশ্ন</button> <button class="alt" id="exp">JSON backup</button><div id="list"></div>`;
  const chapters = () => $("#c").innerHTML = `<option value="">সব অধ্যায়</option>` + chaptersOf($("#s").value).map(c => `<option>${esc(c)}</option>`).join("");
  const draw = () => {
    const list = bank.filter(q => q.subjectId === $("#s").value && (!$("#c").value || (q.chapter || "অন্যান্য") === $("#c").value));
    $("#list").innerHTML = list.map(q => `<div class="card"><span class="tag">${TYPES[q.type]} · ${q.marks} · ${esc(q.chapter)} ${esc(q.topic)}</span>
      <p class="pre">${esc(q.text)}</p>${img(q.image)}${q.options.map((o, i) => `<div class="opt ${i === q.answer ? "right" : ""}">${esc(o)}</div>`).join("")}
      <button class="alt" data-edit="${q.id}">Edit</button> <button class="bad" data-del="${q.id}">মুছো</button></div>`).join("") || `<p class="muted">কোনো প্রশ্ন নেই</p>`;
    math($("#list"));
    $$("[data-edit]").forEach(b => b.onclick = () => editQuestion(v, bank.find(q => q.id === b.dataset.edit)));
    $$("[data-del]").forEach(b => b.onclick = async () => {
      if (!confirm("মুছে ফেলবে?")) return;
      await db.del("bank/" + b.dataset.del); bank = bank.filter(q => q.id !== b.dataset.del); draw();
    });
  };
  chapters(); draw();
  $("#s").onchange = () => { chapters(); draw(); };
  $("#c").onchange = draw;
  $("#new").onclick = () => editQuestion(v, { subjectId: $("#s").value, chapter: $("#c").value, type: "mcq", marks: 1, options: [] });
  $("#exp").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(bank, null, 2)], { type: "application/json" }));
    a.download = "question-bank.json"; a.click();
  };
}

function editQuestion(v, q) {
  let image = q.image || "";
  v.innerHTML = `<div class="card"><label>বিষয়<select id="s">${opts(subjects, q.subjectId)}</select></label>
    <div class="row"><label>অধ্যায়<input id="c" value="${esc(q.chapter)}"></label><label>Topic<input id="t" value="${esc(q.topic)}"></label></div>
    <div class="row"><label>ধরন<select id="ty">${Object.entries(TYPES).map(([k, n]) => `<option value="${k}" ${k === q.type ? "selected" : ""}>${n}</option>`).join("")}</select></label>
    <label>নম্বর<input id="m" type="number" min="0.5" step="0.5" value="${q.marks}"></label></div>
    <label>প্রশ্ন<textarea id="x">${esc(q.text)}</textarea></label>
    <label>ছবি (ঐচ্ছিক)<input id="f" type="file" accept="image/*"></label><div id="pv">${img(image)}</div><button class="alt" id="rm">ছবি সরাও</button>
    <label>MCQ option (প্রতি লাইনে একটা)<textarea id="o">${esc((q.options || []).join("\n"))}</textarea></label>
    <label>সঠিক option নম্বর (1, 2, 3…)<input id="a" type="number" min="1" value="${q.answer >= 0 && q.answer !== null && q.answer !== undefined ? q.answer + 1 : ""}"></label>
    <label>ব্যাখ্যা / আদর্শ উত্তর<textarea id="e">${esc(q.explanation)}</textarea></label>
    <button id="save">Save</button> <button class="alt" id="back">ফিরে যাও</button></div>`;
  $("#f").onchange = async () => { image = await compress($("#f").files[0], 1200, 250000); $("#pv").innerHTML = img(image); };
  $("#rm").onclick = () => { image = ""; $("#pv").innerHTML = ""; $("#f").value = ""; };
  $("#back").onclick = () => shell("bank");
  $("#save").onclick = async () => {
    const d = normalize({ type: $("#ty").value, text: $("#x").value, options: $("#o").value.split("\n"), answer: Number($("#a").value) - 1,
      explanation: $("#e").value, marks: $("#m").value, chapter: $("#c").value, topic: $("#t").value, image });
    d.subjectId = $("#s").value;
    if (!d.text && !d.image) return toast("প্রশ্ন লেখো");
    if (d.type === "mcq" && (d.options.length < 2 || !(d.answer >= 0))) return toast("Option আর সঠিক উত্তর দাও");
    try {
      if (q.id) await db.set("bank/" + q.id, d); else await db.add("bank", d);
      bank = await db.list("bank"); shell("bank");
    } catch (e) { console.error(e); toast("Save হয়নি"); }
  };
}

// ---------- Import ----------
function importTab(v) {
  v.innerHTML = `<div class="card"><div class="row"><label>বিষয়<select id="s">${opts(subjects)}</select></label><label>অধ্যায়<input id="c"></label><label>Topic<input id="t"></label></div>
  <label>File (PDF / JSON / TXT)<input id="f" type="file" accept=".pdf,.json,.txt"></label>
  <label>অথবা এখানে paste করো<textarea id="x" style="min-height:220px" placeholder="1. বলের একক কোনটি?&#10;A) Joule&#10;B) Newton&#10;C) Watt&#10;D) Pascal&#10;Answer: B&#10;&#10;2. নিউটনের দ্বিতীয় সূত্র ব্যাখ্যা করো।&#10;Type: broad&#10;Marks: 5"></textarea></label>
  <button id="pv">Preview</button> <button id="save" disabled>ব্যাংকে Save</button><div id="out"></div></div>`;
  let parsed = [];
  $("#x").oninput = () => $("#save").disabled = true;
  $("#f").onchange = async () => {
    const f = $("#f").files[0]; if (!f) return;
    try {
      $("#x").value = f.name.toLowerCase().endsWith(".pdf") ? await pdfText(f) : await f.text();
      $("#save").disabled = true;
      toast("লেখা এসেছে। ঠিক আছে কিনা দেখে Preview দাও");
    } catch (e) { console.error(e); toast("File পড়া গেল না"); }
  };
  $("#pv").onclick = () => {
    try { parsed = parseQuestions($("#x").value); } catch { return toast("JSON ঠিক নেই"); }
    const bad = parsed.filter(q => q.type === "mcq" && q.answer < 0).length;
    $("#out").innerHTML = `<p><b>${parsed.length}টি প্রশ্ন</b>${bad ? ` · <span style="color:var(--bad)">${bad}টি MCQ তে উত্তর নেই, ঠিক করো</span>` : ""}</p>` +
      parsed.map((q, i) => `<div class="card"><span class="tag">${TYPES[q.type]} · ${q.marks}</span><p class="pre">${i + 1}. ${esc(q.text)}</p>${q.options.map((o, k) => `<div class="opt ${k === q.answer ? "right" : ""}">${esc(o)}</div>`).join("")}</div>`).join("");
    math($("#out"));
    $("#save").disabled = !parsed.length || bad > 0;
  };
  $("#save").onclick = async () => {
    $("#save").disabled = true;
    try {
      for (const q of parsed) await db.add("bank", { ...q, subjectId: $("#s").value, chapter: q.chapter || $("#c").value.trim(), topic: q.topic || $("#t").value.trim() });
      bank = await db.list("bank"); toast("Save হয়েছে"); shell("bank");
    } catch (e) { console.error(e); toast("Save পুরো হয়নি, ব্যাংক চেক করো"); }
  };
}
async function pdfText(file) {
  const base = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/";
  const pdf = await import(base + "pdf.min.mjs");
  pdf.GlobalWorkerOptions.workerSrc = base + "pdf.worker.min.mjs";
  const d = await pdf.getDocument({ data: await file.arrayBuffer() }).promise;
  let out = "";
  for (let p = 1; p <= d.numPages; p++) {
    const c = await (await d.getPage(p)).getTextContent();
    out += c.items.map(i => i.str + (i.hasEOL ? "\n" : "")).join("") + "\n";
  }
  return out;
}

// ---------- পরীক্ষা ----------
async function exams(v) {
  const list = (await db.list("exams")).sort((a, b) => millis(b.start) - millis(a.start));
  v.innerHTML = `<button id="new">+ নতুন পরীক্ষা</button>` + list.map(e => `<div class="card"><span class="tag">${esc(e.subjectName)}</span> ${e.published ? "🟢 Published" : "📝 Draft"}
    <h3>${esc(e.title)}</h3><p class="muted">${fmt(e.start)} → ${fmt(e.end)}<br>${e.duration} মিনিট · ${e.totalMarks} নম্বর · ${e.count} প্রশ্ন</p>
    <button class="alt" data-edit="${e.id}">সময়/তথ্য Edit</button> <button class="bad" data-del="${e.id}">মুছো</button></div>`).join("");
  $("#new").onclick = () => examForm(v);
  $$("[data-edit]").forEach(b => b.onclick = () => examForm(v, list.find(e => e.id === b.dataset.edit)));
  $$("[data-del]").forEach(b => b.onclick = async () => {
    if (!confirm("পরীক্ষা মুছলে ছাত্ররা এর ফলাফলও আর দেখবে না। মুছবে?")) return;
    for (const sub of ["questions", "keys"]) for (const d of await db.list(`exams/${b.dataset.del}/${sub}`)) await db.del(`exams/${b.dataset.del}/${sub}/${d.id}`);
    await db.del("exams/" + b.dataset.del); shell("exams");
  });
}

const local = ms => new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
function examForm(v, e) {
  const start = e ? millis(e.start) : Date.now() + 3600000, end = e ? millis(e.end) : start + 3600000;
  v.innerHTML = `<div class="card"><label>Title<input id="ti" value="${esc(e?.title)}"></label>
    <label>বিষয়<select id="s" ${e ? "disabled" : ""}>${opts(subjects, e?.subjectId)}</select></label>
    <div class="row"><label>অধ্যায়<input id="c" value="${esc(e?.chapter)}"></label><label>Topic<input id="t" value="${esc(e?.topic)}"></label></div>
    <div class="row"><label>শুরু<input id="st" type="datetime-local" value="${local(start)}"></label><label>শেষ<input id="en" type="datetime-local" value="${local(end)}"></label></div>
    <div class="row"><label>Duration (মিনিট)<input id="d" type="number" min="1" value="${e?.duration || 30}"></label><label>ছবি আপলোডের বাড়তি মিনিট<input id="g" type="number" min="0" value="${e?.grace ?? 5}"></label></div>
    <label><input type="checkbox" id="r" ${!e || e.random ? "checked" : ""}>প্রশ্ন random order এ</label><br>
    <label><input type="checkbox" id="p" ${!e || e.published ? "checked" : ""}>Publish</label>
    ${e ? `<p class="muted">প্রশ্ন বদলাতে চাইলে নতুন পরীক্ষা বানাও।</p>` : `<h3>প্রশ্ন বাছাই</h3>
    <div class="row"><label>অধ্যায়<select id="fc"></select></label><label>কয়টা random<input id="n" type="number" min="1" value="10"></label></div>
    <button class="alt" id="auto">⚡ এক click এ বাছো</button><div id="pick"></div><p id="sum"></p>`}
    <button id="save">Save</button> <button class="alt" id="back">ফিরে যাও</button></div>`;
  $("#back").onclick = () => shell("exams");
  const picked = () => $$("#pick input:checked").map(x => bank.find(q => q.id === x.value));
  if (!e) {
    const sum = () => $("#sum").textContent = `বাছাই: ${picked().length}টি · মোট ${picked().reduce((s, q) => s + q.marks, 0)} নম্বর`;
    const draw = () => {
      const list = bank.filter(q => q.subjectId === $("#s").value && (!$("#fc").value || (q.chapter || "অন্যান্য") === $("#fc").value));
      $("#pick").innerHTML = list.map(q => `<label class="opt"><input type="checkbox" value="${q.id}">[${TYPES[q.type]} ${q.marks}] ${esc(q.text.slice(0, 120))}</label>`).join("") || `<p class="muted">ব্যাংকে প্রশ্ন নেই</p>`;
      $$("#pick input").forEach(x => x.onchange = sum); sum();
    };
    const chapters = () => { $("#fc").innerHTML = `<option value="">সব</option>` + chaptersOf($("#s").value).map(c => `<option>${esc(c)}</option>`).join(""); draw(); };
    $("#s").onchange = chapters; $("#fc").onchange = draw; chapters();
    $("#auto").onclick = () => {
      const all = $$("#pick input"); all.forEach(x => x.checked = false);
      shuffle(all).slice(0, Number($("#n").value)).forEach(x => x.checked = true); sum();
    };
  }
  $("#save").onclick = async ev => {
    const st = new Date($("#st").value).getTime(), en = new Date($("#en").value).getTime();
    const qs = e ? null : picked();
    const title = $("#ti").value.trim(), duration = Math.round(Number($("#d").value));
    if (!title) return toast("Title দাও");
    if (!(en > st)) return toast("শেষ সময় শুরুর পরে হতে হবে");
    if (!(duration > 0)) return toast("Duration দাও");
    if (qs && !qs.length) return toast("প্রশ্ন বাছো");
    ev.target.disabled = true;
    const id = e?.id || uid(), sid = $("#s").value;
    const meta = { title, subjectId: sid, subjectName: subjectName(sid), chapter: $("#c").value.trim(), topic: $("#t").value.trim(),
      start: db.time(st), end: db.time(en), duration, grace: Math.max(0, Math.round(Number($("#g").value) || 0)), random: $("#r").checked, published: false,
      count: qs ? qs.length : e.count, totalMarks: qs ? qs.reduce((s, q) => s + q.marks, 0) : e.totalMarks };
    try {
      await db.set("exams/" + id, meta);
      for (const [i, q] of (qs || []).entries()) {
        await db.set(`exams/${id}/questions/${q.id}`, { order: i, type: q.type, text: q.text, options: q.options, marks: q.marks, image: q.image || "", chapter: q.chapter || "" });
        await db.set(`exams/${id}/keys/${q.id}`, { answer: q.answer ?? null, explanation: q.explanation || "" });
      }
      if ($("#p").checked) await db.update("exams/" + id, { published: true });
      toast("Save হয়েছে"); shell("exams");
    } catch (err) { console.error(err); toast("Save হয়নি"); ev.target.disabled = false; }
  };
}

// ---------- খাতা দেখা ----------
async function load(e, a) {
  const [qs, ans, keys, grades] = await Promise.all([db.list(`exams/${e.id}/questions`), db.list(`attempts/${a.id}/answers`), db.list(`exams/${e.id}/keys`), db.list(`attempts/${a.id}/grades`)]);
  qs.forEach(q => q.chapter ||= e.chapter);
  qs.sort((x, y) => a.order.indexOf(x.id) - a.order.indexOf(y.id));
  const A = map(ans), K = map(keys), G = map(grades);
  return { qs, A, K, G, s: score(qs, A, K, G) };
}

async function checkTab(v) {
  const list = (await db.list("exams")).sort((a, b) => millis(b.start) - millis(a.start));
  v.innerHTML = `<label>পরীক্ষা<select id="e"><option value="">বাছো</option>${list.map(e => `<option value="${e.id}">${esc(e.title)}</option>`).join("")}</select></label><div id="who"></div>`;
  $("#e").onchange = async () => {
    const e = list.find(x => x.id === $("#e").value); if (!e) return;
    const at = await db.list("attempts", "examId", e.id);
    $("#who").innerHTML = at.map(a => `<div class="card row"><b>${esc(a.name)}</b><span class="muted">${fmt(a.startedAt)} · ${a.submitted ? "জমা দিয়েছে" : "জমা button চাপেনি"}</span><button data-a="${a.id}">খাতা খোলো</button></div>`).join("") || `<p class="muted">এখনো কেউ দেয়নি</p>`;
    $$("[data-a]").forEach(b => b.onclick = () => sheet(v, e, at.find(a => a.id === b.dataset.a)));
  };
}

async function sheet(v, e, a) {
  const [{ qs, A, K, G, s }, photos] = await Promise.all([load(e, a), db.list(`attempts/${a.id}/photos`)]);
  const running = Date.now() < millis(e.end) + (e.grace || 0) * 60000;
  v.innerHTML = `<div class="card"><h2>${esc(a.name)} — ${s.got}/${s.total}</h2>${running ? `<p style="color:var(--bad)">পরীক্ষার সময় এখনো শেষ হয়নি</p>` : ""}</div>` +
    qs.map((q, i) => `<div class="card" data-q="${q.id}"><span class="tag">${TYPES[q.type]} · ${q.marks}</span><p class="pre">${i + 1}. ${esc(q.text)}</p>${img(q.image)}
    ${q.type === "mcq" ? `<p>উত্তর: ${esc(q.options[A[q.id]?.choice] ?? "—")}<br>সঠিক: ${esc(q.options[K[q.id]?.answer])}</p>`
      : `<p class="pre"><b>লিখেছে:</b> ${esc(A[q.id]?.text || "—")}</p>${photos.filter(p => p.qid === q.id).map(p => img(p.data)).join("")}<p class="muted pre">${esc(K[q.id]?.explanation)}</p>`}
    <div class="row"><label>নম্বর<input type="number" min="0" max="${q.marks}" step="0.5" value="${G[q.id]?.marks ?? (q.type === "mcq" ? s.per[q.id] : "")}"></label><label>Comment<input class="cm" value="${esc(G[q.id]?.comment)}"></label></div></div>`).join("") +
    `<button id="save">নম্বর Save</button> <button class="alt" id="back">ফিরে যাও</button>`;
  math(v);
  $("#back").onclick = () => shell("check");
  $("#save").onclick = async () => {
    try {
      for (const q of qs) {
        const card = $(`[data-q="${q.id}"]`), val = $("input[type=number]", card).value, comment = $(".cm", card).value.trim();
        if (val === "") continue;
        await db.set(`attempts/${a.id}/grades/${q.id}`, { marks: Math.min(q.marks, Math.max(0, Number(val))), comment });
      }
      toast("Save হয়েছে"); sheet(v, e, a);
    } catch (err) { console.error(err); toast("Save হয়নি"); }
  };
}

// ---------- রিপোর্ট ----------
async function reportTab(v) {
  const [list, at] = await Promise.all([db.list("exams"), db.list("attempts")]);
  const names = [...new Set(at.map(a => a.name.trim()))].sort();
  v.innerHTML = `<label class="noprint">ছাত্র<select id="n"><option value="">বাছো</option>${names.map(n => `<option>${esc(n)}</option>`).join("")}</select></label><div id="rep"></div>`;
  $("#n").onchange = async () => {
    const name = $("#n").value, chapters = {}, rows = [];
    if (!name) return;
    for (const a of at.filter(x => x.name.trim() === name)) {
      const e = list.find(x => x.id === a.examId); if (!e) continue;
      const { s } = await load(e, a);
      rows.push(`<tr><td>${esc(e.title)}</td><td>${s.got}/${s.total}${s.pending ? " *" : ""}</td></tr>`);
      for (const [c, val] of Object.entries(s.chapters)) {
        const k = `${e.subjectName} · ${c}`; chapters[k] ??= { got: 0, total: 0 };
        chapters[k].got += val.got; chapters[k].total += val.total;
      }
    }
    $("#rep").innerHTML = `<div class="card"><h2>অগ্রগতি রিপোর্ট — ${esc(name)}</h2><table><tr><th>পরীক্ষা</th><th>নম্বর</th></tr>${rows.join("")}</table>
      <h3>অধ্যায়ভিত্তিক</h3>${chapterTable(chapters)}<p class="muted">* কিছু উত্তর দেখা বাকি</p><button onclick="print()">PDF ডাউনলোড</button></div>`;
  };
}
