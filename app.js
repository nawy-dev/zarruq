// زروق — أوراد وأذكار وكتب الشيخ أحمد زروق الفاسي
// تطبيق عربي بسيط يعمل دون إنترنت، وبياناتك على جهازك.
"use strict";

const $ = (s, el) => (el || document).querySelector(s);
const view = $("#view");
let INDEX = null;
const mdCache = {};

/* ---------- التفضيلات على الجهاز ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem("zarruq:" + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("zarruq:" + k, JSON.stringify(v)); } catch {} },
};

function applyTheme() {
  const t = store.get("theme", null) ||
    (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  document.documentElement.dataset.theme = t;
  $("#themeBtn").textContent = t === "dark" ? "☀" : "☾";
}
$("#themeBtn").addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  store.set("theme", next); applyTheme();
});
applyTheme();

function applyFontSize() {
  document.documentElement.style.setProperty("--reader-size", store.get("fontSize", 22) + "px");
}
applyFontSize();

/* ---------- محوّل Markdown بسيط (دون مكتبات) ---------- */
function esc(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function inline(s) {
  s = esc(s);
  s = s.replace(/﴿([^﴾]*)﴾/g, '<span class="ayah">﴿$1﴾</span>');
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, u) =>
    u.startsWith("http") ? `<a href="${u}" target="_blank" rel="noopener">${t}</a>` : t);
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
  // عدد التكرار في آخر الفقرة
  s = s.replace(/\((مَرَّةً|ثَلَاثًا|عَشْرًا|مرة|ثلاثًا|عشرًا|مِنْ مِئَةٍ إِلَى أَلْفٍ|ثَلَاثًا مَعَ تَكْرِيرِ البَسْمَلَةِ)\)\.?$/,
    '<span class="count">($1)</span>');
  return s;
}
function mdToHtml(md) {
  md = md.replace(/^---[\s\S]*?---\n/, "");            // بيانات وصفية
  md = md.replace(/<!--[\s\S]*?-->/g, "");             // علامات الصفحات
  const notes = {};
  md = md.replace(/^\[\^(\d+)\]:\s*(.+)$/gm, (m, n, t) => { notes[n] = t.trim(); return ""; });
  const lines = md.split("\n");
  let html = "", para = [], list = null, quote = [];
  const flushPara = () => { if (para.length) { html += `<p>${inline(para.join(" "))}</p>`; para = []; } };
  const flushList = () => { if (list) { html += `</${list}>`; list = null; } };
  const flushQuote = () => { if (quote.length) { html += `<blockquote>${inline(quote.join(" "))}</blockquote>`; quote = []; } };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { flushPara(); flushList(); flushQuote(); continue; }
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      flushPara(); flushList(); flushQuote();
      const lvl = Math.min(h[1].length, 3);
      html += `<h${lvl} data-toc="${esc(h[2])}" data-lvl="${lvl}">${inline(h[2])}</h${lvl}>`;
      continue;
    }
    if (/^(-{3,}|\*{3,})$/.test(line)) { flushPara(); flushList(); flushQuote(); html += "<hr>"; continue; }
    if (line.startsWith(">")) { flushPara(); flushList(); quote.push(line.replace(/^>\s?/, "")); continue; }
    const li = line.match(/^[-*]\s+(.*)$/) || line.match(/^\d+[.)]\s+(.*)$/);
    if (li) {
      flushPara(); flushQuote();
      const kind = /^[-*]/.test(line) ? "ul" : "ol";
      if (list !== kind) { flushList(); html += `<${kind}>`; list = kind; }
      html += `<li>${inline(li[1])}</li>`;
      continue;
    }
    if (line.startsWith("|") && line.endsWith("|")) {
      flushPara(); flushList(); flushQuote();
      if (/^\|[\s:|-]+\|$/.test(line)) continue;
      const cells = line.slice(1, -1).split("|").map(c => `<td>${inline(c.trim())}</td>`).join("");
      html += `<table><tr>${cells}</tr></table>`;
      continue;
    }
    flushList(); flushQuote();
    para.push(line);
  }
  flushPara(); flushList(); flushQuote();
  html = html.replace(/\[\^(\d+)\]/g, '<sup><a href="#fn$1" data-fn="$1">[$1]</a></sup>');
  const nums = Object.keys(notes).sort((a, b) => a - b);
  if (nums.length) {
    html += '<div class="footnotes">' + nums.map(n =>
      `<p id="fn${n}">[${n}] ${inline(notes[n])}</p>`).join("") + "</div>";
  }
  return html;
}

