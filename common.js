export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const img = src => /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(src || "") ? `<img class="pic" src="${src}" alt="ছবি">` : "";
export const millis = t => t?.toMillis ? t.toMillis() : Number(t || 0);
export const fmt = t => new Date(millis(t)).toLocaleString("bn-BD", { dateStyle: "medium", timeStyle: "short" });
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const TYPES = { mcq: "MCQ", short: "সংক্ষিপ্ত", broad: "রচনামূলক" };

export function toast(msg) {
  const t = document.createElement("div");
  t.className = "toast"; t.textContent = msg; document.body.append(t);
  setTimeout(() => t.remove(), 3500);
}
export function math(el) {
  window.renderMathInElement?.(el, { delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }], throwOnError: false });
}

// ছবি ছোট করে data URL বানায় (Firestore এর 1MB সীমার ভেতরে রাখতে)
export async function compress(file, max = 1600, limit = 700000) {
  const url = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = url; await im.decode();
    let size = max, q = 0.82, out;
    do {
      const k = Math.min(1, size / Math.max(im.width, im.height));
      const c = document.createElement("canvas");
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      const g = c.getContext("2d");
      g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
      out = c.toDataURL("image/jpeg", q);
      size *= 0.85; q = Math.max(0.5, q - 0.06);
    } while (out.length > limit);
    return out;
  } finally { URL.revokeObjectURL(url); }
}

// marks: MCQ নিজে থেকে, বাকিগুলো admin এর দেওয়া grade থেকে
export function score(questions, answers, keys, grades) {
  let got = 0, total = 0, pending = 0; const chapters = {}; const per = {};
  for (const q of questions) {
    const marks = Number(q.marks) || 0, a = answers[q.id], g = grades[q.id];
    let m = null;
    if (g && g.marks !== undefined) m = Number(g.marks);
    else if (q.type === "mcq") m = a && keys[q.id] && a.choice === keys[q.id].answer ? marks : 0;
    else if (!a || (!String(a.text || "").trim() && !a.photoCount)) m = 0;
    else pending++;
    per[q.id] = m;
    total += marks;
    if (m !== null) {
      got += m;
      const c = (q.chapter || "অন্যান্য");
      chapters[c] ??= { got: 0, total: 0 };
      chapters[c].got += m; chapters[c].total += marks;
    }
  }
  return { got, total, pending, chapters, per };
}

export function chapterTable(chapters) {
  const rows = Object.entries(chapters).map(([c, v]) => {
    const p = v.total ? Math.round(v.got / v.total * 100) : 0;
    return `<tr><td>${esc(c)}</td><td>${v.got}/${v.total}</td><td><div class="bar"><i style="width:${p}%" class="${p < 50 ? "low" : ""}"></i></div></td><td>${p}%</td></tr>`;
  }).join("");
  return `<table><tr><th>অধ্যায়</th><th>নম্বর</th><th></th><th>%</th></tr>${rows}</table>`;
}
