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

const todayKey = () => new Date().toISOString().slice(0,10);
function hijriToday(){
  try { return new Intl.DateTimeFormat("ar-SA-u-ca-islamic",{day:"numeric",month:"long",year:"numeric"}).format(new Date()); }
  catch { return ""; }
}
function normAr(s){ return (s||"").replace(/[ً-ٰٟ]/g,"").replace(/[إأآ]/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي"); }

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
const routes = ["home", "awrad", "books", "sheikh", "misbaha", "prayer"];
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
    s: item.source || item.subtitle || "", d: item.draft ? "1" : "",
    w: item.doneId || "" });
  return "#/read?" + q.toString();
}
/* مداخل تبويب «الأذكار والأوراد» القابلة للقراءة بترتيبها، للتنقل
   السابق/التالي ولعلامة إتمام الورد. */
function readableList(idx) {
  return (idx.awrad || []).filter(a => a.kind === "read" && a.file)
    .map(a => ({ ...a, doneId: a.doneId || "" }));
}
const WAZIFA_ID = "adhkar-as-sabah-wa-al-masa";

/* ---------- الرئيسية ---------- */
/* أيقونات مرسومة بسيطة (SVG) على نمط تطبيقات الأوراد */
const ICONS = {
  awrad: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5c-1.8-1.5-4-2-7-2v15c3 0 5.2.5 7 2 1.8-1.5 4-2 7-2V3c-3 0-5.2.5-7 2z"/><path d="M12 5v15"/></svg>',
  misbaha: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="8.5" stroke-dasharray="0.1 4.45" stroke-linecap="round" stroke-width="2.6"/><circle cx="12" cy="12" r="2.2"/></svg>',
  prayer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3l1.7 1.7M17 17l1.7 1.7M18.7 5.3L17 7M7 17l-1.7 1.7"/></svg>',
  qibla: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/></svg>',
  books: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3.5h13v17H5z"/><path d="M8.5 3.5v17M5 7h3.5M5 17h3.5"/></svg>',
  sheikh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l2.2 5.2L20 9l-4.2 3.8L17 18.5 12 15.8 7 18.5l1.2-5.7L4 9l5.8-.8z"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>',
  read: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
};
async function vHome() {
  setNav("home");
  const idx = await loadIndex();
  const readable = readableList(idx);
  const dhikr = readable.find(d => d.id === WAZIFA_ID) || readable[0];
  const doneTitles = {};
  readable.forEach(d => { if (d.doneId) doneTitles[d.doneId] = d.title; });
  let last = store.get("lastRead", null);
  if (last && (last.file === "content/adhkar/as-sabah.md" || last.file === "content/adhkar/al-masa.md"
      || last.file === "content/awrad/al-wazifa-al-zarruqiyya/al-wazifa.md")) last = dhikr;
  // إتمام قديم بصيغة صبح/مساء يُحسب إتمامًا للمدخل الواحد
  const doneRaw = store.get("done:"+todayKey(), []);
  const done = [...new Set(doneRaw.map(id =>
    (id === "as-sabah" || id === "al-masa") ? WAZIFA_ID : id))];
  const loc = store.get("location", null);
  let prayerStrip = "";
  if (loc && window.PrayerTimes) {
    const nx = PrayerTimes.nextPrayer(new Date(), loc.lat, loc.lng,
      -new Date().getTimezoneOffset()/60, store.get("method","ummalqura"), store.get("asrFactor",1));
    if (nx) prayerStrip = `<button class="home-prayer" data-go="#/prayer">
      <span class="hp-ic">${ICONS.clock}</span>
      <span class="hp-main"><span class="hp-label">الصلاة التالية</span>
      <span class="hp-val">${esc(nx.nameAr)} · ${esc(nx.time)}</span></span>
      <span class="hp-city">${esc(loc.name||"")}</span></button>`;
  }
  const entry = (goTo, icon, title, sub) => `
      <button class="home-entry" data-go="${goTo}">
        <span class="he-ic">${ICONS[icon]}</span>
        <span class="he-t">${title}</span>
        <span class="he-s">${sub}</span>
      </button>`;
  view.innerHTML = `
    <div class="home-head">
      <div class="home-arch" aria-hidden="true">
        <svg class="home-medallion" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.6">
          <rect x="17" y="17" width="30" height="30" rx="3"/>
          <rect x="17" y="17" width="30" height="30" rx="3" transform="rotate(45 32 32)"/>
          <circle cx="32" cy="32" r="7.5"/>
          <circle cx="32" cy="32" r="2.4" fill="currentColor" stroke="none"/>
        </svg>
      </div>
      <h1 class="home-name">زَرُّوق</h1>
      <p class="home-tag">أَوْرَادٌ وَأَذْكَارٌ وَكُتُبٌ</p>
      <div class="home-orn" aria-hidden="true"><span></span><i></i><span></span></div>
      <p class="home-hijri">${esc(hijriToday())}</p>
    </div>
    <div class="wird-card">
      <div class="wird-label">ورد اليوم</div>
      <div class="wird-title">${dhikr ? esc(dhikr.title) : "أذكار الصباح والمساء (الوظيفة الزروقية)"}</div>
      <button class="wird-go" id="heroGo">${done.includes(WAZIFA_ID) ? "أعد الورد" : "ابدأ الورد"}</button>
      ${done.length ? `<div class="today-done">أتممت اليوم: ${done.map(id=>esc(doneTitles[id]||id)).join("، ")}</div>` : ""}
    </div>
    ${prayerStrip}
    <div class="home-grid">
      ${entry("#/awrad", "awrad", "الأذكار والأوراد", "الوظيفة والأحزاب والمناجاة")}
      ${entry("#/misbaha", "misbaha", "المسبحة", "عدّاد حر للذكر")}
      ${entry("#/prayer", "prayer", "مواقيت الصلاة", "بحساب محلي على جهازك")}
      ${entry("#/prayer", "qibla", "القبلة", "اتجاه القبلة من موقعك")}
      ${entry("#/books", "books", "الكتب", "مكتبة الشيخ مصنفة")}
      ${entry("#/sheikh", "sheikh", "الشيخ", "ترجمته وسنده")}
    </div>
    ${last ? `<button class="home-continue" id="continueCard">
      <span class="hc-ic">${ICONS.read}</span>
      <span class="hc-main"><span class="hc-label">أكمل القراءة</span>
      <span class="hc-title">${esc(last.title)}</span></span>
      <span class="hc-arrow" aria-hidden="true">‹</span></button>` : ""}`;
  $("#heroGo").addEventListener("click", () => { if (dhikr) go(readHash(dhikr)); });
  view.querySelectorAll("[data-go]").forEach(b =>
    b.addEventListener("click", () => go(b.dataset.go)));
  const cont = $("#continueCard");
  if (cont) cont.addEventListener("click", () => go(last.hash || readHash(last)));
  window.scrollTo(0, 0);
}

