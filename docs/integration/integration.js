/* The Integration Hermald: a browser for the 2020 School Integration Inventory.
 * Plain JavaScript, no libraries. Data comes from data.js (built by scripts/clean_integration.py).
 * This page shares nothing with the enrollment page except the stylesheet.
 */
(function () {
  "use strict";
  var D = null, ROWS = [], C = {}, state = null, ALL_STATES = [];
  var $ = function (id) { return document.getElementById(id); };
  var SVGNS = "http://www.w3.org/2000/svg";
  var FONT = "Libre Franklin, system-ui, -apple-system, Segoe UI, sans-serif";
  var PAGE = 50;
  var KIND_KEYS = ["has_court_order", "has_voluntary_agreement", "crdc_self_report", "has_policy"];
  var KIND_SHORT = ["Court order", "Voluntary agreement", "CRDC self-report", "Integration policy"];
  var KIND_PHRASE = ["under open federal court orders", "under active voluntary agreements",
    "that reported a desegregation order or plan to the CRDC", "with voluntary integration policies"];
  var WHEN = {
    court: { key: "court_order_year", flag: "has_court_order", label: "Open federal court orders, by year placed" },
    vol: { key: "voluntary_agreement_year", flag: "has_voluntary_agreement", label: "Active voluntary agreements, by year resolved" },
    policy: { key: "policy_year", flag: "has_policy", label: "Voluntary integration policies, by year started" }
  };
  var DEMO = [["pct_black", "Black"], ["pct_hispanic", "Hispanic"], ["pct_white", "White"], ["pct_asian", "Asian"],
    ["pct_american_indian", "American Indian"], ["pct_pacific_islander", "Pacific Islander"], ["pct_two_or_more", "Two or more races"],
    ["pct_frl", "Free or reduced lunch"], ["pct_ell", "English learners"], ["pct_iep", "Students with IEPs"]];
  var STATE_NAMES = { AL: "Alabama", AR: "Arkansas", AZ: "Arizona", CA: "California", CO: "Colorado", CT: "Connecticut", DC: "District of Columbia", DE: "Delaware", FL: "Florida", GA: "Georgia", HI: "Hawaii", IA: "Iowa", ID: "Idaho", IL: "Illinois", IN: "Indiana", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", MA: "Massachusetts", MD: "Maryland", ME: "Maine", MI: "Michigan", MN: "Minnesota", MO: "Missouri", MS: "Mississippi", MT: "Montana", NC: "North Carolina", ND: "North Dakota", NE: "Nebraska", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NV: "Nevada", NY: "New York", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VA: "Virginia", VT: "Vermont", WA: "Washington", WI: "Wisconsin", WV: "West Virginia", WY: "Wyoming" };

  // ---------- data ----------
  function init(d) {
    D = d;
    ROWS = d.rows.map(function (a) { var o = {}; d.cols.forEach(function (c, i) { o[c] = a[i]; }); return o; });
    var s = {}; ROWS.forEach(function (r) { s[r.state] = 1; });
    ALL_STATES = Object.keys(s).sort();
  }
  function defaults() { return { states: [], kinds: [1, 1, 1, 1], strategy: "", type: "", locale: "", q: "", when: "court", sort: "name", dir: 1, page: 0 }; }
  function encode() {
    var d = defaults(), p = [];
    if (state.states.length) p.push("st=" + state.states.join(","));
    if (state.kinds.join("") !== "1111") p.push("k=" + state.kinds.join(""));
    ["strategy", "type", "locale", "when", "sort"].forEach(function (k) { if (state[k] !== d[k]) p.push(k + "=" + encodeURIComponent(state[k])); });
    if (state.q) p.push("q=" + encodeURIComponent(state.q));
    if (state.dir !== 1) p.push("dir=-1");
    return p.length ? "#" + p.join("&") : "#";
  }
  function decode(h) {
    var s = defaults();
    (h || "").replace(/^#/, "").split("&").forEach(function (kv) {
      var i = kv.indexOf("="); if (i < 0) return;
      var k = kv.slice(0, i), v = decodeURIComponent(kv.slice(i + 1));
      if (k === "st") s.states = v.split(",").filter(function (x) { return ALL_STATES.indexOf(x) >= 0; });
      else if (k === "k" && /^[01]{4}$/.test(v)) s.kinds = v.split("").map(Number);
      else if (k === "dir") s.dir = v === "-1" ? -1 : 1;
      else if (k in s && typeof s[k] === "string") s[k] = v;
    });
    if (!WHEN[s.when]) s.when = "court";
    return s;
  }
  function commit(keepPage) {
    if (!keepPage) state.page = 0;
    var h = encode();
    if (location.hash !== h && !(h === "#" && !location.hash)) history.replaceState(null, "", h === "#" ? location.pathname + location.search : h);
    render();
  }
  function filtered() {
    var q = state.q.trim().toLowerCase();
    return ROWS.filter(function (r) {
      if (state.states.length && state.states.indexOf(r.state) < 0) return false;
      if (!KIND_KEYS.some(function (k, i) { return state.kinds[i] && r[k]; })) return false;
      if (state.strategy && !r[state.strategy]) return false;
      if (state.type && r.type !== state.type) return false;
      if (state.locale && r.locale_group !== state.locale) return false;
      if (q && (r.name + " " + r.city + " " + r.state).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }
  function shownCategory(r) {
    for (var i = 0; i < 4; i++) if (state.kinds[i] && r[KIND_KEYS[i]]) return i;
    return -1;
  }

  // ---------- helpers ----------
  function h(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function el(tag, attrs, parent) { var e = document.createElementNS(SVGNS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
  function fmt(n) { return n === null || n === undefined ? "n/a" : Math.round(n).toLocaleString("en-US"); }
  function pct(v) { return v === null || v === undefined ? "n/a" : (Math.round(v * 10) / 10) + "%"; }
  function colors() {
    var cs = getComputedStyle(document.documentElement), g = function (n) { return cs.getPropertyValue(n).trim(); };
    C = { surface: g("--surface-1"), text: g("--text-primary"), text2: g("--text-secondary"), grid: g("--grid"), axis: g("--axis"), s: [] };
    for (var i = 1; i <= 8; i++) C.s.push(g("--series-" + i));
  }
  function niceMax(v) { if (v <= 0) return 1; var p = Math.pow(10, Math.floor(Math.log10(v))), f = v / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }
  function ticks(max) { var step = niceMax(max / 4); var t = []; for (var v = 0; v <= max + 1e-9; v += step) t.push(v); return t; }
  function stateName(s) { return STATE_NAMES[s] || s; }
  function plural(n, one, many) { return n === 1 ? one : many; }
  function joinNames(a) {
    if (a.length <= 1) return a.join("");
    if (a.length > 3) return a.slice(0, 3).join(", ") + " and " + (a.length - 3) + " more";
    return a.slice(0, -1).join(", ") + " and " + a[a.length - 1];
  }
  function tip(evt, title, lines) {
    var t = $("tooltip"); t.textContent = "";
    t.appendChild(h("div", "tt-title", title));
    lines.forEach(function (l) {
      var row = h("div", "row"), i = h("i"); i.style.background = l[0]; i.style.height = "10px"; i.style.width = "10px"; i.style.borderRadius = "2px";
      row.appendChild(i); row.appendChild(h("b", "", l[1])); row.appendChild(h("span", "", l[2])); t.appendChild(row);
    });
    t.hidden = false;
    var x = evt.clientX + 14, y = evt.clientY + 14, w = t.offsetWidth || 220, hh = t.offsetHeight || 80;
    if (x + w > window.innerWidth - 8) x = evt.clientX - w - 14;
    if (y + hh > window.innerHeight - 8) y = evt.clientY - hh - 14;
    t.style.left = x + "px"; t.style.top = y + "px";
  }
  function hideTip() { $("tooltip").hidden = true; }
  function legend(items) {
    var lg = h("div", "legend");
    items.forEach(function (it) { var s = h("span"), i = h("i", "box"); i.style.background = it[0]; s.appendChild(i); s.appendChild(document.createTextNode(it[1])); lg.appendChild(s); });
    return lg;
  }
  function card(title, subtitle) {
    var c = h("section", "card"); c.appendChild(h("h2", "", title)); if (subtitle) c.appendChild(h("p", "subtitle", subtitle)); return c;
  }
  function svgFor(c, W, H, label) {
    var svg = el("svg", { viewBox: "0 0 " + W + " " + H, width: W, height: H, class: "chart-svg", role: "img", "aria-label": label });
    svg.addEventListener("mouseleave", hideTip);
    c.appendChild(svg); return svg;
  }
  // a bar with a 4px rounded data end and a square base
  function barPath(x0, y, x1, hgt, horizontal) {
    if (horizontal) {
      var w = x1 - x0, r = Math.min(4, w / 2, hgt / 2);
      return "M" + x0 + "," + y + "H" + (x1 - r) + "Q" + x1 + "," + y + " " + x1 + "," + (y + r) + "V" + (y + hgt - r) + "Q" + x1 + "," + (y + hgt) + " " + (x1 - r) + "," + (y + hgt) + "H" + x0 + "Z";
    }
    // vertical: x0=left, y=top, x1=width, hgt=baseline
    var r2 = Math.min(4, x1 / 2, (hgt - y) / 2);
    return "M" + x0 + "," + hgt + "V" + (y + r2) + "Q" + x0 + "," + y + " " + (x0 + r2) + "," + y + "H" + (x0 + x1 - r2) + "Q" + (x0 + x1) + "," + y + " " + (x0 + x1) + "," + (y + r2) + "V" + hgt + "Z";
  }
  function width(box) { return Math.max(320, Math.min(1150, (box.clientWidth || 900) - 4)); }

  // ---------- charts ----------
  function chartWhere(rows, box) {
    var byLocale = state.states.length === 1;
    var groups = {};
    rows.forEach(function (r) {
      var g = byLocale ? (r.locale_group || "Locale not listed") : r.state;
      var c = shownCategory(r); if (c < 0) return;
      if (!groups[g]) groups[g] = [0, 0, 0, 0];
      groups[g][c]++;
    });
    var keys = Object.keys(groups).sort(function (a, b) { var d = sum(groups[b]) - sum(groups[a]); return d || a.localeCompare(b); });
    var more = 0, maxBars = 20;
    if (keys.length > maxBars) { more = keys.length - maxBars; keys = keys.slice(0, maxBars); }
    var c = card(byLocale ? "Where they are in " + stateName(state.states[0]) : "Where they are",
      byLocale ? "Places by kind of community, colored by what applies" : "Places by state, colored by what applies" + (more ? ". The " + maxBars + " states with the most; " + more + " more are in the table." : ""));
    var cats = [0, 1, 2, 3].filter(function (i) { return state.kinds[i]; });
    if (cats.length > 1) c.appendChild(legend(cats.map(function (i) { return [C.s[i], D.categories[i]]; })));
    if (!keys.length) { c.appendChild(h("p", "warn", "Nothing matches these filters.")); box.appendChild(c); return; }
    var W = width(box), labelW = byLocale ? 150 : 140, bh = 18, gap = 8, top = 6, H = top + keys.length * (bh + gap) + 28;
    var x0 = labelW, x1 = W - 40, max = niceMax(Math.max.apply(null, keys.map(function (k) { return sum(groups[k]); })));
    var sx = function (v) { return x0 + (x1 - x0) * v / max; };
    var svg = svgFor(c, W, H, c.firstChild.textContent);
    ticks(max).forEach(function (t) {
      el("line", { x1: sx(t), x2: sx(t), y1: top - 2, y2: H - 24, stroke: t ? C.grid : C.axis, "stroke-width": 1 }, svg);
      var tx = el("text", { x: sx(t), y: H - 8, "text-anchor": "middle", "font-size": 12, fill: C.text2, "font-family": FONT }, svg); tx.textContent = fmt(t);
    });
    keys.forEach(function (k, i) {
      var y = top + i * (bh + gap), g = groups[k], acc = 0, total = sum(g);
      var lt = el("text", { x: x0 - 10, y: y + bh / 2 + 4, "text-anchor": "end", "font-size": 12, fill: C.text, "font-family": FONT }, svg);
      lt.textContent = byLocale ? k : stateName(k);
      var segs = cats.filter(function (ci) { return g[ci] > 0; });
      segs.forEach(function (ci, j) {
        var a = sx(acc), b = sx(acc + g[ci]); acc += g[ci];
        var last = j === segs.length - 1, left = a + (j ? 1 : 0), right = b - (last ? 0 : 1);
        if (right - left < 0.5) return;
        el(last ? "path" : "rect", last ? { d: barPath(left, y, right, bh, true), fill: C.s[ci] } : { x: left, y: y, width: right - left, height: bh, fill: C.s[ci] }, svg);
      });
      var vt = el("text", { x: sx(total) + 6, y: y + bh / 2 + 4, "font-size": 11, fill: C.text, "font-family": FONT, style: "font-variant-numeric: tabular-nums" }, svg); vt.textContent = total;
      var hit = el("rect", { x: 0, y: y - gap / 2, width: W, height: bh + gap, fill: "transparent" }, svg);
      hit.addEventListener("mousemove", function (e) {
        tip(e, byLocale ? k : stateName(k), cats.filter(function (ci) { return g[ci]; }).map(function (ci) { return [C.s[ci], g[ci], D.categories[ci]]; }).concat([["transparent", total, "in all"]]));
      });
    });
    box.appendChild(c);
  }
  function sum(a) { return a.reduce(function (s, v) { return s + v; }, 0); }

  function chartWhen(rows, box) {
    var w = WHEN[state.when], counts = {}, unknown = 0, n = 0;
    rows.forEach(function (r) {
      if (!r[w.flag]) return; n++;
      var y = r[w.key]; if (!y) { unknown++; return; }
      counts[y] = (counts[y] || 0) + 1;
    });
    var c = card("When it started", w.label + (state.when === "court" ? ". These are orders still open in 2020, counted by the year a court first placed them." : state.when === "vol" ? ". These are agreements still active in 2020." : ". The year each district says its policy began."));
    var seg = h("div", "seg"); seg.setAttribute("role", "radiogroup"); seg.setAttribute("aria-label", "Which date");
    [["court", "Court orders"], ["vol", "Voluntary agreements"], ["policy", "Integration policies"]].forEach(function (o) {
      var b = h("button", "", o[1]); b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", state.when === o[0]);
      b.addEventListener("click", function () { state.when = o[0]; commit(true); }); seg.appendChild(b);
    });
    var bar = h("div", "card-tools"); bar.appendChild(seg); c.appendChild(bar);
    var years = Object.keys(counts).map(Number).sort(function (a, b) { return a - b; });
    if (!years.length) { c.appendChild(h("p", "warn", n ? "None of these have a year listed." : "Nothing in these filters has this kind of record.")); box.appendChild(c); return; }
    var lo = Math.floor(years[0] / 5) * 5, hi = Math.max(years[years.length - 1], lo + 4);
    var W = width(box), H = 240, m = { l: 40, r: 12, t: 10, b: 28 }, nY = hi - lo + 1;
    var bw = (W - m.l - m.r) / nY, barW = Math.max(1, Math.min(24, bw - 2));
    var max = niceMax(Math.max.apply(null, years.map(function (y) { return counts[y]; })));
    var sy = function (v) { return H - m.b - (H - m.t - m.b) * v / max; };
    var svg = svgFor(c, W, H, w.label);
    ticks(max).forEach(function (t) {
      el("line", { x1: m.l, x2: W - m.r, y1: sy(t), y2: sy(t), stroke: t ? C.grid : C.axis, "stroke-width": 1 }, svg);
      var tx = el("text", { x: m.l - 8, y: sy(t) + 4, "text-anchor": "end", "font-size": 12, fill: C.text2, "font-family": FONT }, svg); tx.textContent = t;
    });
    var step = nY > 40 ? 10 : nY > 15 ? 5 : nY > 8 ? 2 : 1;
    for (var y = lo; y <= hi; y++) {
      var cx = m.l + (y - lo) * bw + bw / 2;
      if ((y - lo) % step === 0) { var t = el("text", { x: cx, y: H - 8, "text-anchor": "middle", "font-size": 12, fill: C.text2, "font-family": FONT }, svg); t.textContent = y; }
      if (!counts[y]) continue;
      el("path", { d: barPath(cx - barW / 2, sy(counts[y]), barW, sy(0)), fill: C.s[0] }, svg);
      (function (yy, xx) {
        var hit = el("rect", { x: xx - bw / 2, y: m.t, width: bw, height: H - m.t - m.b, fill: "transparent" }, svg);
        hit.addEventListener("mousemove", function (e) { tip(e, String(yy), [[C.s[0], counts[yy], plural(counts[yy], "place", "places")]]); });
      })(y, cx);
    }
    if (unknown) c.appendChild(h("p", "subtitle", unknown + " more " + plural(unknown, "has", "have") + " no year listed."));
    box.appendChild(c);
  }

  function weighted(rows) {
    return DEMO.map(function (d) {
      var num = 0, den = 0;
      rows.forEach(function (r) { if (r[d[0]] !== null && r[d[0]] !== undefined && r.students) { num += r[d[0]] * r.students; den += r.students; } });
      return den ? num / den : null;
    });
  }
  function chartWho(rows, box) {
    var all = weighted(ROWS), sel = weighted(rows), same = rows.length === ROWS.length;
    var c = card("Who's enrolled", "Share of students, weighted by enrollment, from NCES 2018-19 figures in the inventory" + (same ? "" : ". Your selection next to all 907 places."));
    var series = same ? [[all, "All 907 places", C.s[0]]] : [[sel, "Your selection (" + rows.length + ")", C.s[0]], [all, "All 907 places", C.s[1]]];
    if (series.length > 1) c.appendChild(legend(series.map(function (s) { return [s[2], s[1]]; })));
    var W = width(box), labelW = 150, bh = 12, inner = 2, gapG = 12, top = 6;
    var gh = series.length * bh + (series.length - 1) * inner;
    var H = top + DEMO.length * (gh + gapG) + 26, x0 = labelW, x1 = W - 52;
    var maxV = 0; series.forEach(function (s) { s[0].forEach(function (v) { if (v > maxV) maxV = v; }); });
    var max = Math.min(100, niceMax(maxV || 1)), sx = function (v) { return x0 + (x1 - x0) * v / max; };
    var svg = svgFor(c, W, H, "Who's enrolled");
    ticks(max).forEach(function (t) {
      el("line", { x1: sx(t), x2: sx(t), y1: top - 2, y2: H - 22, stroke: t ? C.grid : C.axis, "stroke-width": 1 }, svg);
      var tx = el("text", { x: sx(t), y: H - 6, "text-anchor": "middle", "font-size": 12, fill: C.text2, "font-family": FONT }, svg); tx.textContent = t + "%";
    });
    DEMO.forEach(function (d, i) {
      var y = top + i * (gh + gapG);
      var lt = el("text", { x: x0 - 10, y: y + gh / 2 + 4, "text-anchor": "end", "font-size": 12, fill: C.text, "font-family": FONT }, svg); lt.textContent = d[1];
      series.forEach(function (s, j) {
        var v = s[0][i], yy = y + j * (bh + inner);
        if (v === null) return;
        if (sx(v) - x0 >= 1) el("path", { d: barPath(x0, yy, sx(v), bh, true), fill: s[2] }, svg);
        var vt = el("text", { x: sx(v) + 5, y: yy + bh - 2, "font-size": 11, fill: C.text, "font-family": FONT, style: "font-variant-numeric: tabular-nums" }, svg); vt.textContent = pct(v);
      });
      var hit = el("rect", { x: 0, y: y - gapG / 2, width: W, height: gh + gapG, fill: "transparent" }, svg);
      hit.addEventListener("mousemove", function (e) { tip(e, d[1], series.map(function (s) { return [s[2], pct(s[0][i]), s[1]]; })); });
    });
    box.appendChild(c);
  }

  // ---------- table ----------
  var COLS = [
    ["name", "Name", "text"], ["state", "State", "text"], ["type", "Type", "text"], ["_kinds", "What applies", "text"],
    ["students", "Students", "num"], ["pct_frl", "% FRL", "num"], ["pct_black", "% Black", "num"], ["pct_hispanic", "% Hispanic", "num"], ["pct_white", "% White", "num"]
  ];
  function kindsText(r) { return KIND_KEYS.map(function (k, i) { return r[k] ? KIND_SHORT[i] : null; }).filter(Boolean).join(", "); }
  function sorted(rows) {
    var k = state.sort, dir = state.dir, col = COLS.filter(function (c) { return c[0] === k; })[0] || COLS[0];
    return rows.slice().sort(function (a, b) {
      var va = k === "_kinds" ? kindsText(a) : a[k], vb = k === "_kinds" ? kindsText(b) : b[k];
      if (col[2] === "num") {
        if (va === null || va === undefined) return 1; if (vb === null || vb === undefined) return -1;
        return (va - vb) * dir || a.name.localeCompare(b.name);
      }
      return String(va).localeCompare(String(vb)) * dir || a.name.localeCompare(b.name);
    });
  }
  function linkify(text, parent) {
    var re = /(https?:\/\/[^\s"<>)]+[^\s"<>).,;])/g, last = 0, m;
    while ((m = re.exec(text))) {
      parent.appendChild(document.createTextNode(text.slice(last, m.index)));
      var a = h("a", "", m[1]); a.href = m[1]; a.target = "_blank"; a.rel = "noopener noreferrer"; parent.appendChild(a);
      last = m.index + m[1].length;
    }
    parent.appendChild(document.createTextNode(text.slice(last)));
  }
  function detail(r) {
    var d = h("div", "detail-box");
    var p = function (label, text, link) {
      if (!text) return; var q = h("p"); q.appendChild(h("b", "", label + ": "));
      if (link) linkify(String(text), q); else q.appendChild(document.createTextNode(text)); d.appendChild(q);
    };
    p("What the inventory says", r.description);
    if (r.has_court_order) p("Open federal court order", r.court_order_year ? "Placed " + r.court_order_year + (r.court_order_note.length > 12 ? " (" + r.court_order_note.replace(/^Yes - /, "") + ")" : "") : "Year not available");
    if (r.has_voluntary_agreement) p("Active voluntary agreement", r.voluntary_agreement_date ? "Resolved " + r.voluntary_agreement_date : "Date not listed");
    if (r.crdc_self_report) p("Civil Rights Data Collection", "Reported being covered by a desegregation order or plan in 2015-16");
    if (r.has_policy) {
      var st = D.strategies.filter(function (s) { return r[s[0]]; }).map(function (s) { return s[1]; });
      if (r.strategy_other) st.push(r.strategy_other);
      p("How", st.join(", ") || "Not listed");
      p("Started", r.policy_year_note || "Not listed");
      p("Diversity factors", r.diversity_factors);
    }
    p("Schools", r.schools === null ? null : fmt(r.schools));
    p("Kind of community", r.locale);
    p("Website", r.website, true);
    p("Source for the legal record", r.legal_source, true);
    p("Source for the policy", r.policy_source, true);
    return d;
  }
  function table(rows, box) {
    var c = card("The list", rows.length + " " + plural(rows.length, "place", "places") + ". Tap a name for the details and sources.");
    var wrap = h("div", "tablewrap"), t = h("table", "inv-table"), thead = h("thead"), tr = h("tr");
    COLS.forEach(function (col) {
      var th = h("th"); th.scope = "col";
      var b = h("button", "sort", col[1] + (state.sort === col[0] ? (state.dir === 1 ? " ▲" : " ▼") : "")); b.type = "button";
      if (state.sort === col[0]) th.setAttribute("aria-sort", state.dir === 1 ? "ascending" : "descending");
      b.addEventListener("click", function () { if (state.sort === col[0]) state.dir = -state.dir; else { state.sort = col[0]; state.dir = col[2] === "num" ? -1 : 1; } commit(); });
      th.appendChild(b); tr.appendChild(th);
    });
    thead.appendChild(tr); t.appendChild(thead);
    var tb = h("tbody"), list = sorted(rows), pages = Math.max(1, Math.ceil(list.length / PAGE));
    if (state.page >= pages) state.page = pages - 1;
    list.slice(state.page * PAGE, state.page * PAGE + PAGE).forEach(function (r) {
      var row = h("tr", "inv-row");
      COLS.forEach(function (col, i) {
        var td = h("td");
        if (i === 0) {
          var b = h("button", "rowbtn", r.name); b.type = "button"; b.setAttribute("aria-expanded", "false");
          b.addEventListener("click", function () {
            var open = b.getAttribute("aria-expanded") === "true";
            b.setAttribute("aria-expanded", String(!open));
            if (open) { if (row.nextSibling && row.nextSibling.className === "inv-detail") tb.removeChild(row.nextSibling); return; }
            var dr = h("tr", "inv-detail"), dd = h("td"); dd.colSpan = COLS.length; dd.appendChild(detail(r)); dr.appendChild(dd);
            tb.insertBefore(dr, row.nextSibling);
          });
          td.appendChild(b); td.appendChild(h("span", "sub", r.city));
        } else if (col[0] === "_kinds") td.textContent = kindsText(r);
        else if (col[0] === "students") td.textContent = fmt(r.students);
        else if (col[2] === "num") td.textContent = pct(r[col[0]]);
        else td.textContent = r[col[0]];
        row.appendChild(td);
      });
      tb.appendChild(row);
    });
    t.appendChild(tb); wrap.appendChild(t); c.appendChild(wrap);
    if (pages > 1) {
      var pg = h("div", "card-tools pager");
      var prev = h("button", "", "Previous"); prev.type = "button"; prev.disabled = state.page === 0;
      prev.addEventListener("click", function () { state.page--; render(); });
      var next = h("button", "", "Next"); next.type = "button"; next.disabled = state.page >= pages - 1;
      next.addEventListener("click", function () { state.page++; render(); });
      pg.appendChild(prev); pg.appendChild(h("span", "", "Page " + (state.page + 1) + " of " + pages)); pg.appendChild(next);
      c.appendChild(pg);
    }
    box.appendChild(c);
  }

  // ---------- lead ----------
  function lead(rows) {
    var head = $("lead-headline"), lede = $("lead-lede"), kick = $("lead-kicker");
    lede.textContent = "";
    var states = {}; rows.forEach(function (r) { states[r.state] = 1; });
    var ns = Object.keys(states).length;
    var noun = state.type === "Charter" ? plural(rows.length, "charter", "charters") : state.type === "District" ? plural(rows.length, "district", "districts") : plural(rows.length, "district or charter", "districts and charters");
    var where = state.states.length ? "in " + joinNames(state.states.map(stateName)) : "across " + ns + " " + plural(ns, "state", "states");
    var on = [0, 1, 2, 3].filter(function (i) { return state.kinds[i]; });
    var what = on.length === 1 ? " " + KIND_PHRASE[on[0]] : "";
    kick.textContent = state.states.length || on.length < 4 || state.strategy || state.type || state.locale || state.q ? "Your selection" : "The whole inventory";
    head.textContent = fmt(rows.length) + " " + noun + " " + where + what;
    if (!rows.length) { lede.appendChild(h("p", "", "Nothing matches. Loosen a filter below.")); return; }
    var counts = KIND_KEYS.map(function (k) { return rows.filter(function (r) { return r[k]; }).length; });
    var parts = [];
    [0, 1, 2, 3].forEach(function (i) { if (state.kinds[i] && counts[i]) parts.push(fmt(counts[i]) + " " + ["under an open federal court order", "under an active voluntary agreement", "reported a plan to the CRDC", "with a voluntary integration policy"][i]); });
    if (parts.length > 1) lede.appendChild(h("p", "", "Of these, " + parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1] + ". Some fall under more than one."));
    var students = sum(rows.map(function (r) { return r.students || 0; }));
    lede.appendChild(h("p", "", "Together they enrolled about " + fmt(students) + " students in 2018-19."));
    var court = rows.filter(function (r) { return r.has_court_order && r.court_order_year; }).map(function (r) { return r.court_order_year; });
    if (state.kinds[0] && court.length) {
      court.sort(function (a, b) { return a - b; });
      var med = court[Math.floor(court.length / 2)];
      lede.appendChild(h("p", "", court.length === 1 ? "The one court order with a year listed was placed in " + court[0] + "." : court[0] === court[court.length - 1] ? "All " + court.length + " court orders with a year listed were placed in " + court[0] + "." : "The court orders with a year listed were placed between " + court[0] + " and " + court[court.length - 1] + ", and half of them in " + med + " or earlier."));
    }
  }

  // ---------- controls ----------
  function setupControls() {
    var sel = $("state-add");
    ALL_STATES.forEach(function (s) { var o = h("option", "", stateName(s)); o.value = s; sel.appendChild(o); });
    sel.addEventListener("change", function () { if (sel.value && state.states.indexOf(sel.value) < 0) state.states.push(sel.value); sel.value = ""; commit(); });
    var kb = $("kind-boxes");
    D.categories.forEach(function (lab, i) {
      var l = h("label", "kind"), cb = h("input"); cb.type = "checkbox"; cb.id = "kind-" + i;
      cb.addEventListener("change", function () { state.kinds[i] = cb.checked ? 1 : 0; commit(); });
      var key = h("i", "box"); key.dataset.slot = i;
      l.appendChild(cb); l.appendChild(key); l.appendChild(document.createTextNode(lab)); kb.appendChild(l);
    });
    var strat = $("strategy");
    D.strategies.forEach(function (s) { var o = h("option", "", s[1]); o.value = s[0]; strat.appendChild(o); });
    strat.addEventListener("change", function () { state.strategy = strat.value; commit(); });
    $("type").addEventListener("change", function () { state.type = $("type").value; commit(); });
    $("locale").addEventListener("change", function () { state.locale = $("locale").value; commit(); });
    var qt; $("search").addEventListener("input", function () { clearTimeout(qt); qt = setTimeout(function () { state.q = $("search").value; commit(); }, 200); });
    $("reset").addEventListener("click", function () { state = defaults(); commit(); });
    $("dl-csv").addEventListener("click", downloadCsv);
    $("copy-link").addEventListener("click", function () {
      if (navigator.clipboard && location.protocol !== "file:") navigator.clipboard.writeText(location.href).then(function () { msg("Link copied. It opens this exact view."); }, function () { msg(location.href); });
      else msg("Bookmark this page to keep this view.");
    });
    window.addEventListener("hashchange", function () { state = decode(location.hash); render(); });
    var rt; window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(render, 150); });
    if (window.matchMedia) window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", render);
  }
  function msg(t) { $("action-msg").textContent = t; }
  function renderControls() {
    var chips = $("state-chips"); chips.textContent = "";
    if (!state.states.length) chips.appendChild(h("span", "hint", "All states"));
    state.states.forEach(function (s) {
      var ch = h("span", "chip"); ch.appendChild(document.createTextNode(stateName(s)));
      var x = h("button", "", "×"); x.type = "button"; x.setAttribute("aria-label", "Remove " + stateName(s));
      x.addEventListener("click", function () { state.states = state.states.filter(function (v) { return v !== s; }); commit(); });
      ch.appendChild(x); chips.appendChild(ch);
    });
    state.kinds.forEach(function (on, i) { $("kind-" + i).checked = !!on; });
    document.querySelectorAll("#kind-boxes i.box").forEach(function (i) { i.style.background = C.s[+i.dataset.slot]; });
    $("strategy").value = state.strategy; $("type").value = state.type; $("locale").value = state.locale;
    if ($("search").value !== state.q) $("search").value = state.q;
    $("strategy-note").hidden = !state.strategy;
  }
  function render() {
    colors(); hideTip();
    renderControls();
    var rows = filtered();
    lead(rows);
    var box = $("charts"); box.textContent = "";
    var grid = h("div", "charts multi"); box.appendChild(grid);
    chartWhere(rows, grid);
    chartWhen(rows, grid);
    chartWho(rows, box);
    table(rows, box);
  }
  function csvCell(v) { v = v === null || v === undefined ? "" : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function downloadCsv() {
    var rows = sorted(filtered()), cols = D.cols;
    var lines = [cols.join(",")].concat(rows.map(function (r) { return cols.map(function (c) { var v = r[c]; if (v === 1 && /^(has_|crdc|strategy_|factor_)/.test(c) && c !== "strategy_other") v = "yes"; else if (v === 0 && /^(has_|crdc|strategy_|factor_)/.test(c) && c !== "strategy_other") v = "no"; return csvCell(v); }).join(","); }));
    var blob = new Blob([lines.join("\n")], { type: "text/csv" }), a = h("a"); a.href = URL.createObjectURL(blob); a.download = "integration_inventory_selection.csv";
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    msg("Downloaded " + rows.length + " rows.");
  }

  window.INV = {
    init: init,
    start: function () {
      if (!D) { $("charts").textContent = "The data file didn't load. Keep data.js next to index.html."; return; }
      state = decode(location.hash);
      colors(); setupControls(); render();
    }
  };
})();
