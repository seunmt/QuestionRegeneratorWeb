/* Question Regenerator Pro — Web client v3.23 */
const LEVELS = [
  "Pre-Nursery","Nursery","Basic 1","Basic 2","Basic 3","Basic 4","Basic 5","Basic 6",
  "JSS1","JSS2","JSS3","SS1","SS2","SS3","WAEC","NECO","UTME","JUPEB",
  "SAT I","SAT II","TOEFL","IELTS","GMAT","GRE","College","University"
];
const SUBJECTS = [
  "Mathematics","English Language","Physics","Chemistry","Biology","Economics",
  "Government","Geography","Further Mathematics","Agricultural Science",
  "Computer Studies","Literature","Civic Education","Commerce","Accounting"
];
const PROVIDERS = {
  "DeepSeek": { models: ["deepseek-chat","deepseek-reasoner","deepseek-flash"], default: "deepseek-chat", base: "https://api.deepseek.com/v1" },
  "Grok (xAI)": { models: ["grok-4","grok-4.7","grok-4.6","grok-4-mini","grok-3","grok-3-mini"], default: "grok-4", base: "https://api.x.ai/v1" },
  "OpenAI": { models: ["gpt-4o-mini","gpt-4o","gpt-4.1-mini"], default: "gpt-4o-mini", base: "https://api.openai.com/v1" },
  "Groq": { models: ["llama-3.3-70b-versatile","llama-3.1-8b-instant"], default: "llama-3.3-70b-versatile", base: "https://api.groq.com/openai/v1" },
  "OpenRouter": { models: ["openai/gpt-4o-mini","anthropic/claude-3.5-sonnet"], default: "openai/gpt-4o-mini", base: "https://openrouter.ai/api/v1" },
  "Ollama": { models: ["llama3.2","mistral"], default: "llama3.2", base: "http://localhost:11434/v1" },
  "Custom": { models: ["custom-model"], default: "custom-model", base: "" }
};

const PERSONA =
  "You are an erudite professor with decades of teaching experience. " +
  "Highest academic quality. No markdown # * ** symbols. Clear numbered questions and answers.";

let settings = JSON.parse(localStorage.getItem("qr_settings") || "{}");
let store = {
  level: { obj: "", th: "", ans: "" },
  lecture: "",
  asg: "",
  practice: { obj: "", th: "", ans: "", coach: "" },
  cbt: { list: [], key: {}, answers: {}, index: 0, locked: false, score: null },
  progress: JSON.parse(localStorage.getItem("qr_stu_progress") || '{"history":[],"spaced":[],"weak":[]}')
};
let timer = { remain: 0, job: null, running: false };

function $(id) { return document.getElementById(id); }
function fillSelect(id, items, val) {
  const el = $(id);
  if (!el) return;
  el.innerHTML = items.map(i => `<option value="${i}">${i}</option>`).join("");
  if (val) el.value = val;
}

function go(page) {
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.toggle("active", b.dataset.page === page));
  document.querySelectorAll(".page").forEach(p => p.classList.toggle("active", p.id === "page-" + page));
}

function apiCfg() {
  const provider = $("set-provider")?.value || settings.provider || "DeepSeek";
  const p = PROVIDERS[provider] || PROVIDERS.DeepSeek;
  return {
    api_key: $("set-key")?.value || settings.key || "",
    model: $("set-model")?.value || settings.model || p.default,
    base_url: ($("set-base")?.value || settings.base || p.base || "").trim() || p.base
  };
}

async function chat(system, user, max_tokens = 8000) {
  const cfg = apiCfg();
  if (!cfg.api_key) throw new Error("Set API key in Settings first.");
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...cfg, system, user, max_tokens, temperature: 0.35 })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || res.statusText);
  if (!data.content) throw new Error("Model returned blank content.");
  return data.content;
}

function setStatus(id, msg, ok) {
  const el = $(id);
  if (!el) return;
  el.textContent = msg || "";
  el.className = "status " + (ok === true ? "ok" : ok === false ? "err" : "");
}