/* ---------- جلب المحتوى ---------- */
async function loadIndex() {
  if (INDEX) return INDEX;
  const r = await fetch("content/index.json");
  INDEX = await r.json();
  return INDEX;
}
async function loadMd(file) {
  if (mdCache[file]) return mdCache[file];
  const r = await fetch(file);
  if (!r.ok) throw new Error(file);
  mdCache[file] = await r.text();
  return mdCache[file];
}

/* ---------- التنقل ---------- */
const routes = ["home", "awrad", "adhkar", "books", "sheikh"];
function setNav(route) {
  document.querySelectorAll(".bottom button").forEach(b =>
    b.classList.toggle("active", b.dataset.route === route));
  $("#backBtn").classList.toggle("hidden", routes.includes(route));
}
document.querySelectorAll(".bottom button").forEach(b =>
  b.addEventListener("click", () => { location.hash = "#/" + b.dataset.route; }));
$("#backBtn").addEventListener("click", () => history.back());

function go(hash) { location.hash = hash; }
function readHash(item) {
  const q = new URLSearchParams({ f: item.file, t: item.title || "",
    s: item.source || item.subtitle || "", d: item.draft ? "1" : "" });
  return "#/read?" + q.toString();
}

/* ---------- الرئيسية ---------- */
async function vHome() {
  setNav("home");
  const idx = await loadIndex();
  const hour = new Date().getHours();
  const evening = hour >= 16 || hour < 4;
  const dhikrId = evening ? "al-masa" : "as-sabah";
  const dhikr = (idx.adhkar || []).find(d => d.id === dhikrId) || (idx.adhkar || [])[0];
  const wazifa = (idx.awrad || [])[0];
  const last = store.get("lastRead", null);
  view.innerHTML = `
    <div class="hero">
      <div class="when">${evening ? "ورد المساء" : "ورد الصباح"}</div>
      <div class="t">${dhikr ? esc(dhikr.title) : "الوظيفة الزروقية"}</div>
      <div class="s">من أذكار الشيخ أحمد زروق في وظيفته</div>
      <button class="go" id="heroGo">ابدأ الورد</button>
    </div>
    ${last ? `<button class="card" id="continueCard">
      <div class="t">أكمل القراءة</div>
      <div class="s">${esc(last.title)}</div></button>` : ""}
    <div class="grid2">
      <button class="tile" data-go="#/awrad"><span class="ic">☰</span>
        <span class="t">الأوراد</span><div class="s">الوظيفة والحفيظة وحزب البحر</div></button>
      <button class="tile" data-go="#/adhkar"><span class="ic">◉</span>
        <span class="t">الأذكار</span><div class="s">الصباح والمساء وبعد الصلاة</div></button>
      <button class="tile" data-go="#/books"><span class="ic">▤</span>
        <span class="t">الكتب</span><div class="s">عقيدة وحديث وفقه وتصوف</div></button>
      <button class="tile" data-go="#/sheikh"><span class="ic">✦</span>
        <span class="t">الشيخ</span><div class="s">ترجمة الشيخ أحمد زروق</div></button>
    </div>`;
  $("#heroGo").addEventListener("click", () =>
    go(dhikr ? "#/adhkar/" + dhikr.id : readHash(wazifa)));
  view.querySelectorAll("[data-go]").forEach(b =>
    b.addEventListener("click", () => go(b.dataset.go)));
  const cont = $("#continueCard");
  if (cont) cont.addEventListener("click", () => go(readHash(last)));
  window.scrollTo(0, 0);
}

/* ---------- الأوراد ---------- */
async function vAwrad() {
  setNav("awrad");
  const idx = await loadIndex();
  view.innerHTML = `<h2 class="page-title">الأوراد</h2>
    <p class="page-sub">تُقرأ صباحًا ومساءً</p>` +
    (idx.awrad || []).map((a, i) => `
      <button class="card" data-i="${i}">
        <div class="t">${esc(a.title)}${a.draft ? '<span class="badge draft">مسودة للمراجعة</span>' : ""}</div>
        <div class="s">${esc(a.subtitle || a.source || "")}</div>
      </button>`).join("");
  view.querySelectorAll("[data-i]").forEach(b =>
    b.addEventListener("click", () => go(readHash(idx.awrad[+b.dataset.i]))));
  window.scrollTo(0, 0);
}

