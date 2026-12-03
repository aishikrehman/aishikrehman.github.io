// Aishik theme: theme toggle, mobile menu, reading progress, TOC highlight,
// copy links, quote rotation, gallery lightbox, client-side search.
const cfg = document.currentScript ? document.currentScript.dataset : document.querySelector("script[data-index]").dataset;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const root = document.documentElement;
const bnDigits = (s) => (cfg.lang === "bn" ? String(s).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[d]) : String(s));

/* ---------- theme ---------- */
const mq = matchMedia("(prefers-color-scheme: dark)");
function applyTheme(pref) {
  root.dataset.themePref = pref;
  root.dataset.theme = pref === "dark" || (pref === "auto" && mq.matches) ? "dark" : "light";
  const btn = $("#themeToggle");
  if (btn) btn.title = btn.dataset["l" + pref[0].toUpperCase() + pref.slice(1)];
}
applyTheme(localStorage.getItem("theme") || "auto");
mq.addEventListener("change", () => applyTheme(localStorage.getItem("theme") || "auto"));
$("#themeToggle")?.addEventListener("click", () => {
  const order = ["auto", "light", "dark"];
  const next = order[(order.indexOf(root.dataset.themePref) + 1) % order.length];
  localStorage.setItem("theme", next);
  applyTheme(next);
});

/* ---------- mobile menu ---------- */
const menuBtn = $("#menuToggle");
menuBtn?.addEventListener("click", () => {
  const open = $("#nav").classList.toggle("open");
  menuBtn.setAttribute("aria-expanded", open);
});

/* ---------- reading progress + TOC ---------- */
const article = $("[data-article] .prose");
const bar = $("#progress");
if (article && bar && document.body.classList.contains("section-posts")) {
  bar.hidden = false;
  const update = () => {
    const r = article.getBoundingClientRect();
    const total = r.height - innerHeight * 0.6;
    const p = Math.min(1, Math.max(0, -r.top / (total || 1)));
    bar.style.width = p * 100 + "%";
  };
  addEventListener("scroll", update, { passive: true });
  update();
}
const tocLinks = $$(".toc a");
if (tocLinks.length) {
  if (innerWidth <= 1024) $(".toc details")?.removeAttribute("open");
  const map = new Map(tocLinks.map((a) => [decodeURIComponent(a.hash.slice(1)), a]));
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          tocLinks.forEach((a) => a.classList.remove("active"));
          map.get(e.target.id)?.classList.add("active");
        }
      });
    },
    { rootMargin: "-80px 0px -70% 0px" }
  );
  $$(".prose h2[id], .prose h3[id]").forEach((h) => io.observe(h));
}

/* ---------- copy ---------- */
function flash(el, text) {
  const old = el.getAttribute("title");
  el.setAttribute("title", text);
  el.classList.add("copied");
  setTimeout(() => { el.classList.remove("copied"); if (old) el.setAttribute("title", old); }, 1500);
}
document.addEventListener("click", (e) => {
  const c = e.target.closest("[data-copy]");
  if (c) { navigator.clipboard?.writeText(c.dataset.copy); flash(c, cfg.copied); }
  const a = e.target.closest("[data-copy-anchor]");
  if (a) { navigator.clipboard?.writeText(location.href.split("#")[0] + a.getAttribute("href")); flash(a, cfg.copied); }
});

/* ---------- quotes ---------- */
const quotes = $$("[data-quotes] blockquote");
if (quotes.length > 1 && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  let i = 0;
  setInterval(() => {
    quotes[i].hidden = true;
    i = (i + 1) % quotes.length;
    quotes[i].hidden = false;
  }, 7000);
}

/* ---------- lightbox ---------- */
const lb = $("#lightbox");
if (lb) {
  const img = $("img", lb), cap = $("figcaption", lb);
  $$(".gallery-open").forEach((b) =>
    b.addEventListener("click", () => {
      img.src = b.dataset.full;
      img.alt = b.getAttribute("aria-label");
      cap.textContent = img.alt;
      lb.hidden = false;
    })
  );
  lb.addEventListener("click", (e) => { if (e.target === lb || e.target.closest(".lightbox-close")) lb.hidden = true; });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") lb.hidden = true; });
}