function bindTabs(rootSel) {
  document.querySelectorAll(rootSel + " .tabs button").forEach(btn => {
    btn.onclick = () => {
      const card = btn.closest(".card");
      card.querySelectorAll(".tabs button").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      card.querySelectorAll(".out").forEach(o => o.style.display = "none");
      const t = $(btn.dataset.tab);
      if (t) t.style.display = "block";
    };
  });
}

function parseMcqs(text) {
  const items = [];
  const chunks = (text || "").split(/(?=^\s*\d+\s*[\.\)\-]\s+)/m);
  for (const ch of chunks) {
    const m = ch.trim().match(/^(\d+)\s*[\.\)\-]\s*([\s\S]*)$/);
    if (!m) continue;
    const num = m[1];
    let body = m[2];
    const opts = {};
    const re = /^\s*([A-Da-d])[\.\)\-:\s]\s*(.+)$/gm;
    let om, last = body.length;
    const positions = [];
    while ((om = re.exec(body))) positions.push({ letter: om[1].toUpperCase(), start: om.index, textStart: om.index + om[0].length - om[2].length, full: om });
    if (positions.length) {
      const stem = body.slice(0, positions[0].start).trim();
      for (let i = 0; i < positions.length; i++) {
        const end = i + 1 < positions.length ? positions[i + 1].start : body.length;
        const letter = positions[i].letter;
        if ("ABCD".includes(letter))
          opts[letter] = body.slice(positions[i].full.index + positions[i].full[0].indexOf(positions[i].full[2]), end).replace(/^\s*[A-Da-d][\.\)\-:\s]\s*/, "").trim().replace(/\s+/g, " ");
      }
      items.push({ num, stem: stem.replace(/\s+/g, " ").slice(0, 800), options: opts });
    } else {
      items.push({ num, stem: body.replace(/\s+/g, " ").slice(0, 800), options: {} });
    }
  }
  return items;
}

function parseKey(text) {
  const key = {};
  const re = /^\s*(\d+)\s*[\.\)\-:\s]\s*(?:Answer\s*[:=]?\s*)?([A-Da-d])\b(?:\s*[\-\—:]\s*|\s+)(.*)?$/gm;
  let m;
  while ((m = re.exec(text || ""))) {
    key[m[1]] = { letter: m[2].toUpperCase(), reason: (m[3] || "").trim().slice(0, 300) };
  }
  if (!Object.keys(key).length) {
    const re2 = /^\s*(\d+)\s*[\.\)\-:\s]\s*([A-Da-d])\b/gm;
    while ((m = re2.exec(text || ""))) key[m[1]] = { letter: m[2].toUpperCase(), reason: "" };
  }
  return key;
}

function scoreMcq(list, key, answers) {
  let correct = 0, attempted = 0;
  const results = [];
  for (const q of list) {
    const chosen = (answers[q.num] || "").toUpperCase();
    const right = (key[q.num]?.letter || "").toUpperCase();
    if (chosen) attempted++;
    const ok = chosen && right && chosen === right;
    if (ok) correct++;
    results.push({
      num: q.num, chosen, correct_letter: right, is_correct: ok,
      status: !chosen ? "blank" : ok ? "correct" : right ? "wrong" : "ungraded",
      reason: key[q.num]?.reason || "", stem: (q.stem || "").slice(0, 160)
    });
  }
  const total = list.length;
  return { correct, attempted, total, percent: total ? Math.round(1000 * correct / total) / 10 : 0, results };
}

function saveProgress() {
  localStorage.setItem("qr_stu_progress", JSON.stringify(store.progress));
}

function fmtTime(s) {
  s = Math.max(0, s | 0);
  const m = Math.floor(s / 60), sec = s % 60;
  return String(m).padStart(2, "0") + ":" + String(sec).padStart(2, "0");
}

function tick() {
  if (!timer.running) return;
  if (timer.remain <= 0) {
    timer.running = false;
    store.cbt.locked = true;
    $("cbt-timer").textContent = "00:00";
    setStatus("cbt-status", "TIME UP — auto-marking…", false);
    doSubmit(true);
    return;
  }
  timer.remain--;
  $("cbt-timer").textContent = fmtTime(timer.remain);
  timer.job = setTimeout(tick, 1000);
}