/* ---------- الأذكار ---------- */
async function vAdhkar() {
  setNav("adhkar");
  const idx = await loadIndex();
  const subs = { "as-sabah": "بعد صلاة الفجر", "al-masa": "بعد صلاة العصر أو المغرب",
                 "bad-as-salah": "مختارات من الوظيفة الزروقية" };
  view.innerHTML = `<h2 class="page-title">الأذكار</h2>
    <p class="page-sub">من الوظيفة الزروقية، بعدّاد للتكرار</p>` +
    (idx.adhkar || []).map(d => `
      <button class="card" data-id="${d.id}">
        <div class="t">${esc(d.title)}</div>
        <div class="s">${esc(subs[d.id] || "")}</div>
      </button>`).join("") ||
    `<div class="empty-note">تُجهَّز الآن</div>`;
  view.querySelectorAll("[data-id]").forEach(b =>
    b.addEventListener("click", () => go("#/adhkar/" + b.dataset.id)));
  window.scrollTo(0, 0);
}

const COUNT_WORDS = [
  [/مِنْ مِئَةٍ إِلَى أَلْفٍ/, 100], [/عَشْرًا|عشرًا/, 10],
  [/ثَلَاثًا|ثلاثًا/, 3], [/مَرَّةً|مرة/, 1],
];
function parseAdhkar(md) {
  md = md.replace(/^---[\s\S]*?---\n/, "").replace(/<!--[\s\S]*?-->/g, "");
  return md.split(/\n\s*\n/).map(p => p.trim())
    .filter(p => p && !p.startsWith("#") && !p.startsWith(">") && !/^-{3,}$/.test(p)
      && !/^(من الوظيفة|مختارات من|هذه الأذكار)/.test(p))
    .map(p => {
      const text = p.replace(/\n/g, " ").replace(/\[\^\d+\]/g, "");
      let target = 1;
      for (const [re, n] of COUNT_WORDS) if (re.test(text)) { target = n; break; }
      return { text, target };
    });
}

async function vDhikrSession(id) {
  setNav("adhkar");
  const idx = await loadIndex();
  const item = (idx.adhkar || []).find(d => d.id === id);
  if (!item) { go("#/adhkar"); return; }
  const items = parseAdhkar(await loadMd(item.file));
  let pos = 0, count = 0;
  function render() {
    if (pos >= items.length) {
      view.innerHTML = `<div class="dhikr-done">
        <div class="big">تمّ بحمد الله</div>
        <p class="page-sub">${esc(item.title)}</p>
        <button class="tool-btn" id="again">إعادة</button>
        <button class="tool-btn" id="home2">الرئيسية</button></div>`;
      $("#again").addEventListener("click", () => { pos = 0; count = 0; render(); });
      $("#home2").addEventListener("click", () => go("#/home"));
      return;
    }
    const it = items[pos];
    view.innerHTML = `
      <h2 class="page-title">${esc(item.title)}</h2>
      <p class="page-sub">الذكر ${pos + 1} من ${items.length}</p>
      <div class="dhikr-progress"><i style="width:${(pos / items.length) * 100}%"></i></div>
      <div class="dhikr-card" id="dhikrCard" role="button" aria-label="عدّ">
        <div class="dhikr-text">${inline(it.text)}</div>
        <div class="dhikr-count"><b>${count}</b> من ${it.target}</div>
      </div>
      <div class="dhikr-nav">
        <button id="prev" ${pos === 0 ? "disabled" : ""}>السابق</button>
        <button id="next" class="primary">${pos === items.length - 1 ? "إنهاء" : "التالي"}</button>
      </div>
      <p class="dhikr-hint">اضغط على البطاقة للعدّ</p>`;
    $("#dhikrCard").addEventListener("click", () => {
      count++;
      if (count >= it.target) { pos++; count = 0; }
      render();
    });
    $("#next").addEventListener("click", () => { pos++; count = 0; render(); });
    const prev = $("#prev");
    if (prev) prev.addEventListener("click", () => { if (pos > 0) { pos--; count = 0; render(); } });
  }
  render();
  window.scrollTo(0, 0);
}

