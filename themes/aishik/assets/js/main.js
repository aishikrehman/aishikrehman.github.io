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
  const els = $$(".repo-card, .explore-card, .lit-card, .showcase, .pub, .stats, .card, .post-row, .series-box, .media-item, .tl-year, .book-poem, .prose > h2, .prose > blockquote, .prose > figure, .section-head");
  const ro = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); ro.unobserve(e.target); } }), { rootMargin: "0px 0px -40px 0px" });
  els.forEach((el) => { if (el.getBoundingClientRect().top > innerHeight) { el.classList.add("reveal"); ro.observe(el); } });
}

$$("[data-share]").forEach((b) => {
  if (!navigator.share || matchMedia("(min-width: 861px)").matches) return;
  b.removeAttribute("data-copy");
  b.addEventListener("click", () => navigator.share({ title: b.dataset.title, url: location.href }).catch(() => {}));
});

/* ---------- highlight to share ---------- */
const quotable = $("[data-quotable], .lit-body");
if (quotable && matchMedia("(hover: hover)").matches) {
  const pop = document.createElement("div");
  pop.className = "quote-pop";
  pop.hidden = true;
  const u = encodeURIComponent(location.href.split("#")[0]);
  pop.innerHTML =
    '<button type="button" data-q="x" aria-label="X">X</button>' +
    '<button type="button" data-q="fb" aria-label="Facebook">f</button>' +
    '<button type="button" data-q="copy" aria-label="Copy">' + (cfg.lang === "bn" ? "কপি" : "Copy") + "</button>";
  document.body.append(pop);
  let text = "";
  document.addEventListener("mouseup", () => setTimeout(() => {
    const sel = getSelection();
    text = sel ? sel.toString().trim() : "";
    if (!text || text.length < 8 || !quotable.contains(sel.anchorNode)) { pop.hidden = true; return; }
    const r = sel.getRangeAt(0).getBoundingClientRect();
    pop.hidden = false;
    pop.style.top = scrollY + r.top - pop.offsetHeight - 10 + "px";
    pop.style.left = Math.max(8, scrollX + r.left + r.width / 2 - pop.offsetWidth / 2) + "px";
  }, 10));
  document.addEventListener("mousedown", (e) => { if (!pop.contains(e.target)) pop.hidden = true; });
  pop.addEventListener("click", (e) => {
    const b = e.target.closest("[data-q]");
    if (!b) return;
    const quote = "“" + text.slice(0, 240) + "”";
    if (b.dataset.q === "x") open("https://x.com/intent/post?text=" + encodeURIComponent(quote) + "&url=" + u, "_blank", "noopener");
    if (b.dataset.q === "fb") open("https://www.facebook.com/sharer/sharer.php?u=" + u + "&quote=" + encodeURIComponent(quote), "_blank", "noopener");
    if (b.dataset.q === "copy") { navigator.clipboard?.writeText(quote + "\n" + location.href); flash(b, cfg.copied); return; }
    pop.hidden = true;
  });
}

/* ---------- live Wikimedia stats (CentralAuth) ---------- */
$$("[data-wm-user]").forEach(async (box) => {
  const key = "wm:" + box.dataset.wmUser;
  try {
    let d = JSON.parse(sessionStorage.getItem(key) || "null");
    if (!d) {
      const r = await fetch("https://meta.wikimedia.org/w/api.php?action=query&meta=globaluserinfo&guiprop=editcount%7Cmerged&format=json&origin=*&guiuser=" + encodeURIComponent(box.dataset.wmUser));
      d = (await r.json()).query.globaluserinfo;
      sessionStorage.setItem(key, JSON.stringify(d));
    }
    const wikis = (d.merged || []).filter((w) => w.editcount > 0).sort((a, b) => b.editcount - a.editcount);
    const set = (k, v) => { const el = $("[data-wm=" + k + "]", box); if (el) el.textContent = v; };
    set("edits", bnDigits(d.editcount.toLocaleString("en-US")));
    set("wikis", bnDigits(wikis.length));
    set("since", bnDigits(new Date(d.registration).getFullYear()));
    const top = $("[data-wm=top]", box);
    if (top && wikis.length) {
      const max = wikis[0].editcount;
      top.innerHTML = wikis.slice(0, 5).map((w) =>
        '<li><a href="' + w.url + "/wiki/Special:Contributions/" + encodeURIComponent(box.dataset.wmUser) + '" target="_blank" rel="noopener">' + w.url.replace("https://", "") +
        '</a><span class="wm-bar"><i style="width:' + Math.max(4, (w.editcount / max) * 100) + '%"></i></span><b>' + bnDigits(w.editcount.toLocaleString("en-US")) + "</b></li>").join("");
    }
    box.classList.add("ready");
  } catch (e) { box.hidden = true; }
});

