// Small Bengali language tools for /tools/.
const $ = (s, r = document) => r.querySelector(s);
const bnLang = document.documentElement.lang.startsWith("bn");
const BN = "০১২৩৪৫৬৭৮৯";
const toBn = (s) => String(s).replace(/[0-9]/g, (d) => BN[d]);
const toEn = (s) => String(s).replace(/[০-৯]/g, (d) => BN.indexOf(d));
const num = (n) => (bnLang ? toBn(n) : String(n));

/* ---- Bengali calendar (Bangladesh, revised 2019) ----
   1 Boishakh = 14 April. Boishakh–Ashwin have 31 days, Kartik–Magh and Choitro 30,
   Falgun 29, or 30 when the Gregorian year it falls in is a leap year. */
const MONTHS = ["বৈশাখ", "জ্যৈষ্ঠ", "আষাঢ়", "শ্রাবণ", "ভাদ্র", "আশ্বিন", "কার্তিক", "অগ্রহায়ণ", "পৌষ", "মাঘ", "ফাল্গুন", "চৈত্র"];
const SEASONS = ["গ্রীষ্ম", "বর্ষা", "শরৎ", "হেমন্ত", "শীত", "বসন্ত"];
const DAYS = ["রবিবার", "সোমবার", "মঙ্গলবার", "বুধবার", "বৃহস্পতিবার", "শুক্রবার", "শনিবার"];
const leap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
function bangla(date) {
  const y = date.getUTCFullYear();
  const startYear = date >= Date.UTC(y, 3, 14) ? y : y - 1;
  let day = Math.round((date - Date.UTC(startYear, 3, 14)) / 864e5);
  const lens = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, leap(startYear + 1) ? 30 : 29, 30];
  let m = 0;
  while (day >= lens[m]) { day -= lens[m]; m++; }
  return { d: day + 1, m, y: startYear - 593, season: SEASONS[Math.floor(m / 2)], wd: DAYS[date.getUTCDay()] };
}
const bdIn = $("[data-bd-in]");
if (bdIn) {
  const t = new Date();
  bdIn.value = [t.getFullYear(), String(t.getMonth() + 1).padStart(2, "0"), String(t.getDate()).padStart(2, "0")].join("-");
  const run = () => {
    if (!bdIn.value) return;
    const [Y, M, D] = bdIn.value.split("-").map(Number);
    const b = bangla(new Date(Date.UTC(Y, M - 1, D)));
    $("[data-bd-out]").textContent = `${toBn(b.d)} ${MONTHS[b.m]} ${toBn(b.y)}`;
    $("[data-bd-sub]").textContent = `${b.wd} · ${b.season}কাল · ${toBn(b.y)} বঙ্গাব্দ`;
  };
  bdIn.addEventListener("input", run);
  run();
}

/* ---- digits ---- */
const dgIn = $("[data-dg-in]");
if (dgIn) {
  const out = {};
  const run = () => {
    const v = dgIn.value;
    out.bn = toBn(v);
    out.en = toEn(v);
    const n = Number(toEn(v).replace(/[,\s]/g, ""));
    out.lakh = Number.isFinite(n) && v.trim() !== ""
      ? new Intl.NumberFormat("bn-BD", { maximumFractionDigits: 6 }).format(n)
      : "–";
    for (const k in out) $(`[data-dg="${k}"]`).textContent = out[k];
  };
  dgIn.addEventListener("input", run);
  run();
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-copy-out]");
    if (!b) return;
    navigator.clipboard?.writeText(out[b.dataset.copyOut]);
    b.classList.add("ok");
    setTimeout(() => b.classList.remove("ok"), 900);
  });
}

/* ---- word counter ---- */
const wcIn = $("[data-wc-in]");
if (wcIn) {
  const seg = "Segmenter" in Intl ? new Intl.Segmenter("bn", { granularity: "grapheme" }) : null;
  const wseg = "Segmenter" in Intl ? new Intl.Segmenter("bn", { granularity: "word" }) : null;
  const run = () => {
    const t = wcIn.value;
    const words = wseg ? [...wseg.segment(t)].filter((s) => s.isWordLike).length : (t.trim().match(/\S+/g) || []).length;
    const set = (k, v) => ($(`[data-wc="${k}"]`).textContent = num(v));
    set("words", words);
    set("graphemes", seg ? [...seg.segment(t.replace(/\s/g, ""))].length : t.replace(/\s/g, "").length);
    set("chars", [...t].length);
    set("sentences", (t.match(/[^।?!.\n]+[।?!.]+/g) || []).length || (t.trim() ? 1 : 0));
    set("read", Math.max(t.trim() ? 1 : 0, Math.round(words / 200)));
  };
  wcIn.addEventListener("input", run);
  run();
}

/* ---- unicode inspector ---- */
const ucIn = $("[data-uc-in]");
if (ucIn) {
  const names = { 0x09cd: "হসন্ত / virama", 0x200c: "ZWNJ", 0x200d: "ZWJ", 0x09bc: "নুক্তা / nukta", 0x0981: "চন্দ্রবিন্দু", 0x0982: "অনুস্বার", 0x0983: "বিসর্গ" };
  const seg = "Segmenter" in Intl ? new Intl.Segmenter("bn", { granularity: "grapheme" }) : null;
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const run = () => {
    const parts = seg ? [...seg.segment(ucIn.value)].map((s) => s.segment) : [...ucIn.value];
    $("[data-uc-out]").innerHTML = parts.filter((g) => g.trim()).map((g) =>
      `<div class="uc-g"><b>${esc(g)}</b><ul>${[...g].map((c) => {
        const cp = c.codePointAt(0);
        const hex = "U+" + cp.toString(16).toUpperCase().padStart(4, "0");
        const show = names[cp] ? `<em>${names[cp]}</em>` : esc(c);
        return `<li><code>${hex}</code><span>${show}</span></li>`;
      }).join("")}</ul></div>`).join("");
  };
  ucIn.addEventListener("input", run);
  run();
}