/* ---------- search ---------- */
let index = null;
async function loadIndex() {
  if (!index) index = fetch(cfg.index).then((r) => r.json()).catch(() => []);
  return index;
}
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const norm = (s) => (s || "").toLocaleLowerCase().normalize("NFC");
function highlight(text, terms) {
  let out = esc(text);
  terms.forEach((t) => {
    if (!t) return;
    out = out.replace(new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), (m) => `<mark>${m}</mark>`);
  });
  return out;
}
function search(items, q) {
  const terms = norm(q).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const res = [];
  for (const it of items) {
    const t = norm(it.t), g = norm((it.g || []).join(" ")), s = norm(it.s), c = norm(it.c);
    let score = 0, ok = true, pos = -1;
    for (const term of terms) {
      let hit = 0;
      if (t.includes(term)) hit += 10 + (t.startsWith(term) ? 5 : 0);
      if (g.includes(term)) hit += 6;
      if (s.includes(term)) hit += 3;
      const p = c.indexOf(term);
      if (p > -1) { hit += 1; if (pos < 0) pos = p; }
      if (!hit) { ok = false; break; }
      score += hit;
    }
    if (ok) {
      let snip = it.s;
      if (pos > -1) {
        const start = Math.max(0, pos - 60);
        snip = (start ? "…" : "") + it.c.slice(start, start + 180) + "…";
      }
      res.push({ it, score: score + (it.k === "post" ? 1 : 0), snip });
    }
  }
  return res.sort((a, b) => b.score - a.score).slice(0, 20);
}
function render(box, q, results) {
  const terms = norm(q).split(/\s+/).filter(Boolean);
  if (!q.trim()) { box.innerHTML = `<p class="search-empty">${esc(cfg.hint)}</p>`; return; }
  if (!results.length) { box.innerHTML = `<p class="search-empty">${esc(cfg.noResults.replace("%q", q))}</p>`; return; }
  box.innerHTML =
    `<p class="search-count">${esc(bnDigits(cfg.results.replace("%n", results.length)))}</p>` +
    results
      .map(
        ({ it, snip }, i) => `<a class="result${i === 0 ? " active" : ""}" href="${it.u}">
          <div class="result-title">${highlight(it.t, terms)}</div>
          ${it.d || (it.g && it.g.length) ? `<div class="result-meta">${esc(it.d || "")}${it.g && it.g.length ? " · #" + esc(it.g.join(" #")) : ""}</div>` : ""}
          <div class="result-snippet">${highlight(snip, terms)}</div></a>`
      )
      .join("");
}
function wire(input, box) {
  let t;
  input.addEventListener("input", () => {
    clearTimeout(t);
    t = setTimeout(async () => {
      const items = await loadIndex();
      render(box, input.value, search(items, input.value));
      if (box.id === "searchPageResults") {
        const u = new URL(location.href);
        input.value ? u.searchParams.set("q", input.value) : u.searchParams.delete("q");
        history.replaceState(null, "", u);
      }
    }, 80);
  });
  input.addEventListener("keydown", (e) => {
    const items = $$(".result", box);
    let i = items.findIndex((x) => x.classList.contains("active"));
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      items[i]?.classList.remove("active");
      i = e.key === "ArrowDown" ? Math.min(items.length - 1, i + 1) : Math.max(0, i - 1);
      items[i]?.classList.add("active");
      items[i]?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && items[i]) {
      e.preventDefault();
      location.href = items[i].href;
    }
  });
}
const modal = $("#searchModal");
const modalInput = $("#searchModalInput");
function openSearch() {
  modal.hidden = false;
  document.body.style.overflow = "hidden";
  modalInput.focus();
  modalInput.select();
  loadIndex();
}
function closeSearch() {
  modal.hidden = true;
  document.body.style.overflow = "";
}
if (modal) {
  wire(modalInput, $("#searchModalResults"));
  $$("[data-search-open]").forEach((b) => b.addEventListener("click", openSearch));
  $$("[data-search-close]", modal).forEach((b) => b.addEventListener("click", closeSearch));
  document.addEventListener("keydown", (e) => {
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if ((e.key === "/" && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) {
      e.preventDefault();
      openSearch();
    } else if (e.key === "Escape" && !modal.hidden) closeSearch();
  });
}
const pageInput = $("#searchPageInput");
if (pageInput) {
  const box = $("#searchPageResults");
  wire(pageInput, box);
  const q = new URLSearchParams(location.search).get("q");
  if (q) { pageInput.value = q; pageInput.dispatchEvent(new Event("input")); }
  else render(box, "", []);
}

/* ---------- v2: filters, reader tools, cite, GitHub stats, to-top, code copy, reveal ---------- */
$$("[data-filter-group]").forEach((g) =>
  g.addEventListener("click", (e) => {
    const b = e.target.closest("[data-filter]");
    if (!b) return;
    $$(".chip", g).forEach((c) => c.classList.toggle("active", c === b));
    const f = b.dataset.filter;
    $$("[data-item]").forEach((el) => (el.hidden = f !== "*" && el.dataset.item !== f));
  })
);

const reader = $("[data-reader]");
if (reader) {
  const body = $(".lit-body", reader);
  let size = parseFloat(localStorage.getItem("litSize") || "1.15");
  const apply = () => body.style.setProperty("--lit-size", size + "rem");
  apply();
  $$("[data-font]", reader).forEach((b) =>
    b.addEventListener("click", () => {
      size = Math.min(1.8, Math.max(0.95, size + 0.1 * Number(b.dataset.font)));
      localStorage.setItem("litSize", size);
      apply();
    })
  );
  if (localStorage.getItem("paper") === "1") reader.classList.add("paper-mode");
  $("[data-paper]", reader)?.addEventListener("click", () => {
    const on = reader.classList.toggle("paper-mode");
    localStorage.setItem("paper", on ? "1" : "0");
  });
}

const cite = $("#citeModal");
if (cite) {
  $$("[data-cite-open]").forEach((b) => b.addEventListener("click", () => (cite.hidden = false)));
  $$("[data-cite-close]", cite).forEach((b) => b.addEventListener("click", () => (cite.hidden = true)));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") cite.hidden = true; });
}

const LANG_COLORS = { JavaScript: "#f1e05a", TypeScript: "#3178c6", Python: "#3572A5", HTML: "#e34c26", CSS: "#563d7c", PHP: "#4F5D95", Shell: "#89e051", "Jupyter Notebook": "#DA5B0B", Lua: "#000080", Go: "#00ADD8", Vue: "#41b883" };
$$("[data-lang-color]").forEach((d) => (d.style.background = LANG_COLORS[d.dataset.langColor] || "var(--muted)"));
async function gh(path) {
  const key = "gh:" + path;
  const hit = sessionStorage.getItem(key);
  if (hit) return JSON.parse(hit);
  const r = await fetch("https://api.github.com/repos/" + path);
  if (!r.ok) throw new Error(r.status);
  const j = await r.json();
  sessionStorage.setItem(key, JSON.stringify(j));
  return j;
}
const fmtNum = (n) => bnDigits(n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, "") + "k" : n);
$$("[data-repo]").forEach(async (el) => {
  const repo = el.dataset.repo;
  if (!repo) return;
  try {
    const d = await gh(repo);
    $$("[data-gh]", el).forEach((s) => {
      const v = d[s.dataset.gh];
      if (v == null) return;
      s.textContent = "ghDate" in s.dataset
        ? bnDigits(new Date(v).toLocaleDateString(cfg.lang === "bn" ? "bn-BD" : "en-GB", { day: "numeric", month: "short", year: "numeric" }))
        : fmtNum(v);
    });
    const box = $("[data-gh-langs]", el);
    if (box) {
      const langs = await gh(repo + "/languages");
      const total = Object.values(langs).reduce((a, b) => a + b, 0);
      if (total) {
        const col = (k) => LANG_COLORS[k] || "#8b949e";
        $(".lang-bar", box).innerHTML = Object.entries(langs).map(([k, v]) => `<span style="width:${(v / total) * 100}%;background:${col(k)}" title="${k}"></span>`).join("");
        $(".lang-list", box).innerHTML = Object.entries(langs).map(([k, v]) => `<li><i class="lang-dot" style="background:${col(k)}"></i>${k} <span class="muted">${bnDigits(((v / total) * 100).toFixed(1))}%</span></li>`).join("");
        box.hidden = false;
      }
    }
  } catch (_) { /* offline or rate-limited: keep placeholders */ }
});