/* ---------- الأذكار والأوراد ---------- */
async function vAwrad() {
  setNav("awrad");
  const idx = await loadIndex();
  const awrad = idx.awrad || [];
  const done = store.get("done:"+todayKey(), []);
  const cardHtml = (a, i) => {
    if (a.kind === "pending") return `
      <div class="card pending">
        <div class="t">${esc(a.title)}${a.status ? `<span class="badge">${esc(a.status)}</span>` : ""}</div>
        <div class="s">${esc(a.subtitle || "")}</div>
      </div>`;
    const lib = (a.books || []).length ? `
        <div class="lib-row"><span>في المكتبة:</span>${a.books.map(b =>
          `<button class="lib-link" data-book="${b.id}">${esc(b.label)}</button>`).join('<span aria-hidden="true">·</span>')}</div>` : "";
    return `
      <div class="card awrad-card">
        <button class="awrad-open" data-i="${i}">
          <span class="t">${esc(a.title)}${a.doneId && done.includes(a.doneId) ? '<span class="badge ready">أُتمّ اليوم</span>' : ""}</span>
          <span class="s">${esc(a.subtitle || a.source || "")}</span>
        </button>${lib}
      </div>`;
  };
  const misbahaCard = `
      <button class="card" id="misbahaCard"><div class="t">المسبحة</div>
       <div class="s">عدّاد حر، بأعداد محفوظة على جهازك</div></button>`;
  const listHtml = q => {
    const rows = awrad.map((a,i)=>[a,i]).filter(([a]) =>
      !q || normAr(a.title+" "+(a.subtitle||"")+" "+(a.status||"")).includes(normAr(q)));
    const showMisbaha = !q || normAr("المسبحة").includes(normAr(q));
    const html = rows.map(([a,i]) => cardHtml(a,i)).join("") + (showMisbaha ? misbahaCard : "");
    return html || `<div class="empty-note">لا ورد بهذا الاسم</div>`;
  };
  view.innerHTML = `<h2 class="page-title">الأذكار والأوراد</h2>
    <input class="search" id="awradSearch" type="search" placeholder="ابحث في الأذكار والأوراد…">
    <div id="awradList">${listHtml("")}</div>`;
  const bind = () => {
    view.querySelectorAll("[data-i]").forEach(b =>
      b.addEventListener("click", () => go(readHash(readableList(idx).find(r => r.file === awrad[+b.dataset.i].file) || awrad[+b.dataset.i]))));
    view.querySelectorAll("[data-book]").forEach(b =>
      b.addEventListener("click", () => go("#/book/" + b.dataset.book)));
    const mc = $("#misbahaCard"); if (mc) mc.addEventListener("click", () => go("#/misbaha"));
  };
  bind();
  $("#awradSearch").addEventListener("input", e => { $("#awradList").innerHTML = listHtml(e.target.value.trim()); bind(); });
  window.scrollTo(0, 0);
}

