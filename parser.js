// copy-paste / PDF / txt / JSON থেকে প্রশ্ন বের করে
const BN = "০১২৩৪৫৬৭৮৯";
const num = s => Number(String(s).replace(/[০-৯]/g, d => BN.indexOf(d)));
const LETTERS = { a: 0, b: 1, c: 2, d: 3, e: 4, "ক": 0, "খ": 1, "গ": 2, "ঘ": 3, "ঙ": 4 };

export function parseQuestions(input) {
  const src = String(input || "").replace(/\r/g, "").trim();
  if (!src) return [];
  if (src.startsWith("[") || src.startsWith("{")) {
    const j = JSON.parse(src);
    return (Array.isArray(j) ? j : j.questions || []).map(normalize);
  }
  const out = []; let q = null, field = "text";
  for (const raw of src.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    let m;
    if ((m = line.match(/^(?:Q\.?\s*|প্রশ্ন\s*)?([0-9০-৯]+)\s*[.)।:\-]\s+(.*)$/i))) {
      q = { text: m[2], options: [], marks: null }; out.push(q); field = "text";
    } else if (!q) {
      continue;
    } else if ((m = line.match(/^(?:answer|ans|উত্তর)\s*[:：\-]\s*(.*)$/i))) {
      q.answerRaw = m[1].trim(); field = "answerRaw";
    } else if ((m = line.match(/^(?:marks?|নম্বর|মান)\s*[:：\-]\s*([0-9০-৯.]+)/i))) {
      q.marks = num(m[1]);
    } else if ((m = line.match(/^(?:type|ধরন)\s*[:：\-]\s*(\S+)/i))) {
      q.type = m[1].toLowerCase();
    } else if ((m = line.match(/^(?:explanation|ব্যাখ্যা)\s*[:：\-]\s*(.*)$/i))) {
      q.explanation = m[1]; field = "explanation";
    } else if ((m = line.match(/^[(\[]?([a-eক-ঙ])\s*[)\].]\s*(.+)$/i))) {
      q.options.push(m[2]); field = "option";
    } else if (field === "option") {
      q.options[q.options.length - 1] += " " + line;
    } else {
      q[field] = (q[field] || "") + "\n" + line;
    }
  }
  return out.map(normalize);
}

export function normalize(q) {
  const options = (q.options || []).map(String).map(s => s.trim()).filter(Boolean);
  let type = String(q.type || "").toLowerCase();
  if (!["mcq", "short", "broad"].includes(type)) type = options.length > 1 ? "mcq" : (Number(q.marks) >= 5 ? "broad" : "short");
  let answer = q.answer, explanation = String(q.explanation || "").trim();
  const raw = String(q.answerRaw ?? (typeof answer === "string" ? answer : "")).trim();
  if (type === "mcq") {
    if (typeof answer !== "number") {
      const m = raw.match(/^[(\[]?([a-eক-ঙ])(?:[)\].।]|\s|$)/i);
      const byText = options.findIndex(o => o === raw);
      answer = byText >= 0 ? byText : m ? LETTERS[m[1].toLowerCase()] : -1;
    }
    if (answer >= options.length) answer = -1;
  } else {
    if (!explanation) explanation = raw;
    answer = null;
  }
  return {
    type, text: String(q.text || q.question || "").trim(), options: type === "mcq" ? options : [],
    answer, explanation, marks: Number(q.marks) > 0 ? Number(q.marks) : (type === "broad" ? 5 : type === "short" ? 2 : 1),
    chapter: String(q.chapter || "").trim(), topic: String(q.topic || "").trim(), image: q.image || ""
  };
}
