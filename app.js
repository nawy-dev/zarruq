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
const routes = ["home", "awrad", "adhkar", "books", "sheikh", "misbaha", "prayer"];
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
  const wazifa = (idx.awrad || []).find(a => a.id === "al-wazifa-al-zarruqiyya");
  const last = store.get("lastRead", null);
  const done = store.get("done:"+todayKey(), []);
  const loc = store.get("location", null);
  let prayerStrip = "";
  if (loc && window.PrayerTimes) {
    const nx = PrayerTimes.nextPrayer(new Date(), loc.lat, loc.lng,
      -new Date().getTimezoneOffset()/60, store.get("method","ummalqura"), store.get("asrFactor",1));
    if (nx) prayerStrip = `<button class="card prayer-strip" data-go="#/prayer">
      <div class="t">${esc(nx.nameAr)} ${esc(nx.time)}</div>
      <div class="s">${esc(loc.name||"")} · مواقيت الصلاة والقبلة</div></button>`;
  }
  view.innerHTML = `
    <p class="hijri">${esc(hijriToday())}</p>
    <div class="hero">
      <div class="when">${evening ? "ورد المساء" : "ورد الصباح"}</div>
      <div class="t">${dhikr ? esc(dhikr.title) : "الوظيفة الزروقية"}</div>
      <div class="s">الوظيفة الزروقية كاملة بصيغة ${evening ? "المساء" : "الصباح"}</div>
      <button class="go" id="heroGo">${done.includes(dhikrId) ? "أعد الورد" : "ابدأ الورد"}</button>
      ${done.length ? `<div class="today-done">أتممت اليوم: ${done.map(id=>esc(((idx.adhkar||[]).find(d=>d.id===id)||{}).title||id)).join("، ")}</div>` : ""}
    </div>
    ${prayerStrip}
    ${last ? `<button class="card" id="continueCard">
      <div class="t">أكمل القراءة</div>
      <div class="s">${esc(last.title)}</div></button>` : ""}
    <div class="grid2">
      <button class="tile" data-go="#/awrad"><span class="ic">☰</span>
        <span class="t">الأوراد</span><div class="s">الوظيفة وحزب البحر وحزب البر والمناجاة</div></button>
      <button class="tile" data-go="#/adhkar"><span class="ic">◉</span>
        <span class="t">الأذكار</span><div class="s">الوظيفة صباحًا ومساءً، وبعد الصلاة</div></button>
      <button class="tile" data-go="#/books"><span class="ic">▤</span>
        <span class="t">الكتب</span><div class="s">عقيدة وحديث وفقه وتصوف</div></button>
      <button class="tile" data-go="#/sheikh"><span class="ic">✦</span>
        <span class="t">الشيخ</span><div class="s">ترجمة الشيخ وسنده</div></button>
      <button class="tile" data-go="#/misbaha"><span class="ic">◍</span>
        <span class="t">المسبحة</span><div class="s">عدّاد حر للذكر</div></button>
      <button class="tile" data-go="#/prayer"><span class="ic">☼</span>
        <span class="t">المواقيت</span><div class="s">مواقيت الصلاة والقبلة</div></button>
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
  const awrad = idx.awrad || [];
  const done = store.get("done:"+todayKey(), []);
  const cardHtml = (a, i) => {
    const draft = a.draft ? '<span class="badge draft">مسودة للمراجعة</span>' : "";
    if (a.kind === "session") return `
      <div class="card">
        <div class="t">${esc(a.title)}${draft}</div>
        <div class="s">${esc(a.subtitle || "")}</div>
        <div class="session-btns">
          <button class="tool-btn" data-session="as-sabah">ورد الصباح${done.includes("as-sabah") ? " ✓" : ""}</button>
          <button class="tool-btn" data-session="al-masa">ورد المساء${done.includes("al-masa") ? " ✓" : ""}</button>
        </div>
      </div>`;
    if (a.kind === "pending") return `
      <div class="card pending">
        <div class="t">${esc(a.title)}<span class="badge">${esc(a.status || "قيد الإعداد")}</span></div>
        <div class="s">${esc(a.subtitle || "")}</div>
      </div>`;
    return `
      <button class="card" data-i="${i}">
        <div class="t">${esc(a.title)}${draft}</div>
        <div class="s">${esc(a.subtitle || a.source || "")}</div>
      </button>`;
  };
  const listHtml = q => {
    const rows = awrad.map((a,i)=>[a,i]).filter(([a]) =>
      !q || normAr(a.title+" "+(a.subtitle||"")+" "+(a.status||"")).includes(normAr(q)));
    return rows.length ? rows.map(([a,i]) => cardHtml(a,i)).join("")
      : `<div class="empty-note">لا ورد بهذا الاسم</div>`;
  };
  view.innerHTML = `<h2 class="page-title">الأوراد</h2>
    <p class="page-sub">أذكار الصباح والمساء هي الوظيفة الزروقية نفسها كاملة</p>
    <input class="search" id="awradSearch" type="search" placeholder="ابحث في الأوراد…">
    <div id="awradList">${listHtml("")}</div>`;
  const bind = () => {
    view.querySelectorAll("[data-i]").forEach(b =>
      b.addEventListener("click", () => go(readHash(awrad[+b.dataset.i]))));
    view.querySelectorAll("[data-session]").forEach(b =>
      b.addEventListener("click", () => go("#/adhkar/" + b.dataset.session)));
  };
  bind();
  $("#awradSearch").addEventListener("input", e => { $("#awradList").innerHTML = listHtml(e.target.value.trim()); bind(); });
  window.scrollTo(0, 0);
}

/* ---------- الأذكار ---------- */
async function vAdhkar() {
  setNav("adhkar");
  const idx = await loadIndex();
  const subs = { "as-sabah": "الوظيفة كاملة بصيغة الصباح، بعد صلاة الفجر", "al-masa": "الوظيفة كاملة بصيغة المساء، بعد صلاة العصر أو المغرب",
                 "bad-as-salah": "مختارات من الوظيفة الزروقية" };
  view.innerHTML = `<h2 class="page-title">الأذكار</h2>
    <p class="page-sub">ورد الصباح وورد المساء هما الوظيفة الزروقية نفسها كاملة، بعدّاد للتكرار. مسودة للمراجعة</p>` +
    (idx.adhkar || []).map(d => `
      <button class="card" data-id="${d.id}">
        <div class="t">${esc(d.title)}${store.get("done:"+todayKey(),[]).includes(d.id) ? '<span class="badge ready">أُتمّ اليوم</span>' : ""}</div>
        <div class="s">${esc(subs[d.id] || "")}</div>
      </button>`).join("") +
    `<button class="card" id="misbahaCard"><div class="t">المسبحة</div>
       <div class="s">عدّاد حر، بأعداد محفوظة على جهازك</div></button>` ||
    `<div class="empty-note">تُجهَّز الآن</div>`;
  view.querySelectorAll("[data-id]").forEach(b =>
    b.addEventListener("click", () => go("#/adhkar/" + b.dataset.id)));
  const mc = $("#misbahaCard"); if (mc) mc.addEventListener("click", () => go("#/misbaha"));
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
      const done = store.get("done:"+todayKey(), []);
      if (!done.includes(id)) { done.push(id); store.set("done:"+todayKey(), done); }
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
        <div class="dhikr-count"><b>${count}</b> ${it.target === 100 ? "من مئة إلى ألف" : "من " + it.target}</div>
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
  const norm = normAr;
  function listHtml() {
    const q = norm(bookQuery);
    const rows = books.filter(b =>
      (bookCat === "الكل" || b.category === bookCat) &&
      (!q || norm(b.title + " " + b.author + " " + b.editor).includes(q)));
    if (!rows.length) return `<div class="empty-note">لا كتاب بهذا الاسم</div>`;
    return rows.map(b => `
      <div class="card book-row ${b.status === "جاهز للقراءة" ? "clickable" : ""}" ${b.status === "جاهز للقراءة" ? 'data-ready="1" role="button"' : ""}>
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
  const bindBooks = () => view.querySelectorAll("[data-ready]").forEach(el =>
    el.addEventListener("click", () => {
      const w = (idx.awrad||[]).find(a => a.id === "al-wazifa-al-zarruqiyya"); if (w) go(readHash(w));
    }));
  bindBooks();
  $("#bookSearch").addEventListener("input", e => { bookQuery = e.target.value; $("#bookList").innerHTML = listHtml(); bindBooks(); });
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
    <article class="reader" id="readerBody">${mdToHtml(md)}</article>
    <div id="readerNav"></div>`;
  loadIndex().then(idx => {
    const list = (idx.awrad || []).filter(a => a.kind === "read" && a.file);
    const i = list.findIndex(a => a.file === file);
    if (i < 0) return;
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
  setNav("adhkar");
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