/* ---------- الكتب ---------- */
let bookCat = "الكل", bookQuery = "";
async function vBooks() {
  setNav("books");
  const idx = await loadIndex();
  const books = idx.books || [];
  const cats = ["الكل", ...new Set(books.map(b => b.category))];
  const norm = s => (s || "").replace(/[ً-ٰٟ]/g, "").replace(/[إأآ]/g, "ا").replace(/ة/g, "ه");
  function listHtml() {
    const q = norm(bookQuery);
    const rows = books.filter(b =>
      (bookCat === "الكل" || b.category === bookCat) &&
      (!q || norm(b.title + " " + b.author + " " + b.editor).includes(q)));
    if (!rows.length) return `<div class="empty-note">لا كتاب بهذا الاسم</div>`;
    return rows.map(b => `
      <div class="card book-row">
        <div class="t">${esc(b.title)}
          <span class="badge ${b.status === "جاهز للقراءة" ? "ready" : ""}">${esc(b.status)}</span>
          ${b.hammadi ? '<span class="badge hammadi">تحقيق نزار حمادي</span>' : ""}
        </div>
        <div class="meta">${esc(b.author)}${b.editor && b.editor !== "—" ? " · " + esc(b.editor) : ""}
          <br>${esc(b.publisher || "")}${b.pages_label ? " · " + b.pages_label : (b.pages ? " · " + b.pages + " صفحة" : "")} · ${esc(b.category)}</div>
      </div>`).join("");
  }
  view.innerHTML = `<h2 class="page-title">الكتب</h2>
    <p class="page-sub">مكتبة الشيخ أحمد زروق — تُحوَّل كتابًا كتابًا إلى قراءة مريحة</p>
    <input class="search" id="bookSearch" type="search" placeholder="ابحث بعنوان الكتاب…" value="${esc(bookQuery)}">
    <div class="chips">${cats.map(c =>
      `<button class="chip ${c === bookCat ? "active" : ""}" data-cat="${esc(c)}">${esc(c)}</button>`).join("")}</div>
    <div id="bookList">${listHtml()}</div>`;
  $("#bookSearch").addEventListener("input", e => { bookQuery = e.target.value; $("#bookList").innerHTML = listHtml(); });
  view.querySelectorAll("[data-cat]").forEach(b => b.addEventListener("click", () => {
    bookCat = b.dataset.cat; vBooks();
  }));
}

/* ---------- الشيخ ---------- */
async function vSheikh() {
  setNav("sheikh");
  const idx = await loadIndex();
  if (idx.sheikh && idx.sheikh.file) {
    const md = await loadMd(idx.sheikh.file);
    view.innerHTML = `<div class="reader">${mdToHtml(md)}</div>`;
  } else {
    view.innerHTML = `<h2 class="page-title">الشيخ أحمد زروق</h2>
      <p class="page-sub">أحمد بن أحمد زروق البرنسي الفاسي المالكي (846–899هـ)</p>`;
  }
  window.scrollTo(0, 0);
}