/* ---------- الكتب ---------- */
let bookCat = "الكل", bookQuery = "";
async function vBooks(focusId) {
  setNav("books");
  const idx = await loadIndex();
  const books = idx.books || [];
  const focus = focusId ? books.find(b => String(b.id) === String(focusId)) : null;
  if (focus) { bookCat = "الكل"; bookQuery = ""; }
  const cats = ["الكل", ...new Set(books.map(b => b.category))];
  const norm = normAr;
  function listHtml() {
    const q = norm(bookQuery);
    const rows = books.filter(b =>
      (bookCat === "الكل" || b.category === bookCat) &&
      (!q || norm(b.title + " " + b.author + " " + b.editor).includes(q)));
    if (!rows.length) return `<div class="empty-note">لا كتاب بهذا الاسم</div>`;
    return rows.map(b => `
      <div class="card book-row clickable ${focus && b.id === focus.id ? "focused" : ""}" data-book-id="${b.id}" role="button">
        <div class="t">${esc(b.title)}
          <span class="badge ${b.status === "جاهز للقراءة" ? "ready" : ""}">${esc(b.status)}</span>
          ${b.hammadi ? '<span class="badge hammadi">تحقيق نزار حمادي</span>' : ""}
        </div>
        <div class="meta">${esc(b.author)}${b.editor && b.editor !== "—" ? " · " + esc(b.editor) : ""}
          <br>${esc(b.publisher || "")}${b.pages_label ? " · " + b.pages_label : (b.pages ? " · " + b.pages + " صفحة" : "")} · ${esc(b.category)}</div>
        ${(b.awrad || []).length ? `<div class="lib-row"><span>نص الورد:</span>${b.awrad.map(w =>
          `<button class="lib-link" data-wird="${esc(w.id)}">${esc(w.title)}</button>`).join('<span aria-hidden="true">·</span>')}</div>` : ""}
      </div>`).join("");
  }
  view.innerHTML = `<h2 class="page-title">الكتب</h2>
    <input class="search" id="bookSearch" type="search" placeholder="ابحث بعنوان الكتاب…" value="${esc(bookQuery)}">
    <div class="chips">${cats.map(c =>
      `<button class="chip ${c === bookCat ? "active" : ""}" data-cat="${esc(c)}">${esc(c)}</button>`).join("")}</div>
    <div id="bookList">${listHtml()}</div>`;
  const bindBooks = () => {
    view.querySelectorAll("[data-book-id]").forEach(el =>
      el.addEventListener("click", () => go("#/book/" + el.dataset.bookId)));
    view.querySelectorAll("[data-wird]").forEach(b =>
      b.addEventListener("click", e => {
        e.stopPropagation();
        const w = readableList(idx).find(a => a.id === b.dataset.wird); if (w) go(readHash(w));
      }));
  };
  bindBooks();
  if (focus) {
    const el = view.querySelector(`[data-book-id="${focus.id}"]`);
    if (el) requestAnimationFrame(() => el.scrollIntoView({ block: "center" }));
  } else window.scrollTo(0, 0);
  $("#bookSearch").addEventListener("input", e => { bookQuery = e.target.value; $("#bookList").innerHTML = listHtml(); bindBooks(); });
  view.querySelectorAll("[data-cat]").forEach(b => b.addEventListener("click", () => {
    bookCat = b.dataset.cat; vBooks();
  }));
}

/* ---------- صفحة الكتاب وقارئه ---------- */
/* تنقية عرض المتن: لا عبارات شغل داخلي ولا علامات شك أمام القارئ،
   وقسم الحواشي بعنوانه الطبيعي «الهوامش». المتن نفسه لا يُمس. */