/* ---------- animated counters ---------- */
if ("IntersectionObserver" in window) {
  const co = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    co.unobserve(e.target);
    const el = e.target;
    const raw = el.textContent.replace(/[০-৯]/g, (c) => "০১২৩৪৫৬৭৮৯".indexOf(c)).replace(/[^\d]/g, "");
    const end = parseInt(raw, 10);
    const suffix = el.textContent.trim().replace(/^[0-9০-৯,]+/, "");
    if (!end || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t0 = performance.now(), dur = 1100;
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      el.textContent = bnDigits(Math.round(end * (1 - Math.pow(1 - p, 3)))) + suffix;
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }), { threshold: 0.6 });
  $$("[data-count]").forEach((el) => co.observe(el));
}

/* ---------- spotlight, tilt, header state ---------- */
const fine = matchMedia("(hover: hover) and (pointer: fine)").matches && !matchMedia("(prefers-reduced-motion: reduce)").matches;
if (fine) {
  document.querySelectorAll(".hero-panel, .post-panel, .page-hero > .container, .book-cover .container").forEach((p) => {
    p.addEventListener("pointermove", (e) => {
      const r = p.getBoundingClientRect();
      p.style.setProperty("--mx", ((e.clientX - r.left) / r.width) * 55 + 22 + "%");
      p.style.setProperty("--my", ((e.clientY - r.top) / r.height) * 55 + 22 + "%");
    });
  });
  document.querySelectorAll("[data-tilt]").forEach((c) => {
    c.addEventListener("pointermove", (e) => {
      const r = c.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      c.classList.add("tilting");
      c.style.transform = "perspective(800px) rotateX(" + (-y * 7).toFixed(2) + "deg) rotateY(" + (x * 9).toFixed(2) + "deg) translateY(-3px)";
    });
    c.addEventListener("pointerleave", () => { c.classList.remove("tilting"); c.style.transform = ""; });
  });
}
const topbar = document.querySelector(".topbar");
if (topbar) {
  const onScroll = () => topbar.classList.toggle("scrolled", scrollY > 8);
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();
}

/* ---------- v5: reader settings, lightbox, footnote popovers, term tips, cite, offline ---------- */
// Reader settings for posts: font size, line spacing, focus mode (saved per browser)
const art = $(".has-side");
if (art) {
  const prose = $(".prose", art);
  const st = JSON.parse(localStorage.getItem("readPrefs") || "{}");
  const apply = () => {
    prose.style.fontSize = st.size ? st.size + "rem" : "";
    art.classList.toggle("loose", !!st.loose);
    document.body.classList.toggle("focus-read", !!st.focus);
    $$("[data-rp='loose']").forEach((b) => b.setAttribute("aria-pressed", !!st.loose));
    $$("[data-rp='focus']").forEach((b) => b.setAttribute("aria-pressed", !!st.focus));
    localStorage.setItem("readPrefs", JSON.stringify(st));
  };
  apply();
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-rp]");
    if (!b) return;
    const k = b.dataset.rp;
    if (k === "inc" || k === "dec") st.size = Math.min(1.5, Math.max(0.95, (st.size || 1.12) + (k === "inc" ? 0.06 : -0.06)));
    else if (k === "reset") { delete st.size; delete st.loose; delete st.focus; }
    else st[k] = !st[k];
    apply();
  });
}

// Lightbox for images inside articles
const zoomables = $$(".prose img, .lit-body img").filter((i) => !i.closest("a"));
if (zoomables.length) {
  const lb = document.createElement("div");
  lb.className = "lightbox";
  lb.hidden = true;
  lb.setAttribute("role", "dialog");
  lb.setAttribute("aria-modal", "true");
  lb.innerHTML = '<button type="button" class="lightbox-x" aria-label="Close">&times;</button><figure><img alt=""><figcaption></figcaption></figure>';
  document.body.append(lb);
  const big = $("img", lb), cap = $("figcaption", lb);
  const close = () => { lb.classList.remove("open"); setTimeout(() => (lb.hidden = true), 200); };
  const arm = (img) => { if (img.clientWidth >= 120) img.classList.add("zoomable"); };
  zoomables.forEach((img) => {
    img.complete ? arm(img) : img.addEventListener("load", () => arm(img), { once: true });
    img.addEventListener("click", () => {
      if (!img.classList.contains("zoomable")) return;
      big.src = img.currentSrc || img.src;
      big.alt = img.alt;
      const fc = img.closest("figure")?.querySelector("figcaption");
      cap.textContent = fc ? fc.textContent : img.alt || "";
      cap.hidden = !cap.textContent;
      lb.hidden = false;
      requestAnimationFrame(() => lb.classList.add("open"));
    });
  });
  lb.addEventListener("click", (e) => { if (e.target !== big) close(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !lb.hidden) close(); });
}