/* ---------- القارئ ---------- */
let scrollSaver = null;
async function vReader(params) {
  setNav("read");
  const file = params.get("f"), title = params.get("t") || "",
        source = params.get("s") || "", draft = params.get("d") === "1";
  if (!file) { go("#/home"); return; }
  let md;
  try { md = await loadMd(file); }
  catch { view.innerHTML = `<div class="empty-note">تعذّر فتح هذا النص</div>`; return; }
  store.set("lastRead", { file, title, source, draft });
  view.innerHTML = `
    <div class="reader-tools">
      <button class="tool-btn" id="fontMinus" aria-label="تصغير الخط">أ−</button>
      <button class="tool-btn" id="fontPlus" aria-label="تكبير الخط">أ+</button>
      <span class="spacer"></span>
      <button class="tool-btn" id="tocBtn">الفهرس</button>
      <button class="tool-btn" id="searchBtn">بحث</button>
    </div>
    <div id="readerSearch" class="reader-search hidden">
      <input class="search" id="rsInput" type="search" placeholder="ابحث في النص…">
      <button class="tool-btn" id="rsNext">التالي</button>
    </div>
    <div id="tocBox"></div>
    <div class="reader-head">
      <h1>${esc(title)}</h1>
      ${source ? `<div class="src">${esc(source)}</div>` : ""}
      ${draft ? `<span class="draft-note">مسودة للمراجعة</span>` : ""}
    </div>
    <article class="reader" id="readerBody">${mdToHtml(md)}</article>`;
  const body = $("#readerBody");
  // فهرس الفصول من العناوين
  const heads = [...body.querySelectorAll("[data-toc]")];
  heads.forEach((h, i) => h.id = "h" + i);
  $("#tocBtn").addEventListener("click", () => {
    const box = $("#tocBox");
    if (box.innerHTML) { box.innerHTML = ""; return; }
    box.innerHTML = heads.length
      ? `<div class="toc"><h3>فهرس الفصول</h3>` + heads.map((h, i) =>
          `<a href="javascript:void 0" data-h="${i}" class="${h.dataset.lvl === "3" ? "lvl3" : ""}">${esc(h.dataset.toc)}</a>`).join("") + "</div>"
      : `<div class="toc">لا فصول في هذا النص</div>`;
    box.querySelectorAll("[data-h]").forEach(a => a.addEventListener("click", () => {
      heads[+a.dataset.h].scrollIntoView({ behavior: "smooth" });
    }));
  });
  // حجم الخط
  const setSize = d => {
    const s = Math.min(34, Math.max(17, store.get("fontSize", 22) + d));
    store.set("fontSize", s); applyFontSize();
  };
  $("#fontPlus").addEventListener("click", () => setSize(1));
  $("#fontMinus").addEventListener("click", () => setSize(-1));
  // بحث داخل النص
  let marks = [], markPos = -1;
  $("#searchBtn").addEventListener("click", () => {
    $("#readerSearch").classList.toggle("hidden");
    $("#rsInput").focus();
  });
  $("#rsInput").addEventListener("input", e => {
    const q = e.target.value.trim();
    body.innerHTML = mdToHtml(md);
    heads.forEach((h, i) => { const el = body.querySelectorAll("[data-toc]")[i]; if (el) el.id = "h" + i; });
    marks = []; markPos = -1;
    if (q.length < 2) return;
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) if (walker.currentNode.nodeValue.includes(q)) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const parts = node.nodeValue.split(q);
      const frag = document.createDocumentFragment();
      parts.forEach((p, i) => {
        frag.appendChild(document.createTextNode(p));
        if (i < parts.length - 1) {
          const m = document.createElement("mark"); m.textContent = q;
          frag.appendChild(m); marks.push(m);
        }
      });
      node.parentNode.replaceChild(frag, node);
    }
    if (marks.length) { markPos = 0; marks[0].scrollIntoView({ block: "center" }); }
  });
  $("#rsNext").addEventListener("click", () => {
    if (!marks.length) return;
    markPos = (markPos + 1) % marks.length;
    marks[markPos].scrollIntoView({ block: "center" });
  });
  // حفظ موضع القراءة
  const saved = store.get("pos:" + file, 0);
  requestAnimationFrame(() => window.scrollTo(0, saved));
  if (scrollSaver) removeEventListener("scroll", scrollSaver);
  scrollSaver = () => {
    clearTimeout(scrollSaver._t);
    scrollSaver._t = setTimeout(() => store.set("pos:" + file, window.scrollY), 250);
  };
  addEventListener("scroll", scrollSaver, { passive: true });
}

/* ---------- الموجّه ---------- */
async function route() {
  const hash = location.hash || "#/home";
  const [path, qs] = hash.slice(2).split("?");
  const parts = path.split("/");
  try {
    if (parts[0] === "awrad") await vAwrad();
    else if (parts[0] === "adhkar" && parts[1]) await vDhikrSession(parts[1]);
    else if (parts[0] === "adhkar") await vAdhkar();
    else if (parts[0] === "books") await vBooks();
    else if (parts[0] === "sheikh") await vSheikh();
    else if (parts[0] === "read") await vReader(new URLSearchParams(qs || ""));
    else await vHome();
  } catch (e) {
    view.innerHTML = `<div class="empty-note">تعذّر تحميل المحتوى. تأكد من الاتصال أول مرة، ثم يعمل التطبيق دون إنترنت.</div>`;
  }
}
addEventListener("hashchange", route);
route();

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