function showCbt() {
  const list = store.cbt.list;
  if (!list.length) return;
  const i = Math.max(0, Math.min(store.cbt.index, list.length - 1));
  store.cbt.index = i;
  const q = list[i];
  $("cbt-nav").textContent = `Question ${i + 1} / ${list.length} (Q${q.num})`;
  $("cbt-stem").textContent = `${q.num}. ${q.stem}`;
  const box = $("cbt-options");
  box.innerHTML = "";
  for (const L of "ABCD") {
    const div = document.createElement("div");
    div.className = "cbt-opt" + (store.cbt.answers[q.num] === L ? " selected" : "");
    div.textContent = `${L}. ${q.options[L] || "(option)"}`;
    div.onclick = () => {
      if (store.cbt.locked) return;
      store.cbt.answers[q.num] = L;
      showCbt();
      if ($("cbt-mode").value === "practice") {
        const k = store.cbt.key[q.num];
        if (k) {
          const ok = L === k.letter;
          $("cbt-feedback").textContent = ok
            ? `Correct (${L}). ${k.reason || ""}`
            : `Incorrect. You chose ${L}; correct is ${k.letter}. ${k.reason || ""}`;
          $("cbt-feedback").className = "status " + (ok ? "ok" : "err");
        }
      } else $("cbt-feedback").textContent = "";
    };
    box.appendChild(div);
  }
}

function doSubmit(auto) {
  const score = scoreMcq(store.cbt.list, store.cbt.key, store.cbt.answers);
  store.cbt.score = score;
  store.cbt.locked = true;
  timer.running = false;
  if (timer.job) clearTimeout(timer.job);
  $("cbt-score").textContent = `Score: ${score.correct}/${score.total} (${score.percent}%) · Attempted: ${score.attempted}`;
  const lines = ["REVIEW (wrong / blank first)", ""];
  const ordered = [...score.results].sort((a, b) => {
    const rank = s => (s === "wrong" ? 0 : s === "blank" ? 1 : 2);
    return rank(a.status) - rank(b.status);
  });
  for (const r of ordered) {
    lines.push(`Q${r.num}: ${r.status.toUpperCase()} chose=${r.chosen || "—"} key=${r.correct_letter || "—"} ${r.reason.slice(0, 80)}`);
    if (r.stem) lines.push("   " + r.stem);
  }
  $("cbt-review").textContent = lines.join("\n");
  // spaced + weak
  const today = new Date();
  for (const r of score.results) {
    if (r.status === "wrong" || r.status === "blank") {
      store.progress.weak.push({ num: r.num, stem: r.stem, when: today.toISOString() });
      for (const d of [1, 3, 7, 14]) {
        const due = new Date(today); due.setDate(due.getDate() + d);
        store.progress.spaced.push({ num: r.num, stem: r.stem, due: due.toISOString().slice(0, 10) });
      }
    }
  }
  store.progress.weak = store.progress.weak.slice(-100);
  store.progress.spaced = store.progress.spaced.slice(-500);
  store.progress.history.push({
    when: today.toISOString(), correct: score.correct, total: score.total, percent: score.percent, timed_out: !!auto
  });
  store.progress.history = store.progress.history.slice(-50);
  saveProgress();
  setStatus("cbt-status", auto ? "TIME UP — marked" : "Submitted & marked", true);
}

async function downloadOut(kind, fmt) {
  let title = "QRegen", content = "";
  if (kind === "level") {
    title = "Level Paper";
    content = `=== OBJECTIVES ===\n${store.level.obj}\n\n=== THEORY ===\n${store.level.th}\n\n=== ANSWERS ===\n${store.level.ans}`;
  } else if (kind === "lecture") {
    title = "Lecture Notes"; content = store.lecture;
  } else if (kind === "asg") {
    title = "Assignment"; content = store.asg;
  } else {
    title = "Practice Pack";
    content = `=== OBJECTIVES ===\n${store.practice.obj}\n\n=== THEORY ===\n${store.practice.th}\n\n=== ANSWERS ===\n${store.practice.ans}\n\n=== COACH ===\n${store.practice.coach}`;
  }
  if ((content || "").trim().length < 20) {
    alert("Nothing to download yet.");
    return;
  }
  const res = await fetch("/api/download", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, content, format: fmt || "txt" })
  });
  if (!res.ok) {
    const e = await res.json().catch(() => ({}));
    alert(e.error || "Download failed");
    return;
  }
  const blob = await res.blob();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = title.replace(/\s+/g, "_") + (fmt === "docx" ? ".docx" : ".txt");
  a.click();
}