const toTop = $("#toTop");
if (toTop) {
  addEventListener("scroll", () => (toTop.hidden = scrollY < 700), { passive: true });
  toTop.addEventListener("click", () => scrollTo({ top: 0, behavior: "smooth" }));
}

$$(".prose pre").forEach((pre) => {
  const wrap = document.createElement("div");
  wrap.className = "code-wrap";
  pre.replaceWith(wrap);
  wrap.append(pre);
  const b = document.createElement("button");
  b.className = "icon-btn code-copy";
  b.type = "button";
  b.textContent = "Copy";
  b.addEventListener("click", () => { navigator.clipboard?.writeText(pre.innerText); flash(b, cfg.copied); });
  wrap.append(b);
});

if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const els = $$(".repo-card, .explore-card, .lit-card, .showcase, .pub, .stats");
  const ro = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); ro.unobserve(e.target); } }), { rootMargin: "0px 0px -40px 0px" });
  els.forEach((el) => { if (el.getBoundingClientRect().top > innerHeight) { el.classList.add("reveal"); ro.observe(el); } });
}

$$("[data-share]").forEach((b) => {
  if (!navigator.share || matchMedia("(min-width: 861px)").matches) return;
  b.removeAttribute("data-copy");
  b.addEventListener("click", () => navigator.share({ title: b.dataset.title, url: location.href }).catch(() => {}));
});