function cleanBookMd(md) {
  return md
    .replace(/^#\s+[^\n]*\n/, "")
    .replace(/^>\s*[^\n]*مسودة[^\n]*\n/gm, "")
    .replace(/^##\s+حواشي المحقق[^\n]*$/m, "## الهوامش")
    .replace(/\[؟\]/g, "");
}
function bookMetaLine(b) {
  return [b.author,
    b.editor && b.editor !== "—" ? b.editor : "",
    b.publisher && b.publisher !== "غير ظاهر" ? b.publisher : "",
    b.pages_label || (b.pages ? b.pages + " صفحة" : ""),
    b.category].filter(Boolean).join(" · ");
}

/* ---------- عرض الكتاب PDF أونلاين وتحميله أوفلاين (نموذج تجريبي) ----------
   القراءة أونلاين من عارض Drive، والتحميل يحفظ الملف في Cache Storage
   على جهاز القارئ وحده. ملحوظة تقنية: جلب ملف Drive برمجيًا قد يمنعه
   المتصفح (CORS)؛ عندها نعرض رابط التحميل المباشر بديلًا صريحًا. */
const BOOKS_CACHE = "zarruq-books-pdf";
function fmtSize(bytes) {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + " كيلوبايت";
  return (bytes / 1024 / 1024).toFixed(1).replace(/\.0$/, "") + " ميجابايت";
}
function pdfPreviewUrl(pdf) { return "https://drive.google.com/file/d/" + pdf.drive_id + "/preview"; }
function pdfDownloadUrl(pdf) { return "https://drive.google.com/uc?id=" + pdf.drive_id + "&export=download"; }
function pdfCacheKey(b) { return "book-pdf:" + b.id; }
async function pdfCached(b) {
  if (!("caches" in window)) return false;
  try { const c = await caches.open(BOOKS_CACHE); return !!(await c.match(pdfCacheKey(b))); }
  catch { return false; }
}
async function pdfOpen(b) {
  if ("caches" in window) {
    try {
      const c = await caches.open(BOOKS_CACHE);
      const hit = await c.match(pdfCacheKey(b));
      if (hit) { window.open(URL.createObjectURL(await hit.blob()), "_blank"); return; }
    } catch {}
  }
  window.open(pdfPreviewUrl(b.pdf), "_blank");
}
async function pdfDownload(b, btn, note) {
  btn.disabled = true; btn.textContent = "جارٍ التحميل…";
  try {
    const res = await fetch(pdfDownloadUrl(b.pdf));
    if (!res.ok) throw new Error(res.status);
    const blob = await res.blob();
    if (blob.type && !blob.type.includes("pdf") && blob.size < 100000) throw new Error("not-pdf");
    const c = await caches.open(BOOKS_CACHE);
    await c.put(pdfCacheKey(b), new Response(blob, { headers: { "Content-Type": "application/pdf" } }));
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    return true;
  } catch {
    note.innerHTML = 'تعذّر حفظه داخل التطبيق من مصدره الحالي. ' +
      '<a href="' + pdfDownloadUrl(b.pdf) + '" target="_blank" rel="noopener">حمّله مباشرة إلى جهازك</a>';
    btn.disabled = false; btn.textContent = "حمّله للقراءة دون إنترنت";
    return false;
  }
}
async function pdfDelete(b) {
  try { const c = await caches.open(BOOKS_CACHE); await c.delete(pdfCacheKey(b)); } catch {}
}
function pdfSectionHtml(b) {
  if (!b.pdf) return "";
  return `<div class="card book-pdf" id="bookPdf">
    <div class="book-pdf-row">
      <button class="book-start book-pdf-open" id="pdfOpen">اقرأ الكتاب</button>
      <button class="book-pdf-dl" id="pdfDl">حمّله للقراءة دون إنترنت</button>
    </div>
    <p class="book-pdf-note" id="pdfNote">حجم الملف ${fmtSize(b.pdf.size)}</p>
  </div>`;
}
async function bindPdfSection(b) {
  const box = $("#bookPdf"); if (!box) return;
  const dl = $("#pdfDl"), note = $("#pdfNote");
  const refresh = async () => {
    if (await pdfCached(b)) {
      dl.textContent = "محمّل على جهازك · احذفه";
      dl.onclick = async () => { await pdfDelete(b); refresh(); };
      note.textContent = "محمّل على جهازك (" + fmtSize(b.pdf.size) + ")، ويُفتح دون إنترنت.";
    } else {
      dl.textContent = "حمّله للقراءة دون إنترنت";
      dl.onclick = async () => { if (await pdfDownload(b, dl, note)) refresh(); };
      note.textContent = "حجم الملف " + fmtSize(b.pdf.size);
    }
  };
  $("#pdfOpen").addEventListener("click", () => pdfOpen(b));
  refresh();
}

async function vBook(id) {
  setNav("books");
  const idx = await loadIndex();
  const b = (idx.books || []).find(x => String(x.id) === String(id));
  if (!b) { go("#/books"); return; }
  const reading = b.reading || null;
  const pos = store.get("bookPos:" + b.id, null);
  const startCh = reading && pos && reading.chapters[pos.ch] ? pos.ch : 0;
  view.innerHTML = `
    <div class="book-head">
      <h1 class="book-name">${esc(reading && reading.title_vocalized ? reading.title_vocalized : b.title)}</h1>
      <div class="home-orn" aria-hidden="true"><span></span><i></i><span></span></div>
      <p class="book-meta">${esc(bookMetaLine(b))}</p>
      <p class="book-badges">
        <span class="badge ${b.status === "جاهز للقراءة" ? "ready" : ""}">${esc(b.status)}</span>
        ${b.hammadi ? '<span class="badge hammadi">تحقيق نزار حمادي</span>' : ""}
      </p>
    </div>
    ${(b.awrad || []).length ? `<div class="card book-wird">
      <div class="lib-row" style="border:0;margin:0;padding:0"><span>نص الورد:</span>${b.awrad.map(w =>
        `<button class="lib-link" data-wird="${esc(w.id)}">${esc(w.title)}</button>`).join('<span aria-hidden="true">·</span>')}</div>
    </div>` : ""}
    ${pdfSectionHtml(b)}
    ${reading ? `
      <button class="book-start" id="bookStart">${pos ? "أكمل القراءة" : "ابدأ القراءة"}</button>
      <h3 class="book-chapters-title">فصول الكتاب</h3>
      <div class="book-chapters">
        ${reading.chapters.map((c, i) => `
          <button class="chapter-row ${pos && pos.ch === i ? "current" : ""}" data-ch="${i}">
            <span class="ch-num">${i + 1}</span>
            <span class="ch-title">${esc(c.title)}</span>
            ${pos && pos.ch === i ? '<span class="badge ready">موضعك</span>' : ""}
          </button>`).join("")}
      </div>` : ""}`;
  view.querySelectorAll("[data-wird]").forEach(btn =>
    btn.addEventListener("click", () => {
      const w = readableList(idx).find(a => a.id === btn.dataset.wird);
      if (w) go(readHash(w));
    }));
  const start = $("#bookStart");
  if (start) start.addEventListener("click", () => go(`#/book/${b.id}/${startCh}`));
  view.querySelectorAll("[data-ch]").forEach(btn =>
    btn.addEventListener("click", () => go(`#/book/${b.id}/${btn.dataset.ch}`)));
  bindPdfSection(b);
  window.scrollTo(0, 0);
}

async function vBookReader(id, chIdx, params) {
  setNav("books");
  const idx = await loadIndex();
  const b = (idx.books || []).find(x => String(x.id) === String(id));
  if (!b || !b.reading) { go("#/book/" + id); return; }
  const chapters = b.reading.chapters;
  const ch = Math.min(Math.max(parseInt(chIdx || "0", 10) || 0, 0), chapters.length - 1);
  const chapter = chapters[ch];
  let md;
  try { md = cleanBookMd(await loadMd(chapter.file)); }
  catch { view.innerHTML = `<div class="empty-note">تعذّر فتح هذا الفصل</div>`; return; }
  const savedPos = store.get("bookPos:" + b.id, null);
  const restoreY = savedPos && savedPos.ch === ch ? (savedPos.y || 0) : 0;
  store.set("lastRead", { file: chapter.file, title: b.title, hash: `#/book/${b.id}/${ch}` });
  store.set("bookPos:" + b.id, { ch, y: restoreY });
  const bookTitle = b.reading.title_vocalized || b.title;
  view.innerHTML = `
    <div class="reader-tools">
      <button class="tool-btn" id="fontMinus" aria-label="تصغير الخط">أ−</button>
      <button class="tool-btn" id="fontPlus" aria-label="تكبير الخط">أ+</button>
      <span class="spacer"></span>
      <button class="tool-btn" id="tocBtn">الفهرس</button>
      <button class="tool-btn" id="searchBtn">بحث في الكتاب</button>
    </div>
    <div id="readerSearch" class="reader-search hidden">
      <input class="search" id="rsInput" type="search" placeholder="ابحث في الكتاب كله…">
      <button class="tool-btn" id="rsNext">التالي</button>
    </div>
    <div id="bookSearchResults"></div>
    <div id="tocBox"></div>
    <div class="reader-head">
      <div class="src"><button class="lib-link" id="toBookPage">${esc(bookTitle)}</button></div>
      <h1>${esc(chapter.title)}</h1>
    </div>
    <article class="reader" id="readerBody">${mdToHtml(md)}</article>
    <div class="dhikr-nav">
      ${ch > 0 ? `<button id="chPrev">› ${esc(chapters[ch-1].title)}</button>` : "<span></span>"}
      ${ch < chapters.length - 1 ? `<button id="chNext" class="primary">${esc(chapters[ch+1].title)} ‹</button>` : "<span></span>"}
    </div>`;
  $("#toBookPage").addEventListener("click", () => go("#/book/" + b.id));
  const cp = $("#chPrev"), cn = $("#chNext");
  if (cp) cp.addEventListener("click", () => go(`#/book/${b.id}/${ch-1}`));
  if (cn) cn.addEventListener("click", () => go(`#/book/${b.id}/${ch+1}`));
  const body = $("#readerBody");
  const heads = [...body.querySelectorAll("[data-toc]")];
  heads.forEach((h, i) => h.id = "h" + i);
  $("#tocBtn").addEventListener("click", () => {
    const box = $("#tocBox");
    if (box.innerHTML) { box.innerHTML = ""; return; }
    box.innerHTML = `<div class="toc"><h3>فصول الكتاب</h3>` +
      chapters.map((c, i) =>
        `<a href="javascript:void 0" data-ch="${i}" class="${i === ch ? "toc-current" : ""}">${esc(c.title)}</a>`).join("") +
      (heads.length ? `<h3 style="margin-top:14px">في هذا الفصل</h3>` +
        heads.map((h, i) =>
          `<a href="javascript:void 0" data-h="${i}" class="${h.dataset.lvl === "3" ? "lvl3" : ""}">${esc(h.dataset.toc)}</a>`).join("") : "") +
      "</div>";
    box.querySelectorAll("[data-ch]").forEach(a =>
      a.addEventListener("click", () => go(`#/book/${b.id}/${a.dataset.ch}`)));
    box.querySelectorAll("[data-h]").forEach(a =>
      a.addEventListener("click", () => heads[+a.dataset.h].scrollIntoView({ behavior: "smooth" })));
  });
  const setSize = d => {
    const s = Math.min(34, Math.max(17, store.get("fontSize", 22) + d));
    store.set("fontSize", s); applyFontSize();
  };
  $("#fontPlus").addEventListener("click", () => setSize(1));
  $("#fontMinus").addEventListener("click", () => setSize(-1));
  /* بحث في الكتاب كله: تمييز في الفصل الحالي ومواضع بقية الفصول */
  let marks = [], markPos = -1;
  const highlight = q => {
    body.innerHTML = mdToHtml(md);
    [...body.querySelectorAll("[data-toc]")].forEach((el, i) => el.id = "h" + i);
    marks = []; markPos = -1;
    if (!q || q.length < 2) return;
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
  };
  $("#searchBtn").addEventListener("click", () => {
    $("#readerSearch").classList.toggle("hidden");
    $("#rsInput").focus();
  });
  let searchTimer = null;
  $("#rsInput").addEventListener("input", e => {
    const q = e.target.value.trim();
    clearTimeout(searchTimer);
    highlight(q);
    const box = $("#bookSearchResults");
    if (q.length < 2) { box.innerHTML = ""; return; }
    searchTimer = setTimeout(async () => {
      const hits = [];
      for (let i = 0; i < chapters.length; i++) {
        if (i === ch) continue;
        try {
          const text = cleanBookMd(await loadMd(chapters[i].file));
          const n = text.split(q).length - 1;
          if (n) hits.push([i, n]);
        } catch {}
      }
      box.innerHTML = hits.length
        ? `<div class="toc"><h3>مواضع أخرى في الكتاب</h3>` + hits.map(([i, n]) =>
            `<a href="javascript:void 0" data-hit="${i}">${esc(chapters[i].title)} <span class="badge">${n}</span></a>`).join("") + "</div>"
        : "";
      box.querySelectorAll("[data-hit]").forEach(a =>
        a.addEventListener("click", () =>
          go(`#/book/${b.id}/${a.dataset.hit}?q=${encodeURIComponent(q)}`)));
    }, 300);
  });
  $("#rsNext").addEventListener("click", () => {
    if (!marks.length) return;
    markPos = (markPos + 1) % marks.length;
    marks[markPos].scrollIntoView({ block: "center" });
  });
  const q0 = params && params.get("q");
  if (q0) {
    $("#readerSearch").classList.remove("hidden");
    $("#rsInput").value = q0;
    highlight(q0);
  } else {
    requestAnimationFrame(() => window.scrollTo(0, restoreY));
  }
  if (scrollSaver) removeEventListener("scroll", scrollSaver);
  scrollSaver = () => {
    clearTimeout(scrollSaver._t);
    scrollSaver._t = setTimeout(() =>
      store.set("bookPos:" + b.id, { ch, y: window.scrollY }), 250);
  };
  addEventListener("scroll", scrollSaver, { passive: true });
}

/* ---------- الشيخ ---------- */
async function vSheikh() {
  setNav("sheikh");
  const idx = await loadIndex();
  if (idx.sheikh && idx.sheikh.file) {
    const md = await loadMd(idx.sheikh.file);
    let sanad = "";
    try { sanad = mdToHtml(await loadMd("content/sanad.md")); } catch {}
    view.innerHTML = `<div class="reader">${mdToHtml(md)}${sanad}</div>`;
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
        source = params.get("s") || "", draft = params.get("d") === "1",
        wirdId = params.get("w") || "";
  if (!file) { go("#/home"); return; }
  let md;
  try { md = await loadMd(file); }
  catch { view.innerHTML = `<div class="empty-note">تعذّر فتح هذا النص</div>`; return; }
  md = md.replace(/^#\s+[^\n]*\n/, "");   // العنوان معروض في رأس القارئ
  store.set("lastRead", { file, title, source, draft, doneId: wirdId });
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
    </div>
    <article class="reader" id="readerBody">${mdToHtml(md)}</article>
    ${wirdId ? `<div class="wird-done"><button class="tool-btn" id="wirdDoneBtn"></button></div>` : ""}
    <div id="readerLib"></div>
    <div id="readerNav"></div>`;
  if (wirdId) {
    const btn = $("#wirdDoneBtn");
    const paint = () => {
      const isDone = store.get("done:"+todayKey(), []).includes(wirdId);
      btn.textContent = isDone ? "أُتمّ اليوم ✓" : "أتممت الورد";
      btn.classList.toggle("is-done", isDone);
    };
    paint();
    btn.addEventListener("click", () => {
      const list = store.get("done:"+todayKey(), []);
      const at = list.indexOf(wirdId);
      if (at >= 0) list.splice(at, 1); else list.push(wirdId);
      store.set("done:"+todayKey(), list); paint();
    });
  }
  loadIndex().then(idx => {
    const list = readableList(idx);
    const i = list.findIndex(a => a.file === file);
    if (i < 0) return;
    const libBooks = list[i].books || [];
    if (libBooks.length) {
      $("#readerLib").innerHTML = `<div class="reader-lib">
        <h3>في المكتبة</h3>
        ${libBooks.map(b => `<button class="reader-lib-link" data-book="${b.id}">
          <span class="rl-label">${esc(b.label)}</span>
          <span class="rl-title">${esc(b.title)}</span></button>`).join("")}
      </div>`;
      view.querySelectorAll("#readerLib [data-book]").forEach(b =>
        b.addEventListener("click", () => go("#/book/" + b.dataset.book)));
    }
    const prev = list[i-1], next = list[i+1];
    $("#readerNav").innerHTML = `<div class="dhikr-nav">
      ${prev ? `<button id="rPrev">› ${esc(prev.title)}</button>` : "<span></span>"}
      ${next ? `<button id="rNext" class="primary">${esc(next.title)} ‹</button>` : "<span></span>"}
    </div>`;
    const rp = $("#rPrev"), rn = $("#rNext");
    if (rp) rp.addEventListener("click", () => go(readHash(prev)));
    if (rn) rn.addEventListener("click", () => go(readHash(next)));
  }).catch(()=>{});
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


/* ---------- المسبحة ---------- */
const MISBAHA_DHIKR = ["سُبْحَانَ اللهِ","الْحَمْدُ لِلَّهِ","اللهُ أَكْبَرُ","لَا إِلَهَ إِلَّا اللهُ",
  "أَسْتَغْفِرُ اللهَ","اللَّهُمَّ صَلِّ عَلَى سَيِّدِنَا مُحَمَّدٍ ﷺ","سُبْحَانَ اللهِ وَبِحَمْدِهِ"];
async function vMisbaha() {
  setNav("awrad");
  let dhikr = store.get("misbaha:dhikr", MISBAHA_DHIKR[0]);
  let target = store.get("misbaha:target", 33);
  let count = store.get("misbaha:count:"+todayKey(), 0);
  let total = store.get("misbaha:total", 0);
  function render() {
    view.innerHTML = `
      <h2 class="page-title">المسبحة</h2>
      <p class="page-sub">اضغط للعدّ، وأعدادك محفوظة على جهازك</p>
      <div class="chips">${MISBAHA_DHIKR.map(d =>
        `<button class="chip ${d===dhikr?"active":""}" data-d="${esc(d)}">${esc(d)}</button>`).join("")}</div>
      <div class="chips">${[33,100,0].map(t =>
        `<button class="chip ${t===target?"active":""}" data-t="${t}">${t===0?"حر":t}</button>`).join("")}</div>
      <div class="dhikr-card misbaha-card" id="misbahaTap" role="button" aria-label="عدّ">
        <div class="dhikr-text">${esc(dhikr)}</div>
        <div class="misbaha-count">${count}${target?` <span class="of">من ${target}</span>`:""}</div>
        <div class="dhikr-count">مجموع اليوم ${count} · المجموع الكلي ${total}</div>
      </div>
      <div class="dhikr-nav"><button id="misbahaReset">تصفير عدّاد اليوم</button></div>`;
    view.querySelectorAll("[data-d]").forEach(b=>b.addEventListener("click",()=>{
      dhikr=b.dataset.d; store.set("misbaha:dhikr",dhikr); render(); }));
    view.querySelectorAll("[data-t]").forEach(b=>b.addEventListener("click",()=>{
      target=+b.dataset.t; store.set("misbaha:target",target); render(); }));
    $("#misbahaTap").addEventListener("click",()=>{
      count++; total++;
      store.set("misbaha:count:"+todayKey(),count); store.set("misbaha:total",total);
      if (target && count % target === 0 && navigator.vibrate) navigator.vibrate(60);
      render();
    });
    $("#misbahaReset").addEventListener("click",()=>{
      count=0; store.set("misbaha:count:"+todayKey(),0); render(); });
  }
  render(); window.scrollTo(0,0);
}

/* ---------- مواقيت الصلاة والقبلة ---------- */
const CITIES = [
  {name:"الرياض",lat:24.7136,lng:46.6753},{name:"مكة المكرمة",lat:21.4225,lng:39.8262},
  {name:"المدينة المنورة",lat:24.4672,lng:39.6111},{name:"القاهرة",lat:30.0444,lng:31.2357},
  {name:"مصراتة",lat:32.3754,lng:15.0925},{name:"فاس",lat:34.0181,lng:-5.0078},
  {name:"القدس",lat:31.7683,lng:35.2137},{name:"دمشق",lat:33.5138,lng:36.2765},
];
const METHODS = [["ummalqura","أم القرى"],["mwl","رابطة العالم الإسلامي"],
  ["egypt","الهيئة المصرية"],["isna","أمريكا الشمالية (إسنا)"]];
async function vPrayer() {
  setNav("home");
  let loc = store.get("location", null);
  let method = store.get("method","ummalqura");
  let asr = store.get("asrFactor",1);
  function render() {
    let body = "";
    if (loc && window.PrayerTimes) {
      const tz = -new Date().getTimezoneOffset()/60;
      const t = PrayerTimes.compute(new Date(), loc.lat, loc.lng, tz, method, asr);
      const rows = [["الفجر",t.fajr],["الشروق",t.sunrise],["الضحى",t.duha],["الظهر",t.dhuhr],
        ["العصر",t.asr],["المغرب",t.maghrib],["العشاء",t.isha],
        ["منتصف الليل",t.midnight],["الثلث الأخير",t.lastThird]];
      const nx = PrayerTimes.nextPrayer(new Date(), loc.lat, loc.lng, tz, method, asr);
      const q = PrayerTimes.qibla(loc.lat, loc.lng);
      body = `
        <div class="card prayer-head"><div class="t">${esc(loc.name||"موقعك")}</div>
          <div class="s">${esc(hijriToday())}${nx?` · التالية: ${esc(nx.nameAr)} ${esc(nx.time)}`:""}</div></div>
        <div class="card prayer-table">${rows.map(([n,v]) =>
          `<div class="prow ${nx && nx.nameAr===n ? "next":""}"><span>${n}</span><b>${v||"—"}</b></div>`).join("")}</div>
        <div class="card qibla"><div class="t">اتجاه القبلة</div>
          <div class="qibla-arrow" style="transform:rotate(${q}deg)">↑</div>
          <div class="s">${Math.round(q)}° من الشمال</div></div>
        <p class="page-sub">حساب فلكي محلي على جهازك، تقريبي في حدود دقائق، ولا يغني عن تقويم مدينتك الرسمي.</p>`;
    } else {
      body = `<div class="empty-note">اختر مدينتك أو حدّد موقعك، وتُحسب المواقيت على جهازك دون إنترنت.</div>`;
    }
    view.innerHTML = `<h2 class="page-title">مواقيت الصلاة</h2>
      <p class="page-sub">والقبلة، بحساب محلي هادئ</p>
      <div class="chips">${CITIES.map((c,i)=>
        `<button class="chip ${loc&&loc.name===c.name?"active":""}" data-city="${i}">${c.name}</button>`).join("")}</div>
      <div class="dhikr-nav">
        <button id="geoBtn">موقعي الحالي</button>
        <button id="manualBtn">إحداثيات يدوية</button>
      </div>
      <div id="manualBox"></div>
      <div class="chips" style="margin-top:14px">${METHODS.map(([id,n])=>
        `<button class="chip ${id===method?"active":""}" data-method="${id}">${n}</button>`).join("")}</div>
      <div class="chips">${[[1,"عصر: ظل مثل"],[2,"عصر: ظل مثلين"]].map(([f,n])=>
        `<button class="chip ${f===asr?"active":""}" data-asr="${f}">${n}</button>`).join("")}</div>
      ${body}`;
    view.querySelectorAll("[data-city]").forEach(b=>b.addEventListener("click",()=>{
      loc = CITIES[+b.dataset.city]; store.set("location",loc); render(); }));
    view.querySelectorAll("[data-method]").forEach(b=>b.addEventListener("click",()=>{
      method=b.dataset.method; store.set("method",method); render(); }));
    view.querySelectorAll("[data-asr]").forEach(b=>b.addEventListener("click",()=>{
      asr=+b.dataset.asr; store.set("asrFactor",asr); render(); }));
    $("#geoBtn").addEventListener("click",()=>{
      if (!navigator.geolocation) return;
      navigator.geolocation.getCurrentPosition(pos=>{
        loc={name:"موقعك",lat:pos.coords.latitude,lng:pos.coords.longitude};
        store.set("location",loc); render();
      },()=>{ $("#manualBox").innerHTML=`<p class="page-sub">تعذّر تحديد الموقع، اختر مدينة أو أدخل إحداثيات.</p>`; });
    });
    $("#manualBtn").addEventListener("click",()=>{
      $("#manualBox").innerHTML=`<div class="manual-loc">
        <input class="search" id="latIn" inputmode="decimal" placeholder="خط العرض، مثال 24.71">
        <input class="search" id="lngIn" inputmode="decimal" placeholder="خط الطول، مثال 46.67">
        <button class="tool-btn" id="locSave">اعتماد</button></div>`;
      $("#locSave").addEventListener("click",()=>{
        const lat=parseFloat($("#latIn").value), lng=parseFloat($("#lngIn").value);
        if (isFinite(lat)&&isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180){
          loc={name:"إحداثياتك",lat,lng}; store.set("location",loc); render();
        }
      });
    });
  }
  render(); window.scrollTo(0,0);
}

/* ---------- الموجّه ---------- */
async function route() {
  const hash = location.hash || "#/home";
  const [path, qs] = hash.slice(2).split("?");
  const parts = path.split("/");
  try {
    if (parts[0] === "misbaha") await vMisbaha();
    else if (parts[0] === "prayer") await vPrayer();
    else if (parts[0] === "awrad") await vAwrad();
    else if (parts[0] === "adhkar" && parts[1]) {
      // روابط قديمة بصيغتي صبح/مساء تذهب لمدخل الوظيفة الواحد
      const list = readableList(await loadIndex());
      const it = (parts[1] === "as-sabah" || parts[1] === "al-masa")
        ? list.find(r => r.id === WAZIFA_ID)
        : list.find(r => r.doneId === parts[1] || r.id === parts[1]);
      if (it) go(readHash(it)); else await vAwrad();
    }
    else if (parts[0] === "adhkar") await vAwrad();
    else if (parts[0] === "books") await vBooks(parts[1]);
    else if (parts[0] === "book" && parts[2] !== undefined)
      await vBookReader(parts[1], parts[2], new URLSearchParams(qs || ""));
    else if (parts[0] === "book") await vBook(parts[1]);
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