function splitSections(text) {
  const get = (names) => {
    for (const n of names) {
      const re = new RegExp(`===\\s*${n}\\s*===([\\s\\S]*?)(?====|$)`, "i");
      const m = text.match(re);
      if (m) return m[1].trim();
    }
    return "";
  };
  return {
    obj: get(["OBJECTIVE QUESTIONS", "OBJECTIVES", "PRACTICE OBJECTIVES", "OBJECTIVE"]) || text,
    th: get(["THEORY QUESTIONS", "THEORY", "PRACTICE THEORY"]),
    ans: get(["ANSWERS TO OBJECTIVES", "ANSWER KEY", "ANSWERS", "OBJECTIVE ANSWERS"]),
    coach: get(["STUDY COACH", "COACH"]),
    theoryAns: get(["DETAILED ANSWERS", "THEORY ANSWERS", "DETAILED THEORY ANSWERS"])
  };
}

function init() {
  ["lv-exam", "ln-level", "asg-level", "st-level"].forEach(id => fillSelect(id, LEVELS, "SS2"));
  ["lv-subject", "st-subject"].forEach(id => fillSelect(id, SUBJECTS, "Mathematics"));

  const sp = $("set-provider");
  sp.innerHTML = Object.keys(PROVIDERS).map(k => `<option>${k}</option>`).join("");
  sp.value = settings.provider || "DeepSeek";
  const updateModels = () => {
    const p = PROVIDERS[sp.value] || PROVIDERS.DeepSeek;
    fillSelect("set-model", p.models, settings.model || p.default);
    if (!$("set-base").value) $("set-base").placeholder = p.base;
  };
  sp.onchange = updateModels;
  updateModels();
  $("set-key").value = settings.key || "";
  $("set-base").value = settings.base || "";

  document.querySelectorAll(".nav-btn").forEach(b => b.onclick = () => go(b.dataset.page));
  bindTabs("#page-level");
  bindTabs("#page-studio");

  $("set-save").onclick = () => {
    settings = {
      provider: $("set-provider").value,
      model: $("set-model").value,
      key: $("set-remember").checked ? $("set-key").value : "",
      base: $("set-base").value
    };
    localStorage.setItem("qr_settings", JSON.stringify(settings));
    setStatus("set-status", "Settings saved in this browser.", true);
  };
  $("set-clear").onclick = () => {
    settings.key = "";
    $("set-key").value = "";
    localStorage.setItem("qr_settings", JSON.stringify(settings));
    setStatus("set-status", "Key cleared.", true);
  };
  $("set-test").onclick = async () => {
    setStatus("set-status", "Testing…");
    try {
      const r = await chat("Reply with exactly: OK", "Ping", 50);
      setStatus("set-status", "Connection OK: " + r.slice(0, 80), true);
    } catch (e) {
      setStatus("set-status", String(e.message || e), false);
    }
  };

  // Level generate
  $("lv-run").onclick = async () => {
    setStatus("lv-status", "Generating…");
    $("lv-run").disabled = true;
    try {
      const exam = $("lv-exam").value, subject = $("lv-subject").value;
      const nobj = $("lv-nobj").value, nth = $("lv-nth").value, topics = $("lv-topics").value;
      const system = `${PERSONA}\nProduce ONLY these sections with exact headers:\n=== OBJECTIVE QUESTIONS ===\n=== THEORY QUESTIONS ===\n=== ANSWERS TO OBJECTIVES ===\n=== DETAILED THEORY ANSWERS ===\nOriginal MCQs with A-D options. Theory with mark allocations. Full answers. Level: ${exam}.`;
      const user = `Exam/Level: ${exam}\nSubject: ${subject}\nObjectives: ${nobj}\nTheory: ${nth}\nTopics: ${topics || "(core syllabus)"}\nGenerate complete robust paper.`;
      const raw = await chat(system, user, 12000);
      const sec = splitSections(raw);
      store.level = { obj: sec.obj, th: sec.th, ans: (sec.ans + "\n\n" + (sec.theoryAns || "")).trim() };
      $("lv-obj").textContent = store.level.obj || raw;
      $("lv-th").textContent = store.level.th || "(none)";
      $("lv-ans").textContent = store.level.ans || "(none)";
      setStatus("lv-status", "Done.", true);
    } catch (e) {
      setStatus("lv-status", String(e.message || e), false);
    }
    $("lv-run").disabled = false;
  };

  // Lecture
  $("ln-run").onclick = async () => {
    setStatus("ln-status", "Preparing notes…");
    $("ln-run").disabled = true;
    try {
      const system = `${PERSONA}\nWrite comprehensive lecture notes with definitions, worked examples, tables where useful, common mistakes, and summary. No markdown symbols.`;
      const user = `Level: ${$("ln-level").value}\nSubject: ${$("ln-subject").value}\nTopic: ${$("ln-topic").value}\nNotes:\n${$("ln-notes").value}`;
      store.lecture = await chat(system, user, 10000);
      $("ln-out").textContent = store.lecture;
      setStatus("ln-status", "Done.", true);
    } catch (e) {
      setStatus("ln-status", String(e.message || e), false);
    }
    $("ln-run").disabled = false;
  };

  // Assignment
  $("asg-run").onclick = async () => {
    setStatus("asg-status", "Solving…");
    $("asg-run").disabled = true;
    try {
      const system = `${PERSONA}\nProduce:\n=== MODEL ANSWERS ===\n=== MARKING GUIDE ===\nDetailed, mark-bearing, robust.`;
      const user = `Level: ${$("asg-level").value}\nSubject: ${$("asg-subject").value}\nAssignment:\n${$("asg-text").value}`;
      store.asg = await chat(system, user, 10000);
      $("asg-out").textContent = store.asg;
      setStatus("asg-status", "Done.", true);
    } catch (e) {
      setStatus("asg-status", String(e.message || e), false);
    }
    $("asg-run").disabled = false;
  };

  // Practice studio
  $("st-preset").onchange = () => {
    const v = $("st-preset").value;
    if (v.includes("10 Q")) { $("st-nobj").value = 10; $("st-nth").value = 1; $("st-mins").value = 15; }
    else if (v.includes("50 Q")) { $("st-nobj").value = 50; $("st-nth").value = 0; $("st-mins").value = 60; }
    else if (v.includes("40 Q")) { $("st-nobj").value = 40; $("st-nth").value = 0; $("st-mins").value = 60; }
    else if (v.includes("Theory")) { $("st-nobj").value = 5; $("st-nth").value = 5; $("st-mins").value = 40; }
    else if (v.includes("Weak")) { $("st-nobj").value = 12; $("st-nth").value = 2; $("st-mins").value = 20; }
    else { $("st-nobj").value = 15; $("st-nth").value = 3; $("st-mins").value = 25; }
  };

  $("st-run").onclick = async () => {
    setStatus("st-status", "Building practice pack…");
    $("st-run").disabled = true;
    try {
      const system = `${PERSONA}\nStudent PRACTICE pack (not formal board paper). Exact headers:\n=== PRACTICE OBJECTIVES ===\n=== PRACTICE THEORY ===\n=== ANSWER KEY ===\n=== STUDY COACH ===\nMCQs with A-D. Answer key: number, letter, short reason. Coach: 5 actionable tips.`;
      const user = `Level: ${$("st-level").value}\nSubject: ${$("st-subject").value}\nObjectives: ${$("st-nobj").value}\nTheory: ${$("st-nth").value}\nNotes:\n${$("st-notes").value || "(core syllabus)"}`;
      const raw = await chat(system, user, 10000);
      const sec = splitSections(raw);
      store.practice = {
        obj: sec.obj || raw,
        th: sec.th || "(none)",
        ans: sec.ans || "(see objectives)",
        coach: sec.coach || "1. Timed attempt\n2. Self-mark\n3. Log misses\n4. Retry weak items\n5. Spaced review"
      };
      $("st-obj").textContent = store.practice.obj;
      $("st-th").textContent = store.practice.th;
      $("st-ans").textContent = store.practice.ans;
      $("st-coach").textContent = store.practice.coach;
      $("cbt-mins").value = $("st-mins").value;
      setStatus("st-status", "Pack ready — open Active Session.", true);
    } catch (e) {
      setStatus("st-status", String(e.message || e), false);
    }
    $("st-run").disabled = false;
  };

  // CBT
  $("cbt-start").onclick = () => {
    const list = parseMcqs(store.practice.obj);
    const key = parseKey(store.practice.ans);
    if (!list.length) {
      alert("Generate a practice pack in Practice Studio first.");
      return;
    }
    store.cbt = { list, key, answers: {}, index: 0, locked: false, score: null };
    const mins = parseFloat($("cbt-mins").value) || 25;
    timer.remain = Math.round(mins * 60);
    timer.running = true;
    if (timer.job) clearTimeout(timer.job);
    $("cbt-timer").textContent = fmtTime(timer.remain);
    showCbt();
    setStatus("cbt-status", `CBT started — ${list.length} questions`, true);
    tick();
  };
  $("cbt-stop").onclick = () => {
    timer.running = false;
    if (timer.job) clearTimeout(timer.job);
    setStatus("cbt-status", "Timer stopped", true);
  };
  $("cbt-submit").onclick = () => doSubmit(false);
  $("cbt-prev").onclick = () => { store.cbt.index = Math.max(0, store.cbt.index - 1); showCbt(); };
  $("cbt-next").onclick = () => { store.cbt.index = Math.min(store.cbt.list.length - 1, store.cbt.index + 1); showCbt(); };

  $("cbt-weak").onclick = () => {
    const weak = store.progress.weak.slice(-12).map(w => w.stem).filter(Boolean);
    go("studio");
    $("st-notes").value = "WEAK ITEMS:\n" + weak.map(s => "- " + s).join("\n");
    $("st-preset").value = "Weak-topic rebuild (12 Q · 20 min)";
    $("st-preset").onchange();
    setStatus("st-status", "Weak topics loaded — click Generate practice pack.", true);
  };
  $("cbt-spaced").onclick = () => {
    const today = new Date().toISOString().slice(0, 10);
    const due = (store.progress.spaced || []).filter(x => (x.due || "") <= today);
    if (!due.length) { alert("No spaced items due today."); return; }
    alert(`${due.length} item(s) due. Use Practice weak topics or generate a short pack from Studio.`);
    $("cbt-review").textContent = "SPACED DUE\n\n" + due.slice(0, 20).map(d => `Q${d.num} due ${d.due}: ${d.stem || ""}`).join("\n");
  };

  // Help text
  $("help-box").textContent = `QUESTION REGENERATOR PRO — WEB HELP (v3.23)

1. SETTINGS
   Choose provider (DeepSeek, Grok, OpenAI…). Paste API key → Save → Test.

2. LEVEL GENERATOR
   Pick level (Pre-Nursery → University / boards) and subject → Generate.
   Tabs: Objectives · Theory · Answers. Download TXT/DOCX.

3. LECTURE NOTES
   Level + topic + prompt notes → comprehensive notes with examples.

4. ASSIGNMENTS
   Paste classwork → model answers + marking guide.

5. STUDENT PRACTICE (aligned with desktop Phases A–C)
   Practice Studio: preset, notes, generate pack.
   Active Session: Start CBT → A–D answers → timer → Submit & mark
   (or auto-mark on timeout). Wrong-first review. Weak rebuild. Spaced review.

6. SUPPORT
   Barkingwood Integrated Ltd (BIL)
   barkingwoodintegratedltd@gmail.com
   07086394285 | 07080978517 | WhatsApp +234 708 639 4285
`;

  fetch("/api/version").then(r => r.json()).then(d => {
    $("ver-pill").textContent = "v" + (d.version || "3.23");
  }).catch(() => { $("ver-pill").textContent = "v3.23-web"; });
}

document.addEventListener("DOMContentLoaded", init);
