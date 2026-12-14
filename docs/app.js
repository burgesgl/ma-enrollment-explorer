/* Massachusetts Enrollment Explorer
 * Plain JavaScript, no libraries, no server. Works from GitHub Pages or straight off your disk.
 * Data comes from data/index.js (state, districts, collaboratives, and the list of every place)
 * and data/schools/<district code>.js (schools, loaded when you pick one).
 */
(function () {
  "use strict";

  var META = null;            // measures, years, orgs
  var ORG = {};               // code -> {code,name,type,dist,distName,first,last}
  var RAW = {};               // code -> packed string
  var DATA = {};              // code -> {year: [values]}
  var MI = {};                // measure key -> index
  var MEAS = {};              // measure key -> measure meta
  var LOADED = {};            // school file dist code -> Promise
  var MAX_PLACES = 8, MAX_MEASURES = 16, MAX_SERIES = 8;
  var INCOME = { LI_CNT: 1, LI_PCT: 1, ECD_CNT: 1, ECD_PCT: 1 };
  var TYPE_ORDER = { District: 0, Collaborative: 1, School: 2, State: 3 };

  var state = null;
  var $ = function (id) { return document.getElementById(id); };
  var SVGNS = "http://www.w3.org/2000/svg";
  var FONT = "Libre Franklin, system-ui, -apple-system, Segoe UI, sans-serif";
  var HEADFONT = "Playfair Display, Georgia, Times New Roman, serif";

  // ---------- data ----------
  function init(meta) {
    META = meta;
    meta.measures.forEach(function (m, i) { MI[m.key] = i; MEAS[m.key] = m; });
    meta.orgs.forEach(function (o) {
      ORG[o[0]] = { code: o[0], name: o[1], type: o[2], dist: o[3], distName: o[4], first: o[5], last: o[6] };
    });
  }
  function load(obj) { for (var k in obj) RAW[k] = obj[k]; }
  function rows(code) {
    if (DATA[code]) return DATA[code];
    var s = RAW[code];
    if (!s) return null;
    var out = {};
    s.split(";").forEach(function (r) {
      var p = r.split("|");
      out[+p[0]] = p.slice(1).map(function (v) { return v === "" ? null : +v; });
    });
    DATA[code] = out;
    return out;
  }
  function val(code, year, key) {
    var r = rows(code);
    if (!r || !r[year]) return null;
    var v = r[year][MI[key]];
    return v === undefined ? null : v;
  }
  function need(code) {
    var o = ORG[code];
    if (!o || RAW[code]) return Promise.resolve();
    if (o.type !== "School") return Promise.resolve();
    var d = o.dist;
    if (!LOADED[d]) {
      LOADED[d] = new Promise(function (res, rej) {
        var s = document.createElement("script");
        s.src = "data/schools/" + d + ".js";
        s.onload = res;
        s.onerror = function () { delete LOADED[d]; rej(new Error("Couldn't load school data for " + o.distName)); };
        document.head.appendChild(s);
      });
    }
    return LOADED[d];
  }

  // ---------- state ----------
  function defaults() {
    var ys = META.years;
    return {
      places: [{ c: "02810000", s: 1 }, { c: "01370000", s: 2 }, { c: "00610000", s: 3 }].filter(function (p) { return ORG[p.c]; }),
      measures: [{ k: "TOTAL_CNT", s: 1 }],
      view: "trend", style: "line", ystyle: "grouped", mode: "value",
      from: Math.max(ys[0], ys[ys.length - 1] - 20), to: ys[ys.length - 1], year: ys[ys.length - 1]
    };
  }
  function encode() {
    var q = [
      "p=" + state.places.map(function (p) { return p.c + "." + p.s; }).join(","),
      "m=" + state.measures.map(function (m) { return m.k + "." + (m.s || 0); }).join(","),
      "v=" + state.view, "s=" + state.style, "ys=" + state.ystyle, "mode=" + state.mode,
      "f=" + state.from, "t=" + state.to, "y=" + state.year
    ];
    return "#" + q.join("&");
  }
  function decode(hash) {
    var st = defaults();
    if (!hash || hash.length < 3) return st;
    var q = {};
    hash.replace(/^#/, "").split("&").forEach(function (kv) {
      var i = kv.indexOf("=");
      if (i > 0) q[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1));
    });
    var ys = META.years, yr = function (v, d) { v = +v; return ys.indexOf(v) >= 0 ? v : d; };
    if (q.p !== undefined) {
      st.places = [];
      q.p.split(",").forEach(function (t) {
        var a = t.split("."); if (ORG[a[0]] && st.places.length < MAX_PLACES && !st.places.some(function (p) { return p.c === a[0]; }))
          st.places.push({ c: a[0], s: Math.min(8, Math.max(1, +a[1] || 1)) });
      });
      fixSlots(st.places);
    }
    if (q.m !== undefined) {
      st.measures = [];
      q.m.split(",").forEach(function (t) {
        var a = t.split("."); if (MEAS[a[0]] && st.measures.length < MAX_MEASURES && !st.measures.some(function (m) { return m.k === a[0]; }))
          st.measures.push({ k: a[0], s: +a[1] || 0 });
      });
      fixSlots(st.measures, true);
    }
    if (q.v === "trend" || q.v === "year") st.view = q.v;
    if (q.s === "line" || q.s === "bar") st.style = q.s;
    if (q.ys === "grouped" || q.ys === "stacked") st.ystyle = q.ys;
    if (q.mode === "value" || q.mode === "change") st.mode = q.mode;
    st.from = yr(q.f, st.from); st.to = yr(q.t, st.to); st.year = yr(q.y, st.year);
    if (st.from > st.to) { var x = st.from; st.from = st.to; st.to = x; }
    return st;
  }
  // Colors follow the thing, not its position: each place/measure keeps its slot until removed.
  function fixSlots(list, allowNone) {
    var used = {};
    list.forEach(function (it) {
      if (it.s >= 1 && it.s <= 8 && !used[it.s]) used[it.s] = 1; else it.s = 0;
    });
    list.forEach(function (it) {
      if (!it.s) {
        for (var s = 1; s <= 8; s++) if (!used[s]) { it.s = s; used[s] = 1; break; }
      }
      if (!it.s && !allowNone) it.s = 1;
    });
  }
  function freeSlot(list) {
    for (var s = 1; s <= 8; s++) if (!list.some(function (it) { return it.s === s; })) return s;
    return 0;
  }
  function commit() {
    var h = encode();
    if (location.hash !== h) history.replaceState(null, "", h);
    render();
  }

  // ---------- formatting ----------
  function fmtCount(v) { return Math.round(v).toLocaleString("en-US"); }
  function fmtVal(v, unit) {
    if (v === null || v === undefined || isNaN(v)) return "no data";
    if (unit === "count") return fmtCount(v);
    if (unit === "pct") return (Math.round(v * 10) / 10).toFixed(1) + "%";
    if (unit === "chg") return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1) + "%";
    if (unit === "pts") return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1) + " pts";
    return String(v);
  }
  function fmtTick(v, unit, maxAbs) {
    if (unit === "count") {
      if (maxAbs >= 10000) {
        if (Math.abs(v) >= 1e6) return (v / 1e6).toFixed(v % 1e6 ? 1 : 0) + "M";
        if (Math.abs(v) >= 1000) return (v / 1000) + "K";
      }
      return v.toLocaleString("en-US");
    }
    if (unit === "pct") return v + "%";
    if (unit === "chg") return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v) + "%";
    if (unit === "pts") return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v);
    return String(v);
  }
  function syLabel(y) { return (y - 1) + "-" + String(y).slice(2); }
  function placeName(code) { var o = ORG[code]; return o ? o.name : code; }
  function placeTag(code) {
    var o = ORG[code]; if (!o) return "";
    if (o.type === "School") return "school, " + o.distName;
    return o.type.toLowerCase();
  }
  function measLabel(k) {
    var m = MEAS[k];
    var dup = META.measures.filter(function (x) { return x.label === m.label; }).length > 1;
    return dup ? m.label + (m.unit === "pct" ? " (%)" : " (count)") : m.label;
  }
  function niceStep(span, target) {
    var raw = span / Math.max(1, target), p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  }
  function niceDomain(lo, hi, target) {
    if (lo === hi) { hi = lo + 1; }
    var step = niceStep(hi - lo, target);
    var a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step;
    var ticks = [];
    for (var t = a; t <= b + step / 2; t += step) ticks.push(Math.round(t * 1e6) / 1e6);
    return { lo: a, hi: b, ticks: ticks };
  }
  function colors() {
    var cs = getComputedStyle(document.documentElement), g = function (n) { return cs.getPropertyValue(n).trim(); };
    var c = { surface: g("--surface-1"), text: g("--text-primary"), text2: g("--text-secondary"), grid: g("--grid"), axis: g("--axis"), series: [] };
    for (var i = 1; i <= 8; i++) c.series[i] = g("--series-" + i);
    return c;
  }
  function el(tag, attrs, parent) {
    var e = document.createElementNS(SVGNS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function textW(s, size) { return s.length * (size || 12) * 0.56; }
  function h(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }

  // ---------- tooltip ----------
  function showTip(x, y, title, list) {
    var t = $("tooltip");
    t.textContent = "";
    t.appendChild(h("div", "tt-title", title));
    list.forEach(function (r) {
      var row = h("div", "row");
      var k = h("i"); k.style.background = r.color; row.appendChild(k);
      var b = h("b", "", r.value); row.appendChild(b);
      row.appendChild(h("span", "", r.label));
      if (r.emph) row.style.fontWeight = "600";
      t.appendChild(row);
    });
    t.hidden = false;
    var w = t.offsetWidth, ht = t.offsetHeight;
    var left = x + 16, top = y - ht / 2;
    if (left + w > window.innerWidth - 8) left = x - w - 16;
    top = Math.max(8, Math.min(window.innerHeight - ht - 8, top));
    t.style.left = left + "px"; t.style.top = top + "px";
  }
  function hideTip() { $("tooltip").hidden = true; }

  // ---------- chart specs ----------
  // A spec: {title, subtitle, unit, kind:'line'|'bar'|'hbar'|'stack', xs:[...], series:[{id,label,color,values:[]}], refs:[...]}
  function buildSpecs() {
    var C = colors();
    var places = state.places.map(function (p) { return p.c; });
    var specs = [], warns = [];
    if (!places.length || !state.measures.length) return { specs: specs, warns: warns };
    var groups = [["count", "Students"], ["pct", "Percent of students"]];
    groups.forEach(function (g) {
      var ms = state.measures.filter(function (m) { return MEAS[m.k].unit === g[0]; });
      if (!ms.length) return;
      if (state.view === "trend") trendSpecs(ms, g, places, C, specs, warns);
      else yearSpecs(ms, g, places, C, specs, warns);
    });
    return { specs: specs, warns: warns };
  }
  function seriesValues(code, key, years) {
    var vs = years.map(function (y) { return val(code, y, key); });
    if (state.mode === "change") {
      // income measures restart at DESE's definition breaks, so change is never measured across them
      var seg = function (y) { return INCOME[key] ? (y >= 2022 ? 2 : y >= 2015 ? 1 : 0) : 0; };
      var bases = {};
      vs.forEach(function (v, i) { var s = seg(years[i]); if (v !== null && bases[s] === undefined) bases[s] = v; });
      vs = vs.map(function (v, i) {
        var base = bases[seg(years[i])];
        if (v === null || base === undefined) return null;
        if (MEAS[key].unit === "pct") return v - base;
        return base === 0 ? null : (v / base - 1) * 100;
      });
    }
    return vs;
  }
  function trendSpecs(ms, g, places, C, specs, warns) {
    var years = META.years.filter(function (y) { return y >= state.from && y <= state.to; });
    var unit = state.mode === "change" ? (g[0] === "pct" ? "pts" : "chg") : g[0];
    var yTitle = state.mode === "change"
      ? (g[0] === "pct" ? "Percentage-point change since " + state.from : "Percent change since " + state.from)
      : g[1];
    if (state.mode === "change" && incomeRefs(ms, years).length) yTitle += ", restarting where DESE changed the income measure";
    var colored = ms.filter(function (m) { return m.s; });
    if (places.length > 1 && ms.length > 1 || places.length === 1) {
      if (colored.length < ms.length) warns.push("Charts over time show at most 8 lines, so " + ms.filter(function (m) { return !m.s; }).map(function (m) { return measLabel(m.k); }).join(", ") + " " + (ms.length - colored.length > 1 ? "aren't" : "isn't") + " drawn. Remove a measure, or switch to One year to see them all.");
      var facet = places.length > 1;
      places.forEach(function (code) {
        specs.push({
          title: placeName(code) + (facet ? "" : ""),
          subtitle: yTitle + (facet ? "" : ", " + placeTag(code)),
          unit: unit, kind: state.style === "bar" ? "bar" : "line", xs: years, facet: facet,
          series: colored.map(function (m) {
            return { id: code + "|" + m.k, label: measLabel(m.k), color: C.series[m.s], values: seriesValues(code, m.k, years), place: code, measure: m.k };
          }),
          refs: incomeRefs(ms, years)
        });
      });
      if (facet) {
        var grp = specs.filter(function (s) { return s.facet && s.unit === unit; });
        grp.forEach(function (s) { s.shared = grp; });
      }
    } else {
      var m = ms[0];
      specs.push({
        title: measLabel(m.k), subtitle: yTitle, unit: unit, kind: state.style === "bar" ? "bar" : "line", xs: years,
        series: state.places.map(function (p) {
          return { id: p.c + "|" + m.k, label: placeName(p.c), color: C.series[p.s], values: seriesValues(p.c, m.k, years), place: p.c, measure: m.k };
        }),
        refs: incomeRefs(ms, years)
      });
    }
  }
  function incomeRefs(ms, years) {
    if (!ms.some(function (m) { return INCOME[m.k]; })) return [];
    var out = [];
    if (years[0] <= 2014 && years[years.length - 1] >= 2015) out.push({ x: 2014.5, label: "Measure changed, 2015" });
    if (years[0] <= 2021 && years[years.length - 1] >= 2022) out.push({ x: 2021.5, label: "Measure changed, 2022" });
    return out;
  }
  function yearSpecs(ms, g, places, C, specs, warns) {
    var y = state.year;
    if (state.ystyle === "stacked") {
      var colored = ms.filter(function (m) { return m.s; });
      if (colored.length < ms.length) warns.push("Stacked bars show at most 8 parts; the rest aren't drawn.");
      specs.push({
        title: g[0] === "pct" ? "Share of students, " + syLabel(y) : "Students, " + syLabel(y),
        subtitle: "Each bar is one place; parts are the measures you picked" + (g[0] === "pct" ? ". Percents are DESE's, so a bar may not reach exactly 100%." : "."),
        unit: g[0], kind: "stack", xs: places.map(placeName), codes: places,
        series: colored.map(function (m) {
          return { id: m.k, label: measLabel(m.k), color: C.series[m.s], values: places.map(function (c) { return val(c, y, m.k); }), measure: m.k };
        })
      });
    } else {
      specs.push({
        title: (g[0] === "pct" ? "Percent of students, " : "Students, ") + syLabel(y),
        subtitle: places.length > 1 ? "Bars for each measure, one per place" : placeName(places[0]) + ", " + placeTag(places[0]),
        unit: g[0], kind: "hbar", xs: ms.map(function (m) { return measLabel(m.k); }), keys: ms.map(function (m) { return m.k; }),
        series: state.places.map(function (p) {
          return { id: p.c, label: placeName(p.c), color: C.series[p.s], values: ms.map(function (m) { return val(p.c, y, m.k); }), place: p.c };
        })
      });
    }
  }

  // ---------- drawing ----------
  function drawCard(spec, container) {
    var card = h("section", "card");
    card.appendChild(h("h2", "", spec.title));
    if (spec.subtitle) card.appendChild(h("p", "subtitle", spec.subtitle));
    var multi = spec.series.length >= 2;
    if (multi) {
      var lg = h("div", "legend");
      spec.series.forEach(function (s) {
        var it = h("span"), i = h("i", spec.kind === "line" ? "" : "box");
        i.style.background = s.color; it.appendChild(i); it.appendChild(document.createTextNode(s.label)); lg.appendChild(it);
      });
      card.appendChild(lg);
    }
    container.appendChild(card);
    var width = Math.max(280, card.clientWidth - 32);
    var svg;
    if (spec.kind === "line") svg = drawLine(spec, width);
    else if (spec.kind === "bar") svg = drawBars(spec, width);
    else if (spec.kind === "hbar") svg = drawHBars(spec, width);
    else svg = drawStack(spec, width);
    if (svg.warn) card.appendChild(h("p", "warn", svg.warn));
    card.appendChild(svg.node);
    // tools: table + image
    var tools = h("div", "card-tools");
    var det = h("details");
    det.appendChild(h("summary", "", "Show the numbers"));
    var wrap = h("div", "tablewrap"); wrap.appendChild(tableFor(spec)); det.appendChild(wrap);
    var png = h("button", "", "Save chart as PNG"); png.type = "button";
    png.addEventListener("click", function () { savePng(spec, svg.node, card); });
    tools.appendChild(png);
    card.appendChild(tools);
    card.appendChild(det);
    return card;
  }

  function anyValue(spec) { return spec.series.some(function (s) { return s.values.some(function (v) { return v !== null; }); }); }

  function yDomain(spec) {
    var list = spec.shared || [spec], lo = Infinity, hi = -Infinity;
    list.forEach(function (sp) { sp.series.forEach(function (s) { s.values.forEach(function (v) { if (v !== null) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }); }); });
    if (lo === Infinity) { lo = 0; hi = 1; }
    if (spec.unit === "count" || spec.unit === "pct") lo = Math.min(0, lo);
    lo = Math.min(lo, 0); hi = Math.max(hi, 0);
    if (spec.unit === "pct" && hi > 90) hi = Math.max(hi, 100);
    return niceDomain(lo, hi, 5);
  }

  function axesY(g, d, x0, x1, y, unit, C) {
    var maxAbs = Math.max(Math.abs(d.lo), Math.abs(d.hi));
    d.ticks.forEach(function (t) {
      var yy = Math.round(y(t)) + 0.5;
      el("line", { x1: x0, x2: x1, y1: yy, y2: yy, stroke: t === 0 ? C.axis : C.grid, "stroke-width": 1 }, g);
      var tx = el("text", { x: x0 - 8, y: yy + 4, "text-anchor": "end", "font-size": 12, fill: C.text2, "font-family": FONT, style: "font-variant-numeric: tabular-nums" }, g);
      tx.textContent = fmtTick(t, unit, maxAbs);
    });
  }
  function xYearTicks(g, xs, x, yBase, C, plotW) {
    var per = plotW / Math.max(1, xs.length - 1 || 1), step = 1;
    [1, 2, 5, 10].some(function (s) { step = s; return per * s >= 42; });
    xs.forEach(function (yr) {
      if ((yr % step) !== 0 && yr !== xs[0] && yr !== xs[xs.length - 1]) return;
      if (yr !== xs[xs.length - 1] && (xs[xs.length - 1] - yr) < step && (yr % step) === 0 && step > 1 && (x(xs[xs.length - 1]) - x(yr)) < 40) return;
      if (yr === xs[0] && (yr % step) !== 0 && xs.length > 1 && (x(Math.ceil(yr / step) * step) - x(yr)) < 40) return;
      var t = el("text", { x: x(yr), y: yBase + 18, "text-anchor": "middle", "font-size": 12, fill: C.text2, "font-family": FONT }, g);
      t.textContent = yr;
    });
  }
  function refLines(g, spec, x, top, bottom, C) {
    (spec.refs || []).forEach(function (r) {
      if (r.x < spec.xs[0] || r.x > spec.xs[spec.xs.length - 1]) return;
      var xx = x(r.x);
      el("line", { x1: xx, x2: xx, y1: top, y2: bottom, stroke: C.text2, "stroke-width": 1.5, "stroke-dasharray": "6 4" }, g);
      var t = el("text", { x: xx + 4, y: top + 10, "font-size": 11, fill: C.text2, "font-family": FONT }, g);
      t.textContent = r.label;
    });
  }

  function drawLine(spec, W) {
    var C = colors();
    var H = spec.facet ? 220 : 300;
    var labels = spec.series.length >= 1 && spec.series.length <= 4 && W >= 520;
    var labW = 0;
    if (labels) spec.series.forEach(function (s) { labW = Math.max(labW, Math.min(170, textW(s.label, 12))); });
    var m = { l: 56, r: labels ? labW + 22 : 16, t: 18, b: 30 };
    var pw = W - m.l - m.r, ph = H - m.t - m.b;
    var xs = spec.xs, d = yDomain(spec);
    var x = function (v) { return xs.length === 1 ? m.l + pw / 2 : m.l + (v - xs[0]) / (xs[xs.length - 1] - xs[0]) * pw; };
    var y = function (v) { return m.t + (d.hi - v) / (d.hi - d.lo) * ph; };
    var svg = el("svg", { viewBox: "0 0 " + W + " " + H, width: W, height: H, class: "chart-svg", role: "img", tabindex: 0,
      "aria-label": spec.title + ". " + spec.subtitle + ". Line chart, " + xs[0] + " to " + xs[xs.length - 1] + ". Use the arrow keys to read values, or open Show the numbers." });
    var g = el("g", {}, svg);
    axesY(g, d, m.l, m.l + pw, y, spec.unit, C);
    xYearTicks(g, xs, x, m.t + ph, C, pw);
    refLines(g, spec, x, m.t, m.t + ph, C);
    if (!anyValue(spec)) {
      var nt = el("text", { x: m.l + pw / 2, y: m.t + ph / 2, "text-anchor": "middle", "font-size": 13, fill: C.text2, "font-family": FONT }, g);
      nt.textContent = "No data for these years";
    }
    var ends = [];
    spec.series.forEach(function (s) {
      var dstr = "", pen = false;
      s.values.forEach(function (v, i) {
        if (v === null) { pen = false; return; }
        var isolated = (i === 0 || s.values[i - 1] === null) && (i === s.values.length - 1 || s.values[i + 1] === null);
        if (isolated) el("circle", { cx: x(xs[i]), cy: y(v), r: 3, fill: s.color }, g);
        dstr += (pen ? "L" : "M") + x(xs[i]).toFixed(1) + "," + y(v).toFixed(1);
        pen = true;
      });
      el("path", { d: dstr, fill: "none", stroke: s.color, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }, g);
      for (var i = s.values.length - 1; i >= 0; i--) if (s.values[i] !== null) {
        el("circle", { cx: x(xs[i]), cy: y(s.values[i]), r: 4, fill: s.color, stroke: C.surface, "stroke-width": 2 }, g);
        ends.push({ s: s, x: x(xs[i]), y: y(s.values[i]), v: s.values[i] });
        break;
      }
    });
    // direct labels at line ends, only when they sit well apart
    if (labels && ends.length) {
      var sorted = ends.slice().sort(function (a, b) { return a.y - b.y; }), apart = true;
      for (var k = 1; k < sorted.length; k++) if (sorted[k].y - sorted[k - 1].y < 16) apart = false;
      if (apart) ends.forEach(function (e) {
        var t = el("text", { x: m.l + pw + 10, y: e.y + 4, "font-size": 12, fill: C.text, "font-family": FONT }, g);
        var name = e.s.label.length > 26 ? e.s.label.slice(0, 25) + "…" : e.s.label;
        t.textContent = name;
        if (e.x < m.l + pw - 1) el("line", { x1: e.x + 6, x2: m.l + pw + 6, y1: e.y, y2: e.y, stroke: C.grid, "stroke-width": 1 }, g);
      });
    }
    // crosshair + tooltip
    var hover = el("g", { "pointer-events": "none", visibility: "hidden" }, svg);
    var hl = el("line", { y1: m.t, y2: m.t + ph, stroke: C.axis, "stroke-width": 1 }, hover);
    var dots = spec.series.map(function (s) { return el("circle", { r: 4, fill: s.color, stroke: C.surface, "stroke-width": 2 }, hover); });
    var hit = el("rect", { x: m.l - 10, y: m.t, width: pw + 20, height: ph, fill: "transparent" }, svg);
    var cur = xs.length - 1;
    function show(i, cx, cy) {
      cur = i;
      var xx = x(xs[i]);
      hover.setAttribute("visibility", "visible");
      hl.setAttribute("x1", xx); hl.setAttribute("x2", xx);
      var list = [];
      spec.series.forEach(function (s, j) {
        var v = s.values[i];
        if (v === null) { dots[j].setAttribute("visibility", "hidden"); }
        else { dots[j].setAttribute("visibility", "visible"); dots[j].setAttribute("cx", xx); dots[j].setAttribute("cy", y(v)); }
        list.push({ color: s.color, value: fmtVal(v, spec.unit), label: s.label, v: v === null ? -Infinity : v });
      });
      list.sort(function (a, b) { return b.v - a.v; });
      var box = svg.getBoundingClientRect(), sc = box.width / W;
      showTip(cx !== undefined ? cx : box.left + xx * sc, cy !== undefined ? cy : box.top + m.t * sc + 40, syLabel(xs[i]) + " school year", list);
    }
    function nearest(evt) {
      var box = svg.getBoundingClientRect(), px = (evt.clientX - box.left) * (W / box.width);
      var best = 0, bd = Infinity;
      xs.forEach(function (yr, i) { var dd = Math.abs(x(yr) - px); if (dd < bd) { bd = dd; best = i; } });
      return best;
    }
    hit.addEventListener("pointermove", function (e) { show(nearest(e), e.clientX, e.clientY); });
    hit.addEventListener("pointerleave", function () { hover.setAttribute("visibility", "hidden"); hideTip(); });
    svg.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        cur = Math.max(0, Math.min(xs.length - 1, cur + (e.key === "ArrowLeft" ? -1 : 1)));
        show(cur);
      } else if (e.key === "Escape") { hover.setAttribute("visibility", "hidden"); hideTip(); }
    });
    svg.addEventListener("focus", function () { show(cur); });
    svg.addEventListener("blur", function () { hover.setAttribute("visibility", "hidden"); hideTip(); });
    return { node: svg };
  }

  // rounded data end, square at the baseline
  function barPath(x0, y0, x1, y1, horizontal, r) {
    // vertical: base at y0 (baseline), end at y1; horizontal: base at x0, end at x1
    if (!horizontal) {
      var top = Math.min(y0, y1), bot = Math.max(y0, y1), w = x1 - x0, hgt = bot - top;
      r = Math.min(r, w / 2, hgt);
      if (y1 <= y0) return "M" + x0 + "," + bot + "V" + (top + r) + "Q" + x0 + "," + top + " " + (x0 + r) + "," + top + "H" + (x1 - r) + "Q" + x1 + "," + top + " " + x1 + "," + (top + r) + "V" + bot + "Z";
      return "M" + x0 + "," + top + "V" + (bot - r) + "Q" + x0 + "," + bot + " " + (x0 + r) + "," + bot + "H" + (x1 - r) + "Q" + x1 + "," + bot + " " + x1 + "," + (bot - r) + "V" + top + "Z";
    }
    var l = Math.min(x0, x1), rt = Math.max(x0, x1), hh = y1 - y0, ww = rt - l;
    r = Math.min(r, hh / 2, ww);
    if (x1 >= x0) return "M" + l + "," + y0 + "H" + (rt - r) + "Q" + rt + "," + y0 + " " + rt + "," + (y0 + r) + "V" + (y1 - r) + "Q" + rt + "," + y1 + " " + (rt - r) + "," + y1 + "H" + l + "Z";
    return "M" + rt + "," + y0 + "H" + (l + r) + "Q" + l + "," + y0 + " " + l + "," + (y0 + r) + "V" + (y1 - r) + "Q" + l + "," + y1 + " " + (l + r) + "," + y1 + "H" + rt + "Z";
  }

  function drawBars(spec, W) {
    var C = colors();
    var H = spec.facet ? 220 : 300;
    var m = { l: 56, r: 16, t: 18, b: 30 };
    var pw = W - m.l - m.r, ph = H - m.t - m.b, xs = spec.xs, n = spec.series.length;
    var band = pw / xs.length, gap = 2;
    var bw = Math.min(24, (band * 0.8 - gap * (n - 1)) / n);
    if (bw < 2) {
      var ln = drawLine(spec, W);
      ln.warn = "Too many years to draw as bars at this width, so this one is a line chart. Narrow the years to get bars.";
      return ln;
    }
    var d = yDomain(spec);
    var y = function (v) { return m.t + (d.hi - v) / (d.hi - d.lo) * ph; };
    var xc = function (yr) { return m.l + (xs.indexOf(Math.round(yr)) + 0.5) * band + (yr % 1 ? band / 2 : 0); };
    var xr = function (yr) { var i = xs.indexOf(Math.floor(yr)); return m.l + (i + 1) * band; };
    var svg = el("svg", { viewBox: "0 0 " + W + " " + H, width: W, height: H, class: "chart-svg", role: "img", tabindex: 0,
      "aria-label": spec.title + ". " + spec.subtitle + ". Column chart. Use the arrow keys to read values, or open Show the numbers." });
    var g = el("g", {}, svg);
    axesY(g, d, m.l, m.l + pw, y, spec.unit, C);
    xYearTicks(g, xs, xc, m.t + ph, C, pw);
    refLines(g, { refs: (spec.refs || []).map(function (r) { return { x: r.x, label: r.label }; }), xs: xs }, function (v) { return xr(v); }, m.t, m.t + ph, C);
    var groupW = n * bw + (n - 1) * gap, base = y(0);
    var marks = [];
    xs.forEach(function (yr, i) {
      var gx = m.l + i * band + (band - groupW) / 2;
      spec.series.forEach(function (s, j) {
        var v = s.values[i]; if (v === null) return;
        var x0 = gx + j * (bw + gap);
        var p = el("path", { d: barPath(x0, base, x0 + bw, y(v), false, 4), fill: s.color }, g);
        marks.push({ p: p, i: i });
      });
    });
    var hit = el("rect", { x: m.l, y: m.t, width: pw, height: ph, fill: "transparent" }, svg);
    var cur = xs.length - 1;
    function show(i, cx, cy) {
      cur = i;
      marks.forEach(function (mk) { mk.p.setAttribute("opacity", mk.i === i ? 1 : 0.45); });
      var list = spec.series.map(function (s) { var v = s.values[i]; return { color: s.color, value: fmtVal(v, spec.unit), label: s.label, v: v === null ? -Infinity : v }; });
      list.sort(function (a, b) { return b.v - a.v; });
      var box = svg.getBoundingClientRect(), sc = box.width / W;
      showTip(cx !== undefined ? cx : box.left + (m.l + (i + 0.5) * band) * sc, cy !== undefined ? cy : box.top + 60, syLabel(xs[i]) + " school year", list);
    }
    function clear() { marks.forEach(function (mk) { mk.p.setAttribute("opacity", 1); }); hideTip(); }
    hit.addEventListener("pointermove", function (e) {
      var box = svg.getBoundingClientRect(), px = (e.clientX - box.left) * (W / box.width);
      show(Math.max(0, Math.min(xs.length - 1, Math.floor((px - m.l) / band))), e.clientX, e.clientY);
    });
    hit.addEventListener("pointerleave", clear);
    svg.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); cur = Math.max(0, Math.min(xs.length - 1, cur + (e.key === "ArrowLeft" ? -1 : 1))); show(cur); }
      else if (e.key === "Escape") clear();
    });
    svg.addEventListener("focus", function () { show(cur); });
    svg.addEventListener("blur", clear);
    return { node: svg };
  }

  function drawHBars(spec, W) {
    var C = colors();
    var n = spec.series.length, cats = spec.xs;
    var bh = n > 1 ? 14 : 20, gap = 2, bandPad = 12;
    var catH = n * bh + (n - 1) * gap + bandPad;
    var labW = 0; cats.forEach(function (c) { labW = Math.max(labW, Math.min(230, textW(c, 12))); });
    var nBars = n * cats.length, valueLabels = nBars <= 40;
    var m = { l: labW + 14, r: valueLabels ? 64 : 16, t: 8, b: 28 };
    var H = m.t + m.b + catH * cats.length;
    var pw = W - m.l - m.r;
    var lo = 0, hi = 0;
    spec.series.forEach(function (s) { s.values.forEach(function (v) { if (v !== null) hi = Math.max(hi, v); }); });
    var d = niceDomain(lo, hi || 1, Math.max(3, Math.floor(pw / 90)));
    var x = function (v) { return m.l + (v - d.lo) / (d.hi - d.lo) * pw; };
    var svg = el("svg", { viewBox: "0 0 " + W + " " + H, width: W, height: H, class: "chart-svg", role: "img", tabindex: 0,
      "aria-label": spec.title + ". Bar chart. Open Show the numbers for every value." });
    var g = el("g", {}, svg), maxAbs = d.hi;
    d.ticks.forEach(function (t) {
      var xx = Math.round(x(t)) + 0.5;
      el("line", { x1: xx, x2: xx, y1: m.t, y2: H - m.b, stroke: t === 0 ? C.axis : C.grid, "stroke-width": 1 }, g);
      var tx = el("text", { x: xx, y: H - m.b + 18, "text-anchor": "middle", "font-size": 12, fill: C.text2, "font-family": FONT }, g);
      tx.textContent = fmtTick(t, spec.unit, maxAbs);
    });
    var marks = [];
    cats.forEach(function (c, ci) {
      var top = m.t + ci * catH + bandPad / 2;
      var lt = el("text", { x: m.l - 10, y: top + (catH - bandPad) / 2 + 4, "text-anchor": "end", "font-size": 12, fill: C.text, "font-family": FONT }, g);
      lt.textContent = c.length > 38 ? c.slice(0, 37) + "…" : c;
      spec.series.forEach(function (s, j) {
        var v = s.values[ci], yy = top + j * (bh + gap);
        if (v === null) {
          var nt = el("text", { x: m.l + 4, y: yy + bh / 2 + 4, "font-size": 11, fill: C.text2, "font-family": FONT }, g);
          nt.textContent = "no data"; return;
        }
        var p = el("path", { d: barPath(x(0), yy, Math.max(x(v), x(0) + 0.5), yy + bh, true, 4), fill: s.color, tabindex: -1 }, g);
        var hitR = el("rect", { x: m.l, y: yy - 1, width: pw, height: bh + 2, fill: "transparent" }, g);
        marks.push({ p: p, s: s, v: v, c: c });
        var tip = function (e) {
          marks.forEach(function (mk) { mk.p.setAttribute("opacity", mk.p === p ? 1 : 0.45); });
          showTip(e.clientX, e.clientY, c, [{ color: s.color, value: fmtVal(v, spec.unit), label: s.label }]);
        };
        hitR.addEventListener("pointermove", tip);
        hitR.addEventListener("pointerleave", function () { marks.forEach(function (mk) { mk.p.setAttribute("opacity", 1); }); hideTip(); });
        if (valueLabels) {
          var vt = el("text", { x: x(v) + 6, y: yy + bh / 2 + 4, "font-size": 11, fill: C.text, "font-family": FONT, style: "font-variant-numeric: tabular-nums" }, g);
          vt.textContent = fmtVal(v, spec.unit);
        }
      });
    });
    var cur = -1;
    svg.addEventListener("keydown", function (e) {
      if (!marks.length) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        cur = Math.max(0, Math.min(marks.length - 1, cur + (e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1)));
        var mk = marks[cur], b = mk.p.getBoundingClientRect();
        marks.forEach(function (o) { o.p.setAttribute("opacity", o === mk ? 1 : 0.45); });
        showTip(b.right, b.top + b.height / 2, mk.c, [{ color: mk.s.color, value: fmtVal(mk.v, spec.unit), label: mk.s.label }]);
      } else if (e.key === "Escape") { marks.forEach(function (o) { o.p.setAttribute("opacity", 1); }); hideTip(); }
    });
    svg.addEventListener("blur", function () { marks.forEach(function (o) { o.p.setAttribute("opacity", 1); }); hideTip(); });
    return { node: svg };
  }

  function drawStack(spec, W) {
    var C = colors();
    var rowsN = spec.xs.length, bh = 28, rowGap = 14;
    var labW = 0; spec.xs.forEach(function (c) { labW = Math.max(labW, Math.min(230, textW(c, 12))); });
    var m = { l: labW + 14, r: 16, t: 8, b: 28 };
    var H = m.t + m.b + rowsN * (bh + rowGap);
    var pw = W - m.l - m.r;
    var totals = spec.xs.map(function (_, i) { return spec.series.reduce(function (a, s) { return a + (s.values[i] || 0); }, 0); });
    var hi = Math.max.apply(null, totals.concat([1]));
    if (spec.unit === "pct") hi = Math.max(hi, 100);
    var d = niceDomain(0, hi, Math.max(3, Math.floor(pw / 90)));
    var x = function (v) { return m.l + v / d.hi * pw; };
    var svg = el("svg", { viewBox: "0 0 " + W + " " + H, width: W, height: H, class: "chart-svg", role: "img", tabindex: 0,
      "aria-label": spec.title + ". Stacked bar chart. Open Show the numbers for every value." });
    var g = el("g", {}, svg);
    d.ticks.forEach(function (t) {
      var xx = Math.round(x(t)) + 0.5;
      el("line", { x1: xx, x2: xx, y1: m.t, y2: H - m.b, stroke: t === 0 ? C.axis : C.grid, "stroke-width": 1 }, g);
      var tx = el("text", { x: xx, y: H - m.b + 18, "text-anchor": "middle", "font-size": 12, fill: C.text2, "font-family": FONT }, g);
      tx.textContent = fmtTick(t, spec.unit, d.hi);
    });
    var segs = [];
    spec.xs.forEach(function (name, i) {
      var top = m.t + i * (bh + rowGap) + rowGap / 2;
      var lt = el("text", { x: m.l - 10, y: top + bh / 2 + 4, "text-anchor": "end", "font-size": 12, fill: C.text, "font-family": FONT }, g);
      lt.textContent = name.length > 38 ? name.slice(0, 37) + "…" : name;
      var acc = 0, parts = spec.series.filter(function (s) { return s.values[i]; });
      if (!parts.length) {
        var nt = el("text", { x: m.l + 4, y: top + bh / 2 + 4, "font-size": 11, fill: C.text2, "font-family": FONT }, g);
        nt.textContent = "no data";
      }
      parts.forEach(function (s, k) {
        var v = s.values[i], x0 = x(acc), x1 = x(acc + v);
        acc += v;
        var gapL = k === 0 ? 0 : 1, gapR = k === parts.length - 1 ? 0 : 1;
        var w = Math.max(0.5, x1 - x0 - gapL - gapR);
        var rect = el("rect", { x: x0 + gapL, y: top, width: w, height: bh, rx: Math.min(4, w / 2), fill: s.color }, g);
        var label = fmtVal(v, spec.unit);
        if (w > textW(label, 11) + 10) {
          var dark = /c9a227|b8901f/i.test(s.color);
          var lt2 = el("text", { x: x0 + gapL + 6, y: top + bh / 2 + 4, "font-size": 11, fill: dark ? "#0b0b0b" : "#ffffff", "font-family": FONT, "pointer-events": "none" }, g);
          lt2.textContent = label;
        }
        segs.push({ r: rect, s: s, v: v, name: name, total: totals[i] });
        rect.addEventListener("pointermove", function (e) {
          segs.forEach(function (o) { o.r.setAttribute("opacity", o.r === rect ? 1 : 0.5); });
          showTip(e.clientX, e.clientY, name, [{ color: s.color, value: label, label: s.label }]);
        });
        rect.addEventListener("pointerleave", function () { segs.forEach(function (o) { o.r.setAttribute("opacity", 1); }); hideTip(); });
      });
    });
    var cur = -1;
    svg.addEventListener("keydown", function (e) {
      if (!segs.length) return;
      if (/Arrow/.test(e.key)) {
        e.preventDefault();
        cur = Math.max(0, Math.min(segs.length - 1, cur + (e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1)));
        var o = segs[cur], b = o.r.getBoundingClientRect();
        segs.forEach(function (q) { q.r.setAttribute("opacity", q === o ? 1 : 0.5); });
        showTip(b.left + b.width / 2, b.bottom + 30, o.name, [{ color: o.s.color, value: fmtVal(o.v, spec.unit), label: o.s.label }]);
      } else if (e.key === "Escape") { segs.forEach(function (q) { q.r.setAttribute("opacity", 1); }); hideTip(); }
    });
    svg.addEventListener("blur", function () { segs.forEach(function (q) { q.r.setAttribute("opacity", 1); }); hideTip(); });
    return { node: svg };
  }

  function tableFor(spec) {
    var t = h("table"), thead = h("thead"), tr = h("tr");
    var rowsHead = spec.kind === "line" || spec.kind === "bar" ? "School year" : spec.kind === "stack" ? "Place" : "Measure";
    tr.appendChild(h("th", "", rowsHead));
    spec.series.forEach(function (s) { tr.appendChild(h("th", "", s.label)); });
    thead.appendChild(tr); t.appendChild(thead);
    var tb = h("tbody");
    spec.xs.forEach(function (x, i) {
      var r = h("tr");
      r.appendChild(h("td", "", spec.kind === "line" || spec.kind === "bar" ? syLabel(x) : x));
      spec.series.forEach(function (s) { r.appendChild(h("td", "", s.values[i] === null ? "–" : fmtVal(s.values[i], spec.unit))); });
      tb.appendChild(r);
    });
    t.appendChild(tb);
    return t;
  }

  // ---------- exports ----------
  function csvCell(v) { v = v === null || v === undefined ? "" : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function downloadCsv() {
    var res = buildSpecs(), lines = [["chart", "school_year", "place_code", "place", "measure", "measure_label", "value", "unit"]];
    res.specs.forEach(function (sp) {
      var unitName = { count: "students", pct: "percent", chg: "percent change", pts: "percentage points" }[sp.unit];
      sp.series.forEach(function (s) {
        sp.xs.forEach(function (x, i) {
          var place = s.place || (sp.codes ? sp.codes[i] : "");
          var measure = s.measure || (sp.keys ? sp.keys[i] : "");
          var year = sp.kind === "line" || sp.kind === "bar" ? x : state.year;
          var v = s.values[i];
          lines.push([sp.title, year, place, placeName(place), measure, measure ? measLabel(measure) : "", v === null ? "" : Math.round(v * 1000) / 1000, unitName]);
        });
      });
    });
    var blob = new Blob([lines.map(function (r) { return r.map(csvCell).join(","); }).join("\n")], { type: "text/csv" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "ma-enrollment-chart-data.csv"; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    msg("Downloaded the numbers behind every chart on the page.");
  }
  function savePng(spec, svgNode, card) {
    var C = colors();
    var W = +svgNode.getAttribute("width"), Hh = +svgNode.getAttribute("height");
    var head = 52 + (spec.series.length >= 2 ? 22 * Math.ceil(spec.series.length / 3) : 0);
    var out = el("svg", { xmlns: SVGNS, width: W + 32, height: Hh + head + 40, viewBox: "0 0 " + (W + 32) + " " + (Hh + head + 40) });
    el("rect", { x: 0, y: 0, width: W + 32, height: Hh + head + 40, fill: C.surface }, out);
    var t = el("text", { x: 16, y: 28, "font-size": 20, "font-weight": 800, fill: C.text, "font-family": HEADFONT }, out); t.textContent = spec.title;
    var st = el("text", { x: 16, y: 46, "font-size": 13, fill: C.text2, "font-family": FONT }, out); st.textContent = spec.subtitle || "";
    if (spec.series.length >= 2) spec.series.forEach(function (s, i) {
      var col = i % 3, row = Math.floor(i / 3), lx = 16 + col * ((W) / 3), ly = 66 + row * 22;
      el("rect", { x: lx, y: ly - 6, width: 14, height: spec.kind === "line" ? 2 : 10, y2: 0, fill: s.color }, out);
      var lt = el("text", { x: lx + 20, y: ly + 3, "font-size": 12, fill: C.text2, "font-family": FONT }, out); lt.textContent = s.label;
    });
    var gWrap = el("g", { transform: "translate(16," + head + ")" }, out);
    Array.prototype.forEach.call(svgNode.childNodes, function (n) { gWrap.appendChild(n.cloneNode(true)); });
    var src = el("text", { x: 16, y: Hh + head + 28, "font-size": 11, fill: C.text2, "font-family": FONT }, out);
    src.textContent = "Source: Massachusetts DESE enrollment data. School years labeled by spring (2026 = 2025-26).";
    var xml = new XMLSerializer().serializeToString(out);
    var img = new Image(), scale = 2;
    img.onload = function () {
      var c = document.createElement("canvas"); c.width = (W + 32) * scale; c.height = (Hh + head + 40) * scale;
      var ctx = c.getContext("2d"); ctx.scale(scale, scale); ctx.drawImage(img, 0, 0);
      c.toBlob(function (b) {
        var a = document.createElement("a"); a.href = URL.createObjectURL(b);
        a.download = spec.title.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() + ".png"; a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
      });
    };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
  }
  function msg(s) { $("action-msg").textContent = s; setTimeout(function () { if ($("action-msg").textContent === s) $("action-msg").textContent = ""; }, 5000); }

  // ---------- notes ----------
  function notes() {
    var out = [], keys = state.measures.map(function (m) { return m.k; });
    var lo = state.view === "trend" ? state.from : state.year, hi = state.view === "trend" ? state.to : state.year;
    var seen = {};
    keys.forEach(function (k) {
      var n = MEAS[k].note;
      if (n && !seen[n]) { seen[n] = 1; out.push(MEAS[k].label + ": " + n); }
      var inRange = MEAS[k].ranges.some(function (r) { return r[1] >= lo && r[0] <= hi; });
      if (!inRange) out.push(measLabel(k) + " has no data in " + (lo === hi ? syLabel(lo) : lo + " to " + hi) + ".");
    });
    var grade = keys.some(function (k) { return MEAS[k].group === "Grade"; });
    if (grade && lo <= 2008 && hi >= 2007) out.push("In 2007 and 2008, DESE left a grade blank (instead of 0) when a place doesn't serve it, so those years can show as gaps.");
    if (grade && lo <= 2002) out.push("Before 2003 DESE didn't report special education beyond grade 12, so the grades don't add up to the total in those years.");
    var schools = state.places.some(function (p) { return ORG[p.c].type === "School"; });
    if (schools && keys.some(function (k) { return /^SWD/.test(k); }) && ((lo <= 1994 && hi >= 1994) || (lo <= 1999 && hi >= 1999)))
      out.push("Schools have no students-with-disabilities figures for 1994 and 1999, only districts and the state do.");
    if (lo <= 1993) out.push("1992 and 1993 only have English learner, first-language and low-income figures. Grade, race and gender data start in 1994.");
    state.places.forEach(function (p) {
      var o = ORG[p.c];
      if (o.last < META.years[META.years.length - 1]) out.push(o.name + " has no rows after " + syLabel(o.last) + " (closed, merged or renamed).");
    });
    var box = $("notes");
    box.textContent = "";
    out.forEach(function (s) { box.appendChild(h("p", "", s)); });
    box.hidden = !out.length;
  }

  // ---------- controls ----------
  function renderChips() {
    var C = colors();
    var pc = $("place-chips"); pc.textContent = "";
    state.places.forEach(function (p) {
      var chip = h("span", "chip"), key = h("i", "key"); key.style.background = C.series[p.s];
      chip.appendChild(key); chip.appendChild(document.createTextNode(placeName(p.c)));
      chip.appendChild(h("span", "tag", placeTag(p.c)));
      var x = h("button", "", "×"); x.type = "button"; x.setAttribute("aria-label", "Remove " + placeName(p.c));
      x.addEventListener("click", function () { state.places = state.places.filter(function (q) { return q !== p; }); commit(); });
      chip.appendChild(x); pc.appendChild(chip);
    });
    if (!state.places.length) pc.appendChild(h("span", "tag", "No places yet. Search above to add up to 8."));
    var mc = $("measure-chips"); mc.textContent = "";
    state.measures.forEach(function (m) {
      var chip = h("span", "chip"), key = h("i", "key" + (m.s ? "" : " none"));
      if (m.s) key.style.background = C.series[m.s];
      chip.appendChild(key); chip.appendChild(document.createTextNode(measLabel(m.k)));
      var x = h("button", "", "×"); x.type = "button"; x.setAttribute("aria-label", "Remove " + measLabel(m.k));
      x.addEventListener("click", function () {
        state.measures = state.measures.filter(function (q) { return q !== m; });
        fixSlots(state.measures, true);
        commit();
      });
      chip.appendChild(x); mc.appendChild(chip);
    });
    if (!state.measures.length) mc.appendChild(h("span", "tag", "No measures yet. Add one or pick a quick set."));
  }
  function renderControls() {
    document.querySelectorAll("[data-view]").forEach(function (b) { b.setAttribute("aria-checked", b.dataset.view === state.view ? "true" : "false"); });
    $("years-trend").hidden = state.view !== "trend";
    $("years-one").hidden = state.view !== "year";
    $("mode-block").hidden = state.view !== "trend";
    $("year-from").value = state.from; $("year-to").value = state.to; $("year-one").value = state.year; $("mode").value = state.mode;
    var seg = $("style-seg"); seg.textContent = "";
    var opts = state.view === "trend" ? [["line", "Lines"], ["bar", "Bars"]] : [["grouped", "Bars"], ["stacked", "Stacked"]];
    var cur = state.view === "trend" ? state.style : state.ystyle;
    opts.forEach(function (o) {
      var b = h("button", "", o[1]); b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", o[0] === cur ? "true" : "false");
      b.addEventListener("click", function () { if (state.view === "trend") state.style = o[0]; else state.ystyle = o[0]; commit(); });
      seg.appendChild(b);
    });
  }
  function setupControls() {
    var yf = $("year-from"), yt = $("year-to"), yo = $("year-one");
    META.years.forEach(function (y) {
      [yf, yt, yo].forEach(function (s) { var o = document.createElement("option"); o.value = y; o.textContent = y + " (" + syLabel(y) + ")"; s.appendChild(o); });
    });
    yf.addEventListener("change", function () { state.from = +yf.value; if (state.from > state.to) state.to = state.from; commit(); });
    yt.addEventListener("change", function () { state.to = +yt.value; if (state.to < state.from) state.from = state.to; commit(); });
    yo.addEventListener("change", function () { state.year = +yo.value; commit(); });
    $("mode").addEventListener("change", function () { state.mode = $("mode").value; commit(); });
    document.querySelectorAll("[data-view]").forEach(function (b) { b.addEventListener("click", function () { state.view = b.dataset.view; commit(); }); });

    // measures
    var ma = $("measure-add"), groups = {};
    META.measures.forEach(function (m) {
      if (!groups[m.group]) { groups[m.group] = document.createElement("optgroup"); groups[m.group].label = m.group; ma.appendChild(groups[m.group]); }
      var o = document.createElement("option"); o.value = m.key; o.textContent = measLabel(m.key); groups[m.group].appendChild(o);
    });
    ma.addEventListener("change", function () {
      var k = ma.value; ma.value = "";
      if (!k || state.measures.some(function (m) { return m.k === k; })) return;
      if (state.measures.length >= MAX_MEASURES) { msg("You can pick up to " + MAX_MEASURES + " measures."); return; }
      state.measures.push({ k: k, s: freeSlot(state.measures) });
      commit();
    });
    var PRESETS = {
      total: { m: ["TOTAL_CNT"] },
      race: { m: ["AIAN_PCT", "AS_PCT", "BAA_PCT", "HL_PCT", "MNHL_PCT", "NHPI_PCT", "WH_PCT"], view: "year", ystyle: "stacked" },
      gender: { m: ["FE_PCT", "MA_PCT", "NB_PCT"] },
      grades: { m: ["PK_CNT", "K_CNT", "G1_CNT", "G2_CNT", "G3_CNT", "G4_CNT", "G5_CNT", "G6_CNT", "G7_CNT", "G8_CNT", "G9_CNT", "G10_CNT", "G11_CNT", "G12_CNT", "SP_CNT"], view: "year", ystyle: "grouped" },
      pops: { m: ["EL_PCT", "FLNE_PCT", "HN_PCT", "SWD_PCT"] },
      income: { m: ["LI_PCT", "ECD_PCT"], view: "trend" }
    };
    $("preset").addEventListener("change", function () {
      var p = PRESETS[$("preset").value]; $("preset").value = "";
      if (!p) return;
      state.measures = p.m.map(function (k, i) { return { k: k, s: i < 8 ? i + 1 : 0 }; });
      if (p.view) state.view = p.view;
      if (p.ystyle) state.ystyle = p.ystyle;
      if (p.m[0] === "LI_PCT") { state.from = Math.min(state.from, 2010); state.mode = "value"; }
      commit();
    });

    // place search
    var inp = $("place-search"), list = $("place-results"), typeSel = $("place-type"), active = -1, hits = [];
    var IDX = META.orgs.map(function (o) {
      return { code: o[0], hay: (o[1] + " " + (o[2] === "School" ? o[4] : "") + " " + o[0]).toLowerCase(), name: o[1].toLowerCase() };
    });
    function search() {
      var q = inp.value.trim().toLowerCase(), t = typeSel.value;
      list.textContent = ""; active = -1;
      if (!q && !t) { list.hidden = true; return; }
      var toks = q.split(/\s+/).filter(Boolean);
      hits = IDX.filter(function (r) {
        if (t && ORG[r.code].type !== t) return false;
        return toks.every(function (k) { return r.hay.indexOf(k) >= 0; });
      }).map(function (r) {
        var o = ORG[r.code], score = !q ? 3 : r.name === q ? 0 : r.name.indexOf(q) === 0 ? 1 : (" " + r.name).indexOf(" " + toks[0]) >= 0 ? 2 : 3;
        return { r: r, o: o, score: score * 10 + TYPE_ORDER[o.type] + (o.last < META.years[META.years.length - 1] ? 5 : 0) };
      }).sort(function (a, b) { return a.score - b.score || a.o.name.localeCompare(b.o.name); }).slice(0, 40);
      if (!hits.length) { var li = h("li", "empty", "Nothing matches. Try part of the name or the 8-digit code."); list.appendChild(li); }
      hits.forEach(function (x, i) {
        var li = h("li"); li.setAttribute("role", "option"); li.id = "opt-" + i;
        li.appendChild(h("span", "", x.o.name));
        var meta = x.o.type === "School" ? "School · " + x.o.distName : x.o.type;
        if (x.o.last < META.years[META.years.length - 1]) meta += " · through " + x.o.last;
        li.appendChild(h("span", "meta", meta));
        li.addEventListener("mousedown", function (e) { e.preventDefault(); pick(x.o.code); });
        list.appendChild(li);
      });
      list.hidden = false;
    }
    function pick(code) {
      list.hidden = true; inp.value = "";
      if (state.places.some(function (p) { return p.c === code; })) return;
      if (state.places.length >= MAX_PLACES) { msg("Charts compare up to 8 places. Remove one to add another."); return; }
      state.places.push({ c: code, s: freeSlot(state.places) || 1 });
      commit();
    }
    function move(d) {
      var items = list.querySelectorAll("li[role=option]"); if (!items.length) return;
      if (active >= 0) items[active].setAttribute("aria-selected", "false");
      active = (active + d + items.length) % items.length;
      items[active].setAttribute("aria-selected", "true"); items[active].scrollIntoView({ block: "nearest" });
      inp.setAttribute("aria-activedescendant", items[active].id);
    }
    inp.addEventListener("input", search);
    inp.addEventListener("focus", function () { if (inp.value || typeSel.value) search(); });
    typeSel.addEventListener("change", function () { search(); inp.focus(); });
    inp.addEventListener("blur", function () { setTimeout(function () { list.hidden = true; }, 150); });
    inp.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
      else if (e.key === "Enter") { e.preventDefault(); if (hits.length) pick(hits[Math.max(0, active)].o.code); }
      else if (e.key === "Escape") { list.hidden = true; }
    });

    $("dl-csv").addEventListener("click", downloadCsv);
    $("copy-link").addEventListener("click", function () {
      var url = location.href;
      if (navigator.clipboard && location.protocol !== "file:") navigator.clipboard.writeText(url).then(function () { msg("Link copied. It opens this exact view."); }, function () { msg(url); });
      else msg("Bookmark this page to keep this view.");
    });
    window.addEventListener("hashchange", function () { state = decode(location.hash); render(); });
    var rt; window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(render, 150); });
    if (window.matchMedia) window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", render);
  }


  // ---------- the lead: headline and lede written from the current view ----------
  function joinNames(names) {
    if (names.length <= 1) return names.join("");
    if (names.length === 2) return names[0] + " and " + names[1];
    if (names.length > 3) return names.slice(0, 3).join(", ") + " and " + (names.length - 3) + " more";
    return names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
  }
  function crossesIncomeBreak(key, a, b) {
    if (!INCOME[key]) return false;
    return (a <= 2014 && b >= 2015) || (a <= 2021 && b >= 2022);
  }
  function changeWords(key, a, va, b, vb) {
    var unit = MEAS[key].unit;
    if (unit === "pct") {
      var d = vb - va;
      if (Math.abs(d) < 0.05) return "about the same as in " + syLabel(a);
      return (d > 0 ? "up " : "down ") + Math.abs(d).toFixed(1) + " points from " + fmtVal(va, "pct") + " in " + syLabel(a);
    }
    if (!va) return "";
    var p = (vb / va - 1) * 100;
    if (Math.abs(p) < 0.05) return "about the same as in " + syLabel(a);
    return (p > 0 ? "up " : "down ") + Math.abs(p).toFixed(1) + "% from " + fmtCount(va) + " in " + syLabel(a);
  }
  function lead() {
    var kick = $("lead-kicker"), head = $("lead-headline"), lede = $("lead-lede");
    if (!kick) return;
    lede.textContent = "";
    if (!state.places.length || !state.measures.length) {
      kick.textContent = "Today's lead";
      head.textContent = "Enrollment, place by place";
      lede.appendChild(h("p", "", "Pick a place and a measure below to start."));
      return;
    }
    var names = state.places.map(function (p) { return placeName(p.c); });
    var mlabels = state.measures.map(function (m) { return measLabel(m.k); });
    // one place: a line per measure; several places: a line per place for the first measure
    var pairs = [];
    if (state.places.length === 1) state.measures.slice(0, 5).forEach(function (m) { pairs.push([state.places[0].c, m.k, measLabel(m.k)]); });
    else state.places.slice(0, 4).forEach(function (p) { pairs.push([p.c, state.measures[0].k, placeName(p.c)]); });
    var hl = joinNames(mlabels) + " in " + joinNames(names);
    if (state.view === "trend") {
      kick.textContent = "Over time · " + syLabel(state.from) + " to " + syLabel(state.to);
      pairs.forEach(function (pr) {
        var code = pr[0], key = pr[1], unit = MEAS[key].unit;
        var ys = META.years.filter(function (y) { return y >= state.from && y <= state.to && val(code, y, key) !== null; });
        if (!ys.length) { lede.appendChild(h("p", "", pr[2] + ": no figures in these years.")); return; }
        var a = ys[0], b = ys[ys.length - 1], va = val(code, a, key), vb = val(code, b, key);
        var line = pr[2] + ": " + fmtVal(vb, unit) + " in " + syLabel(b);
        if (a !== b && !crossesIncomeBreak(key, a, b)) {
          var cw = changeWords(key, a, va, b, vb);
          if (cw) line += ", " + cw;
          if (pairs.length === 1 && cw && cw.indexOf("about the same") !== 0) hl += ", " + cw.split(" from ")[0] + " since " + syLabel(a);
        } else if (a !== b) {
          line += ". DESE changed how it counts this in these years, so the first and last years aren't compared";
        }
        lede.appendChild(h("p", "", line + "."));
      });
    } else {
      kick.textContent = "One year · " + syLabel(state.year);
      hl += ", " + syLabel(state.year);
      if (state.places.length === 1) {
        pairs.forEach(function (pr) {
          var v = val(pr[0], state.year, pr[1]);
          lede.appendChild(h("p", "", pr[2] + ": " + (v === null ? "no figure that year" : fmtVal(v, MEAS[pr[1]].unit)) + "."));
        });
      } else {
        state.places.slice(0, 4).forEach(function (p) {
          var parts = state.measures.slice(0, 5).map(function (m) {
            var v = val(p.c, state.year, m.k);
            return (state.measures.length > 1 ? measLabel(m.k) + " " : "") + (v === null ? "no figure" : fmtVal(v, MEAS[m.k].unit));
          });
          lede.appendChild(h("p", "", placeName(p.c) + ": " + parts.join(", ") + "."));
        });
      }
    }
    head.textContent = hl;
    var more = state.places.length > 1 ? state.places.length > 4 : state.measures.length > 5;
    if (more) lede.appendChild(h("p", "", "The rest are in the charts below."));
    else if (state.places.length > 1 && state.measures.length > 1 && state.view === "trend") lede.appendChild(h("p", "", "This summary covers " + mlabels[0] + ". The charts cover every measure you picked."));
  }

  // ---------- render ----------
  var renderSeq = 0;
  function render() {
    renderControls();
    renderChips();
    notes();
    var seq = ++renderSeq;
    var box = $("charts");
    box.style.opacity = 0.5;
    Promise.all(state.places.map(function (p) { return need(p.c); })).then(function () {
      if (seq !== renderSeq) return;
      draw();
    }, function (err) {
      box.style.opacity = 1;
      box.textContent = "";
      box.appendChild(h("div", "empty-state", err.message + ". If you opened this page from your own computer, keep the data folder next to index.html."));
    });
  }
  function draw() {
    var box = $("charts");
    hideTip();
    box.textContent = ""; box.style.opacity = 1;
    lead();
    var res = buildSpecs();
    var cc = $("charts-count");
    if (cc) cc.textContent = res.specs.length ? res.specs.length + (res.specs.length === 1 ? " chart" : " charts") : "";
    if (!res.specs.length) {
      box.className = "charts";
      box.appendChild(h("div", "empty-state", !state.places.length ? "Add a place to start." : "Add a measure to start."));
      return;
    }
    res.warns.forEach(function (w) { box.appendChild(h("p", "warn notes", w)); });
    var facets = res.specs.filter(function (s) { return s.facet; }).length;
    box.className = "charts" + (facets > 1 ? " multi" : "");
    res.specs.forEach(function (sp) { drawCard(sp, box); });
  }

  window.ENR = {
    init: init, load: load,
    start: function () {
      if (!META) { document.getElementById("charts").textContent = "The data file didn't load. Keep the data folder next to index.html."; return; }
      state = decode(location.hash);
      setupControls();
      commit();
    }
  };
})();