// Footnotes: show the note in a popover next to the number
const fnRefs = $$(".prose a.footnote-ref, .prose sup a[href^='#fn']");
if (fnRefs.length) {
  const pop = document.createElement("div");
  pop.className = "fn-pop";
  pop.hidden = true;
  document.body.append(pop);
  let cur = null;
  const hide = () => { pop.hidden = true; cur = null; };
  fnRefs.forEach((a) => {
    a.addEventListener("click", (e) => {
      const li = document.getElementById(decodeURIComponent(a.hash.slice(1)));
      if (!li) return;
      e.preventDefault();
      if (cur === a) return hide();
      cur = a;
      const c = li.cloneNode(true);
      $$(".footnote-backref", c).forEach((x) => x.remove());
      pop.innerHTML = '<span class="fn-pop-n">' + a.textContent + "</span>" + c.innerHTML;
      pop.hidden = false;
      const r = a.getBoundingClientRect();
      const w = Math.min(360, innerWidth - 24);
      pop.style.width = w + "px";
      pop.style.left = Math.max(12, Math.min(innerWidth - w - 12, r.left + scrollX - w / 2)) + "px";
      pop.style.top = r.bottom + scrollY + 8 + "px";
    });
  });
  document.addEventListener("click", (e) => { if (!e.target.closest(".fn-pop, a.footnote-ref, sup a[href^='#fn']")) hide(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") hide(); });
}

// Glossary term tooltips (shortcode "term"): tap to toggle on touch screens
$$(".term[data-def]").forEach((t) => {
  t.addEventListener("click", (e) => {
    if (matchMedia("(hover: hover)").matches) return;
    e.preventDefault();
    $$(".term.show").forEach((o) => o !== t && o.classList.remove("show"));
    t.classList.toggle("show");
  });
});

// Citation modal for posts
const pc = $("#postCite");
if (pc) {
  $$("[data-pcite-open]").forEach((b) => b.addEventListener("click", () => (pc.hidden = false)));
  $$("[data-pcite-close]", pc).forEach((b) => b.addEventListener("click", () => (pc.hidden = true)));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") pc.hidden = true; });
}

// Offline reading: service worker on the live site only
if ("serviceWorker" in navigator && location.protocol === "https:" && !/localhost|127\.0\.0\.1/.test(location.hostname)) {
  addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}

/* ---------- v6: menu dropdowns, glossary filter, word of the day ---------- */
$$(".nav .sub-toggle").forEach((b) =>
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    const li = b.closest(".has-sub");
    const open = !li.classList.contains("open");
    $$(".nav .has-sub.open").forEach((o) => { o.classList.remove("open"); $(".sub-toggle", o).setAttribute("aria-expanded", "false"); });
    li.classList.toggle("open", open);
    b.setAttribute("aria-expanded", open);
  })
);
document.addEventListener("click", (e) => {
  if (!e.target.closest(".nav .has-sub")) $$(".nav .has-sub.open").forEach((o) => { o.classList.remove("open"); $(".sub-toggle", o).setAttribute("aria-expanded", "false"); });
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape") $$(".nav .has-sub.open").forEach((o) => o.classList.remove("open")); });

const glIn = $("[data-gl-filter]");
if (glIn) {
  const items = $$(".gl-item"), letters = $$(".gl-letter"), empty = $("[data-gl-empty]");
  glIn.addEventListener("input", () => {
    const q = glIn.value.trim().toLowerCase();
    let n = 0;
    items.forEach((it) => { const hit = !q || it.dataset.glText.includes(q) || it.textContent.toLowerCase().includes(q); it.hidden = !hit; n += hit; });
    letters.forEach((l) => (l.hidden = !!q));
    empty.hidden = n > 0;
  });
}

$$("[data-wotd]").forEach((w) => {
  const items = $$(".wotd-item", w);
  if (items.length < 2) return;
  const d = new Date();
  const day = Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2026, 0, 1)) / 864e5);
  const pick = ((day % items.length) + items.length) % items.length;
  items.forEach((it, i) => (it.hidden = i !== pick));
});
