// GridOps Mockup Generator — Figma plugin (no UI)
// Builds color variables (Dark/Light modes), text styles, components, a cover,
// foundations, and four screens in both themes, with prototype navigation.
// All data, names and places are synthetic.

const W = 1440, H = 900;
const df = (v, d) => (v === undefined || v === null ? d : v);

// ---------- seeded random ----------
let SEED = 1;
function srand(s) { SEED = s; }
function rnd() { SEED = (SEED * 16807) % 2147483647; return (SEED - 1) / 2147483646; }
function rr(a, b) { return a + rnd() * (b - a); }
function ri(a, b) { return Math.floor(rr(a, b + 1)); }
function walk(n, start, vol, min, max) {
  const a = []; let v = start;
  for (let i = 0; i < n; i++) { v += (rnd() - 0.5) * vol; v = Math.max(min, Math.min(max, v)); a.push(v); }
  return a;
}

function hex(h) {
  h = h.replace('#', '');
  return { r: parseInt(h.slice(0, 2), 16) / 255, g: parseInt(h.slice(2, 4), 16) / 255, b: parseInt(h.slice(4, 6), 16) / 255 };
}
const RAW = (h, op) => ({ type: 'SOLID', color: hex(h), opacity: df(op, 1) });

// ---------- design tokens: [Dark, Light] ----------
const TOKENS = {
  'bg/canvas': ['#0B0F14', '#F3F5F8'],
  'bg/surface': ['#131A22', '#FFFFFF'],
  'bg/raised': ['#1B2430', '#EEF2F6'],
  'border/default': ['#2A3543', '#D3DAE2'],
  'border/strong': ['#3A4757', '#B6C1CC'],
  'text/primary': ['#E6EDF3', '#18202A'],
  'text/secondary': ['#A3AFBC', '#4B5765'],
  'text/muted': ['#8B98A6', '#5E6A78'],
  'text/on-accent': ['#071318', '#FFFFFF'],
  'accent/default': ['#3BC9DB', '#097283'],
  'status/good': ['#0AAC23', '#0AAC23'],
  'status/warning': ['#FBB315', '#FBB315'],
  'status/serious': ['#F18A59', '#F18A59'],
  'status/critical': ['#DC3C3D', '#DC3C3D'],
  'series/1': ['#338CED', '#257DE0'],
  'series/2': ['#E76624', '#F47230'],
  'series/3': ['#00A888', '#00B894'],
  'chart/grid': ['#232D39', '#E7EBF0'],
  'chart/axis': ['#3A4757', '#C2CAD3'],
  'map/land': ['#16202A', '#E8EDF1'],
  'map/water': ['#0D1824', '#CFE0EC'],
  'map/road': ['#283442', '#FFFFFF'],
  'globe/ocean': ['#0E1A26', '#D9E6F0'],
  'globe/land': ['#1F2D3B', '#BCCBD8'],
  'globe/grid': ['#26364A', '#C3D2DE'],
};

const V = {};
let COL = null;
const MODE = {};

// A bound color variable controls the paint's opacity, so a translucent use of a
// token gets its own alpha variable (e.g. alpha/status-critical-16) in the collection.
function alphaVar(tok, op) {
  const pct = Math.round(op * 100);
  const name = 'alpha/' + tok.replace('/', '-') + '-' + pct;
  if (V[name]) return V[name];
  let v = ALPHA_EXISTING.find(e => e.name === name);
  if (!v) v = figma.variables.createVariable(name, COL, 'COLOR');
  const [d, l] = TOKENS[tok];
  v.setValueForMode(MODE.Dark, Object.assign(hex(d), { a: pct / 100 }));
  v.setValueForMode(MODE.Light, Object.assign(hex(l), { a: pct / 100 }));
  V[name] = v;
  return v;
}
let ALPHA_EXISTING = [];
function P(tok, op) {
  if (op != null && op < 1) tok = alphaVar(tok, op).name;
  const v = V[tok];
  if (!v) throw new Error('Unknown token ' + tok);
  // A bound color variable controls the paint's opacity, so translucency is
  // applied with layer opacity (see fill/stroke/tint) instead of paint opacity.
  return figma.variables.setBoundVariableForPaint({ type: 'SOLID', color: { r: 0, g: 0, b: 0 }, opacity: 1 }, 'color', v);
}
function fill(n, tok, op) { n.fills = tok ? [P(tok, op)] : []; return n; }
function stroke(n, tok, w, op, align) {
  n.strokes = [P(tok, op)];
  n.strokeWeight = df(w, 1);
  if (align) n.strokeAlign = align; else if (n.type !== 'VECTOR') n.strokeAlign = 'INSIDE';
  return n;
}

async function setupTokens() {
  const cols = await figma.variables.getLocalVariableCollectionsAsync();
  COL = cols.find(c => c.name === 'GridOps');
  if (!COL) {
    COL = figma.variables.createVariableCollection('GridOps');
    MODE.Dark = COL.modes[0].modeId;
    COL.renameMode(MODE.Dark, 'Dark');
    MODE.Light = COL.addMode('Light');
  } else {
    for (const m of COL.modes) MODE[m.name] = m.modeId;
    if (!MODE.Dark) { MODE.Dark = COL.modes[0].modeId; COL.renameMode(MODE.Dark, 'Dark'); }
    if (!MODE.Light) MODE.Light = COL.addMode('Light');
  }
  const existing = (await figma.variables.getLocalVariablesAsync('COLOR')).filter(v => v.variableCollectionId === COL.id);
  ALPHA_EXISTING = existing.filter(v => v.name.indexOf('alpha/') === 0);
  for (const name of Object.keys(TOKENS)) {
    let v = existing.find(e => e.name === name);
    if (!v) v = figma.variables.createVariable(name, COL, 'COLOR');
    const [d, l] = TOKENS[name];
    v.setValueForMode(MODE.Dark, Object.assign(hex(d), { a: 1 }));
    v.setValueForMode(MODE.Light, Object.assign(hex(l), { a: 1 }));
    V[name] = v;
  }
}

function setMode(frame, theme) {
  try { frame.setExplicitVariableModeForCollection(COL, MODE[theme]); }
  catch (e) { frame.setExplicitVariableModeForCollection(COL.id, MODE[theme]); }
}

// ---------- typography ----------
const FONTS = [
  ['Inter', 'Regular'], ['Inter', 'Medium'], ['Inter', 'Semi Bold'], ['Inter', 'Bold'],
  ['Roboto Mono', 'Regular'], ['Roboto Mono', 'Medium'],
];
const TSDEF = {
  'Display/Cover': ['Inter', 'Bold', 56, 64, -2],
  'Title/Large': ['Inter', 'Semi Bold', 20, 28, -0.5],
  'Heading/Panel': ['Inter', 'Semi Bold', 14, 20, 0],
  'Body/Default': ['Inter', 'Regular', 13, 18, 0],
  'Body/Strong': ['Inter', 'Medium', 13, 18, 0],
  'Body/Small': ['Inter', 'Regular', 12, 16, 0],
  'Label/Caption': ['Inter', 'Semi Bold', 11, 14, 4, 'UPPER'],
  'Data/Hero': ['Inter', 'Semi Bold', 28, 34, -1],
  'Data/Mono': ['Roboto Mono', 'Regular', 12, 16, 0],
  'Data/Mono Strong': ['Roboto Mono', 'Medium', 12, 16, 0],
};
const TS = {};

async function setupTextStyles() {
  await Promise.all(FONTS.map(([family, style]) => figma.loadFontAsync({ family, style })));
  const existing = await figma.getLocalTextStylesAsync();
  for (const name of Object.keys(TSDEF)) {
    const [family, style, size, lh, ls, tc] = TSDEF[name];
    let s = existing.find(e => e.name === name);
    if (!s) { s = figma.createTextStyle(); s.name = name; }
    s.fontName = { family, style };
    s.fontSize = size;
    s.lineHeight = { unit: 'PIXELS', value: lh };
    s.letterSpacing = { unit: 'PERCENT', value: ls };
    s.textCase = tc || 'ORIGINAL';
    TS[name] = { id: s.id, fontName: { family, style } };
  }
}

async function T(str, style, color, o) {
  o = o || {};
  const s = TS[style || 'Body/Default'];
  const t = figma.createText();
  t.fontName = s.fontName;
  t.characters = String(str);
  await t.setTextStyleIdAsync(s.id);
  t.fills = o.raw ? [RAW(o.raw, df(o.op, 1))] : [P(color || 'text/primary', df(o.op, 1))];
  if (o.w) { t.textAutoResize = 'HEIGHT'; t.resize(o.w, t.height); } else t.textAutoResize = 'WIDTH_AND_HEIGHT';
  if (o.align) t.textAlignHorizontal = o.align;
  t.name = o.name || String(str).slice(0, 40);
  return t;
}

// ---------- layout helpers ----------
function AL(name, o) {
  o = o || {};
  const f = o.component ? figma.createComponent() : figma.createFrame();
  f.name = name;
  f.layoutMode = o.dir || 'VERTICAL';
  f.itemSpacing = df(o.gap, 0);
  const p = df(o.pad, 0);
  let pt, pr, pb, pl;
  if (Array.isArray(p)) {
    if (p.length === 2) { pt = pb = p[0]; pr = pl = p[1]; } else { pt = p[0]; pr = p[1]; pb = p[2]; pl = p[3]; }
  } else { pt = pr = pb = pl = p; }
  f.paddingTop = pt; f.paddingRight = pr; f.paddingBottom = pb; f.paddingLeft = pl;
  const fixW = o.w != null, fixH = o.h != null;
  if (fixW || fixH) f.resize(o.w || 10, o.h || 10);
  const hz = f.layoutMode === 'HORIZONTAL';
  f.primaryAxisSizingMode = (hz ? fixW : fixH) ? 'FIXED' : 'AUTO';
  f.counterAxisSizingMode = (hz ? fixH : fixW) ? 'FIXED' : 'AUTO';
  f.primaryAxisAlignItems = o.main || 'MIN';
  f.counterAxisAlignItems = o.cross || 'MIN';
  f.fills = o.fill ? [P(o.fill, df(o.fillOp, 1))] : [];
  if (o.radius != null) f.cornerRadius = o.radius;
  f.clipsContent = !!o.clip;
  if (o.stroke) stroke(f, o.stroke, df(o.strokeW, 1));
  return f;
}
function BOX(name, w, h, o) {
  o = o || {};
  const f = o.component ? figma.createComponent() : figma.createFrame();
  f.name = name;
  f.resize(w, h);
  f.fills = o.fill ? [P(o.fill, df(o.fillOp, 1))] : [];
  if (o.radius != null) f.cornerRadius = o.radius;
  f.clipsContent = df(o.clip, false);
  if (o.stroke) stroke(f, o.stroke, df(o.strokeW, 1));
  return f;
}
function add(p, c, o) {
  p.appendChild(c);
  o = o || {};
  if (o.fillW) c.layoutSizingHorizontal = 'FILL';
  if (o.fillH) c.layoutSizingVertical = 'FILL';
  if (o.grow) c.layoutGrow = 1;
  if (o.abs) { c.layoutPositioning = 'ABSOLUTE'; c.x = o.abs[0]; c.y = o.abs[1]; }
  return c;
}
function at(p, c, x, y) { p.appendChild(c); c.x = x; c.y = y; return c; }
function spacer() { const s = figma.createFrame(); s.name = 'Spacer'; s.fills = []; s.resize(1, 1); return s; }
function divider(p) { const d = figma.createRectangle(); d.name = 'Divider'; d.resize(1, 1); fill(d, 'border/default'); add(p, d, { fillW: true }); return d; }

// ---------- shape helpers ----------
function rect(p, x, y, w, h, tok, o) {
  o = o || {};
  const r = figma.createRectangle();
  p.appendChild(r);
  r.x = x; r.y = y; r.resize(Math.max(w, 0.01), Math.max(h, 0.01));
  if (o.raw) r.fills = [RAW(o.raw, df(o.op, 1))]; else fill(r, tok, o.op);
  if (o.r != null) r.cornerRadius = o.r;
  if (o.name) r.name = o.name;
  return r;
}
function sq(p, x, y, w, h, tok, r, sw) {
  const n = figma.createRectangle(); p.appendChild(n);
  n.x = x; n.y = y; n.resize(w, h); n.fills = []; n.cornerRadius = r || 0;
  stroke(n, tok, sw || 1.5, 1, 'CENTER');
  return n;
}
function mkDot(size, tok, op) { const e = figma.createEllipse(); e.name = 'Dot'; e.resize(size, size); fill(e, tok, op); return e; }
function dot(p, cx, cy, rad, tok, o) {
  o = o || {};
  const e = figma.createEllipse(); p.appendChild(e);
  e.resize(rad * 2, rad * 2); e.x = cx - rad; e.y = cy - rad;
  if (o.raw) e.fills = [RAW(o.raw, df(o.op, 1))]; else if (tok) fill(e, tok, o.op); else e.fills = [];
  if (o.ring) stroke(e, o.ring, o.ringW || 2, 1, 'OUTSIDE');
  if (o.name) e.name = o.name;
  return e;
}
function ring(p, cx, cy, rad, tok, w, op) {
  const e = dot(p, cx, cy, rad, null);
  stroke(e, tok, df(w, 1.5), df(op, 1), 'CENTER');
  e.name = 'Ring';
  return e;
}
function poly(p, pts, tok, w, o) {
  o = o || {};
  if (o.fill && tok && df(o.fillOp, 1) !== df(o.op, 1)) {
    poly(p, pts, null, 0, Object.assign({}, o, { name: (o.name || 'Path') + ' fill' }));
    return poly(p, pts, tok, w, Object.assign({}, o, { fill: null, name: (o.name || 'Path') + ' outline' }));
  }
  let mx = Infinity, my = Infinity;
  for (const q of pts) { mx = Math.min(mx, q[0]); my = Math.min(my, q[1]); }
  const v = figma.createVector(); p.appendChild(v);
  const d = pts.map((q, i) => (i ? 'L ' : 'M ') + (q[0] - mx).toFixed(2) + ' ' + (q[1] - my).toFixed(2)).join(' ') + (o.close ? ' Z' : '');
  v.vectorPaths = [{ windingRule: o.close ? 'NONZERO' : 'NONE', data: d }];
  v.x = mx; v.y = my;
  if (o.fill) v.fills = [P(o.fill, df(o.fillOp, 1))];
  else if (o.rawFill) v.fills = [RAW(o.rawFill, df(o.fillOp, 1))];
  else v.fills = [];
  if (tok || o.rawStroke) {
    v.strokes = [o.rawStroke ? RAW(o.rawStroke, df(o.op, 1)) : P(tok, df(o.op, 1))];
    v.strokeWeight = df(w, 1.5);
    v.strokeJoin = 'ROUND';
    if (!o.close) v.strokeCap = 'ROUND';
  } else v.strokes = [];
  if (o.dash) v.dashPattern = o.dash;
  v.name = o.name || 'Path';
  return v;
}
function blob(cx, cy, rx, ry, n, jit) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, k = 1 + rr(-jit, jit);
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return smooth(pts.concat([pts[0]]), 4);
}
function smooth(pts, seg) {
  if (pts.length < 3) return pts;
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let t = 0; t < seg; t++) {
      const s = t / seg, s2 = s * s, s3 = s2 * s;
      out.push([0, 1].map(k => 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * s + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * s2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * s3)));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

// ---------- components ----------
const ICON = {}, BADGE = {}, BUTTON = {};

function buildIcons(page, x0, y0) {
  const ic = 'text/secondary';
  const defs = {
    Console: c => { sq(c, 3, 3, 6, 6, ic, 1.5); sq(c, 11, 3, 6, 6, ic, 1.5); sq(c, 3, 11, 6, 6, ic, 1.5); sq(c, 11, 11, 6, 6, ic, 1.5); },
    Topology: c => { poly(c, [[5, 5], [15, 6]], ic); poly(c, [[5, 5], [10, 15]], ic); poly(c, [[15, 6], [10, 15]], ic); dot(c, 5, 5, 2.5, ic); dot(c, 15, 6, 2.5, ic); dot(c, 10, 15, 2.5, ic); },
    Replay: c => { ring(c, 10, 10, 7.25, ic); poly(c, [[8.5, 7], [13.5, 10], [8.5, 13]], null, 0, { close: true, fill: ic }); },
    Globe: c => { ring(c, 10, 10, 7.25, ic); const e = figma.createEllipse(); c.appendChild(e); e.resize(6, 14.5); e.x = 7; e.y = 2.75; e.fills = []; stroke(e, ic, 1.5, 1, 'CENTER'); poly(c, [[2.75, 10], [17.25, 10]], ic); },
    Settings: c => { ring(c, 10, 10, 3, ic); const e = ring(c, 10, 10, 7, ic, 2); e.dashPattern = [2.2, 1.8]; },
    Search: c => { ring(c, 9, 9, 5, ic); poly(c, [[12.8, 12.8], [17, 17]], ic); },
    Play: c => { poly(c, [[6, 4], [16, 10], [6, 16]], null, 0, { close: true, fill: ic }); },
    Pause: c => { rect(c, 5, 4, 3.5, 12, ic, { r: 1 }); rect(c, 11.5, 4, 3.5, 12, ic, { r: 1 }); },
    StepBack: c => { rect(c, 4, 5, 2, 10, ic, { r: 1 }); poly(c, [[16, 5], [8, 10], [16, 15]], null, 0, { close: true, fill: ic }); },
    StepForward: c => { rect(c, 14, 5, 2, 10, ic, { r: 1 }); poly(c, [[4, 5], [12, 10], [4, 15]], null, 0, { close: true, fill: ic }); },
    Plus: c => { poly(c, [[10, 4], [10, 16]], ic, 1.75); poly(c, [[4, 10], [16, 10]], ic, 1.75); },
    Minus: c => { poly(c, [[4, 10], [16, 10]], ic, 1.75); },
    Fit: c => { poly(c, [[3, 7], [3, 3], [7, 3]], ic); poly(c, [[13, 3], [17, 3], [17, 7]], ic); poly(c, [[17, 13], [17, 17], [13, 17]], ic); poly(c, [[7, 17], [3, 17], [3, 13]], ic); },
    Chevron: c => { poly(c, [[8, 5], [13, 10], [8, 15]], ic, 1.75); },
    Check: c => { poly(c, [[5, 10.5], [8.5, 14], [15, 6.5]], ic, 2); },
    Layers: c => { poly(c, [[10, 3], [17, 7], [10, 11], [3, 7]], ic, 1.5, { close: true }); poly(c, [[3, 11], [10, 15], [17, 11]], ic); },
  };
  let x = x0;
  for (const name of Object.keys(defs)) {
    const c = figma.createComponent();
    c.name = 'Icon/' + name;
    c.resize(20, 20); c.fills = []; c.clipsContent = false;
    defs[name](c);
    page.appendChild(c); c.x = x; c.y = y0; x += 44;
    ICON[name] = c;
  }
}
function recolor(n, tok) {
  for (const c of n.findAll(() => true)) {
    if (c.type === 'FRAME' || c.type === 'INSTANCE' || c.type === 'TEXT' || c.type === 'COMPONENT') continue;
    if (c.strokes && c.strokes.length) c.strokes = [P(tok)];
    if (c.fills && c.fills.length) c.fills = [P(tok)];
  }
  return n;
}
function icon(name, tok) {
  const i = ICON[name].createInstance();
  if (tok && tok !== 'text/secondary') recolor(i, tok);
  return i;
}

async function buildBadges(page) {
  const defs = [['Good', 'status/good', 'Healthy'], ['Warning', 'status/warning', 'Warning'], ['Serious', 'status/serious', 'Serious'], ['Critical', 'status/critical', 'Critical']];
  const comps = [];
  for (const [k, tok, label] of defs) {
    const c = AL('Status=' + k, { component: true, dir: 'HORIZONTAL', pad: [3, 8], gap: 6, cross: 'CENTER', fill: tok, fillOp: 0.16, radius: 999 });
    add(c, mkDot(6, tok));
    add(c, await T(label, 'Label/Caption', 'text/primary', { name: 'Label' }));
    page.appendChild(c);
    comps.push(c); BADGE[k] = c;
  }
  const set = figma.combineAsVariants(comps, page);
  set.name = 'Status Badge';
  set.layoutMode = 'HORIZONTAL'; set.itemSpacing = 16;
  set.paddingTop = set.paddingBottom = set.paddingLeft = set.paddingRight = 16;
  set.primaryAxisSizingMode = 'AUTO'; set.counterAxisSizingMode = 'AUTO';
  return set;
}
function badge(k, label) {
  const i = BADGE[k].createInstance();
  if (label) i.findOne(n => n.type === 'TEXT').characters = label;
  return i;
}

async function buildButtons(page) {
  const defs = [['Primary', 'accent/default', 'text/on-accent', null], ['Secondary', 'bg/raised', 'text/primary', 'border/default'], ['Ghost', null, 'text/secondary', null]];
  const comps = [];
  for (const [k, bg, fg, st] of defs) {
    const c = AL('Variant=' + k, { component: true, dir: 'HORIZONTAL', h: 32, pad: [0, 14], gap: 6, cross: 'CENTER', main: 'CENTER', fill: bg, radius: 6 });
    if (st) stroke(c, st);
    add(c, await T('Button', 'Body/Strong', fg, { name: 'Label' }));
    page.appendChild(c);
    comps.push(c); BUTTON[k] = c;
  }
  const set = figma.combineAsVariants(comps, page);
  set.name = 'Button';
  set.layoutMode = 'HORIZONTAL'; set.itemSpacing = 16;
  set.paddingTop = set.paddingBottom = set.paddingLeft = set.paddingRight = 16;
  set.primaryAxisSizingMode = 'AUTO'; set.counterAxisSizingMode = 'AUTO';
  return set;
}
function btn(k, label, name) {
  const i = BUTTON[k].createInstance();
  i.findOne(n => n.type === 'TEXT').characters = label;
  i.name = name || ('Button/' + label);
  return i;
}

// ---------- small UI pieces ----------
async function seg(opts, ai, name) {
  const s = AL(name || 'Segmented control', { dir: 'HORIZONTAL', pad: 2, gap: 2, fill: 'bg/raised', radius: 7, cross: 'CENTER' });
  for (let i = 0; i < opts.length; i++) {
    const it = AL(opts[i], { dir: 'HORIZONTAL', pad: [4, 10], radius: 5, fill: i === ai ? 'bg/surface' : null });
    if (i === ai) stroke(it, 'border/default');
    add(it, await T(opts[i], i === ai ? 'Body/Strong' : 'Body/Small', i === ai ? 'text/primary' : 'text/secondary'));
    add(s, it);
  }
  return s;
}
async function chip(text, dotTok) {
  const c = AL('Chip/' + text, { dir: 'HORIZONTAL', pad: [3, 8], gap: 6, cross: 'CENTER', fill: 'bg/raised', radius: 999, stroke: 'border/default' });
  if (dotTok) add(c, mkDot(6, dotTok));
  add(c, await T(text, 'Body/Small', 'text/secondary'));
  return c;
}
async function legend(items, dots) {
  const l = AL('Legend', { dir: 'HORIZONTAL', gap: 14, cross: 'CENTER' });
  for (const it of items) {
    const g = AL(it.name, { dir: 'HORIZONTAL', gap: 6, cross: 'CENTER' });
    if (dots) add(g, mkDot(8, it.tok));
    else { const r = figma.createRectangle(); r.resize(12, 3); r.cornerRadius = 2; fill(r, it.tok); add(g, r); }
    add(g, await T(it.name, 'Body/Small', 'text/secondary'));
    add(l, g);
  }
  return l;
}
async function searchField(w, placeholder) {
  const s = AL('Search', { dir: 'HORIZONTAL', w, h: 32, pad: [0, 10], gap: 8, cross: 'CENTER', fill: 'bg/raised', radius: 6, stroke: 'border/default' });
  add(s, icon('Search', 'text/muted'));
  add(s, await T(placeholder, 'Body/Small', 'text/muted'), { grow: true });
  const k = AL('Shortcut', { dir: 'HORIZONTAL', pad: [1, 5], radius: 4, stroke: 'border/strong' });
  add(k, await T('⌘K', 'Body/Small', 'text/muted'));
  add(s, k);
  return s;
}
async function avatars(list) {
  const a = AL('Presence', { dir: 'HORIZONTAL', gap: -6, cross: 'CENTER' });
  for (const [ini, tok] of list) {
    const v = AL('Avatar/' + ini, { dir: 'HORIZONTAL', w: 28, h: 28, radius: 14, main: 'CENTER', cross: 'CENTER', fill: 'bg/raised' });
    stroke(v, tok, 2);
    add(v, await T(ini, 'Label/Caption', 'text/primary'));
    add(a, v);
  }
  return a;
}
async function iconBtn(name, tok) {
  const b = AL('IconButton/' + name, { dir: 'HORIZONTAL', w: 32, h: 32, main: 'CENTER', cross: 'CENTER', fill: 'bg/surface', radius: 6, stroke: 'border/default' });
  add(b, icon(name, tok || 'text/secondary'));
  return b;
}
function shadow(n) {
  n.effects = [{ type: 'DROP_SHADOW', color: { r: 0, g: 0, b: 0, a: 0.28 }, offset: { x: 0, y: 6 }, radius: 18, spread: 0, visible: true, blendMode: 'NORMAL' }];
}
async function cursor(p, x, y, name, tok) {
  poly(p, [[x, y], [x, y + 17], [x + 4.5, y + 13], [x + 8, y + 20], [x + 10.5, y + 19], [x + 7.2, y + 12], [x + 13, y + 12]], 'bg/surface', 1.25, { close: true, fill: tok, name: 'Cursor/' + name });
  const l = AL('Cursor label/' + name, { dir: 'HORIZONTAL', pad: [2, 6], radius: 4, fill: 'bg/surface', stroke: tok, strokeW: 1.5 });
  add(l, await T(name, 'Body/Small', 'text/primary'));
  at(p, l, x + 12, y + 18);
}
async function callout(p, x, y, text, tok) {
  const c = AL('Callout', { dir: 'HORIZONTAL', pad: [4, 8], gap: 6, cross: 'CENTER', radius: 6, fill: 'bg/surface', stroke: tok || 'border/strong' });
  if (tok) add(c, mkDot(6, tok));
  add(c, await T(text, 'Data/Mono Strong', 'text/primary'));
  at(p, c, x, y);
  shadow(c);
  return c;
}

// ---------- panel / shell ----------
async function Panel(parent, x, y, w, h, title, right, o) {
  o = o || {};
  const p = AL(title, { dir: 'VERTICAL', w, h, fill: 'bg/surface', radius: 10, clip: true, stroke: 'border/default' });
  at(parent, p, x, y);
  const hd = AL('Header', { dir: 'HORIZONTAL', h: 44, pad: [0, 16], gap: 10, cross: 'CENTER' });
  add(p, hd, { fillW: true });
  hd.strokes = [P('border/default')]; hd.strokeAlign = 'INSIDE';
  hd.strokeTopWeight = 0; hd.strokeLeftWeight = 0; hd.strokeRightWeight = 0; hd.strokeBottomWeight = 1;
  const tg = AL('Title', { dir: 'HORIZONTAL', gap: 8, cross: 'CENTER' });
  add(tg, await T(title, 'Heading/Panel'));
  if (o.sub) add(tg, await T(o.sub, 'Body/Small', 'text/secondary'));
  add(hd, tg, { grow: true });
  for (const r of right || []) add(hd, r);
  let body;
  if (o.list) body = AL('Body', { dir: 'VERTICAL', w, h: h - 44, clip: true });
  else body = BOX('Body', w, h - 44, { clip: true });
  add(p, body);
  return body;
}

const NAV = ['Console', 'Topology', 'Replay', 'Globe'];

async function Shell(name, active, theme) {
  const f = BOX(name, W, H, { fill: 'bg/canvas', clip: true });
  setMode(f, theme);

  const tb = AL('Top bar', { dir: 'HORIZONTAL', w: W, h: 56, pad: [0, 16], main: 'SPACE_BETWEEN', cross: 'CENTER', fill: 'bg/surface' });
  at(f, tb, 0, 0);
  tb.strokes = [P('border/default')]; tb.strokeAlign = 'INSIDE';
  tb.strokeTopWeight = 0; tb.strokeLeftWeight = 0; tb.strokeRightWeight = 0; tb.strokeBottomWeight = 1;

  const brand = AL('Brand', { dir: 'HORIZONTAL', gap: 12, cross: 'CENTER' });
  const logo = BOX('Logo', 28, 28, { fill: 'accent/default', radius: 7 });
  poly(logo, [[8, 9], [20, 11], [13, 20], [8, 9]], 'text/on-accent', 1.5);
  dot(logo, 8, 9, 2.5, 'text/on-accent'); dot(logo, 20, 11, 2.5, 'text/on-accent'); dot(logo, 13, 20, 2.5, 'text/on-accent');
  add(brand, logo);
  add(brand, await T('GridOps', 'Heading/Panel'));
  const dv = figma.createRectangle(); dv.resize(1, 20); fill(dv, 'border/default'); add(brand, dv);
  add(brand, await T('Northgate Regional Grid', 'Body/Strong', 'text/secondary'));
  add(brand, await chip('Simulated data'));
  add(tb, brand);

  const right = AL('Utilities', { dir: 'HORIZONTAL', gap: 16, cross: 'CENTER' });
  add(right, await searchField(280, 'Search assets, links, alerts'));
  const live = AL('Live status', { dir: 'HORIZONTAL', gap: 6, cross: 'CENTER' });
  add(live, mkDot(8, 'status/good'));
  add(live, await T('Live', 'Label/Caption', 'text/primary'));
  add(live, await T('1,248 msg/s', 'Data/Mono', 'text/secondary'));
  add(right, live);
  add(right, await avatars([['TA', 'accent/default'], ['MR', 'series/1'], ['DK', 'series/2']]));
  add(right, await seg(['Dark', 'Light'], theme === 'Dark' ? 0 : 1, 'Theme toggle'));
  add(tb, right);

  const rail = AL('Nav rail', { dir: 'VERTICAL', w: 64, h: H - 56, pad: [12, 12], gap: 8, cross: 'CENTER', fill: 'bg/surface' });
  at(f, rail, 0, 56);
  rail.strokes = [P('border/default')]; rail.strokeAlign = 'INSIDE';
  rail.strokeTopWeight = 0; rail.strokeLeftWeight = 0; rail.strokeBottomWeight = 0; rail.strokeRightWeight = 1;
  for (let i = 0; i < NAV.length; i++) {
    const on = i === active;
    const it = AL('Nav/' + NAV[i], { dir: 'HORIZONTAL', w: 40, h: 40, main: 'CENTER', cross: 'CENTER', radius: 8, fill: on ? 'accent/default' : null, fillOp: 0.14 });
    add(it, icon(NAV[i], on ? 'accent/default' : 'text/secondary'));
    add(rail, it);
  }
  add(rail, spacer(), { grow: true });
  const st = AL('Nav/Settings', { dir: 'HORIZONTAL', w: 40, h: 40, main: 'CENTER', cross: 'CENTER', radius: 8 });
  add(st, icon('Settings'));
  add(rail, st);
  return f;
}

// ---------- data viz ----------
async function lineChart(p, x, y, w, h, series, o) {
  o = o || {};
  const n = series[0].data.length;
  const L = df(o.left, 40), R = df(o.right, o.endLabels ? 76 : 8), B = o.xLabels ? 22 : 4, Tp = df(o.top, 8);
  const px = x + L, pw = w - L - R, py = y + Tp, ph = h - Tp - B;
  const X = i => px + (pw * i) / (n - 1);
  const Y = v => py + ph * (1 - v / o.yMax);
  for (const t of o.ticks) {
    poly(p, [[px, Y(t)], [px + pw, Y(t)]], t === 0 ? 'chart/axis' : 'chart/grid', 1, { name: 'Gridline' });
    const lb = await T(String(t), 'Data/Mono', 'text/muted');
    at(p, lb, px - 8 - lb.width, Y(t) - 8);
  }
  if (o.xLabels) for (const [i, s] of o.xLabels) {
    const lb = await T(s, 'Data/Mono', 'text/muted');
    at(p, lb, Math.min(Math.max(X(i) - lb.width / 2, px - 4), px + pw - lb.width + 4), py + ph + 6);
  }
  if (o.threshold != null) {
    poly(p, [[px, Y(o.threshold)], [px + pw, Y(o.threshold)]], 'status/critical', 1.5, { dash: [5, 4], name: 'Threshold' });
    if (o.thresholdLabel) {
      const lb = await T(o.thresholdLabel, 'Body/Small', 'text/secondary');
      at(p, lb, px + pw - lb.width - 4, Y(o.threshold) - 18);
    }
  }
  for (const s of series) poly(p, s.data.map((v, i) => [X(i), Y(v)]), s.tok, 2, { name: 'Series/' + s.name });
  if (o.endLabels) {
    const ends = series.map(s => ({ s, y: Y(s.data[n - 1]) })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 16) ends[i].y = ends[i - 1].y + 16;
    for (const e of ends) {
      dot(p, X(n - 1), Y(e.s.data[n - 1]), 3.5, e.s.tok, { ring: 'bg/surface', ringW: 1.5 });
      at(p, await T(e.s.name, 'Body/Small', 'text/secondary'), px + pw + 10, e.y - 8);
    }
  }
  if (o.cross != null) {
    const i = o.cross, cx = X(i);
    poly(p, [[cx, py], [cx, py + ph]], 'text/muted', 1, { dash: [3, 3], name: 'Crosshair' });
    for (const s of series) dot(p, cx, Y(s.data[i]), 4, s.tok, { ring: 'bg/surface', ringW: 2 });
    const tt = AL('Tooltip', { dir: 'VERTICAL', pad: 10, gap: 6, fill: 'bg/surface', radius: 8, stroke: 'border/strong' });
    shadow(tt);
    add(tt, await T(o.crossLabel, 'Data/Mono Strong', 'text/primary'));
    for (const s of series) {
      const row = AL('Row', { dir: 'HORIZONTAL', w: 156, gap: 8, cross: 'CENTER' });
      add(row, mkDot(8, s.tok));
      add(row, await T(s.name, 'Body/Small', 'text/secondary'), { grow: true });
      add(row, await T(s.data[i].toFixed(1) + (o.unit || ''), 'Data/Mono', 'text/primary'));
      add(tt, row);
    }
    at(p, tt, cx + 14 + 176 > px + pw ? cx - 190 : cx + 14, py + 4);
  }
  return { X, Y, px, pw, py, ph };
}

function genGraph(w, h, o) {
  srand(o.seed);
  const nodes = [], links = [], cores = [], subs = [];
  const cx = w / 2, cy = h / 2, Rx = w * o.rx, Ry = h * o.ry, sc = o.scale || 1;
  for (let i = 0; i < o.clusters; i++) {
    const a = (i / o.clusters) * Math.PI * 2 + rr(-0.25, 0.25);
    const n = { id: 'CORE-0' + (i + 1), type: 'core', x: cx + Math.cos(a) * Rx * rr(0.8, 1.05), y: cy + Math.sin(a) * Ry * rr(0.8, 1.05), r: 8 };
    nodes.push(n); cores.push(n);
  }
  for (let i = 0; i < cores.length; i++) links.push([cores[i], cores[(i + 1) % cores.length], 'backbone']);
  links.push([cores[0], cores[Math.floor(cores.length / 2)], 'backbone']);
  let sid = 101, eid = 5501;
  for (const c of cores) {
    const ns = ri(o.subs[0], o.subs[1]);
    const out = Math.atan2(c.y - cy, c.x - cx);
    for (let j = 0; j < ns; j++) {
      const a = out + (j / ns) * Math.PI * 2 + rr(-0.3, 0.3);
      const d = rr(o.sd[0], o.sd[1]) * sc;
      const s = { id: 'SUB-' + sid++, type: 'sub', x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d, r: 5 };
      nodes.push(s); subs.push(s); links.push([c, s, 'link']);
      const nl = ri(o.leaves[0], o.leaves[1]);
      for (let k = 0; k < nl; k++) {
        const b = a + rr(-1.1, 1.1), e = rr(12, 24) * sc;
        const l = { id: 'EDGE-' + eid++, type: 'leaf', x: s.x + Math.cos(b) * e, y: s.y + Math.sin(b) * e, r: 2.5 };
        nodes.push(l); links.push([s, l, 'leaf']);
      }
    }
  }
  for (const n of nodes) { n.x = Math.max(16, Math.min(w - 16, n.x)); n.y = Math.max(16, Math.min(h - 16, n.y)); }
  const crit = subs[Math.min(o.alertSub || 3, subs.length - 1)];
  crit.id = 'SUB-114'; crit.status = 'critical';
  subs[Math.min((o.alertSub || 3) + 9, subs.length - 1)].status = 'warning';
  const leaves = nodes.filter(n => n.type === 'leaf');
  leaves[7].status = 'critical'; leaves[23].status = 'warning'; leaves[41 % leaves.length].status = 'serious';
  return { nodes, links, crit };
}

async function drawGraph(p, w, h, o) {
  const g = genGraph(w, h, o);
  const Lf = BOX('Links', w, h); at(p, Lf, 0, 0);
  const Nf = BOX('Nodes', w, h); at(p, Nf, 0, 0);
  const sel = o.select ? g.crit : null;
  for (const [a, b, k] of g.links) {
    const hl = sel && (a === sel || b === sel);
    const pts = [[a.x, a.y], [b.x, b.y]];
    if (k === 'backbone') poly(Lf, pts, 'accent/default', 2, { dash: [6, 4], name: 'Backbone ' + a.id + '-' + b.id });
    else if (hl) poly(Lf, pts, 'accent/default', 2, { name: 'Link (selected)' });
    else poly(Lf, pts, 'border/strong', k === 'link' ? 1.25 : 1, { op: k === 'link' ? 0.95 : 0.6, name: k === 'link' ? 'Link' : 'Leaf link' });
  }
  for (const n of g.nodes) {
    let tok = n.type === 'core' ? 'accent/default' : n.type === 'sub' ? 'series/1' : 'text/muted';
    if (n.status) { tok = 'status/' + n.status; ring(Nf, n.x, n.y, n.r + 5, tok, 1.5, 0.5); }
    dot(Nf, n.x, n.y, n.r, tok, { ring: n.type === 'leaf' ? null : 'bg/surface', ringW: n.type === 'core' ? 2 : 1.5, name: n.id });
  }
  if (sel) ring(Nf, sel.x, sel.y, sel.r + 10, 'accent/default', 2);
  if (o.labels) {
    for (const n of g.nodes.filter(n => n.type === 'core')) at(Nf, await T(n.id, 'Data/Mono', 'text/secondary'), n.x + 12, n.y - 20);
  }
  await callout(Nf, Math.min(g.crit.x + 16, w - 190), Math.max(g.crit.y - 40, 8), 'SUB-114 · 132 MW', 'status/critical');
  return g;
}

async function graphLegend(p, x, y) {
  const l = AL('Graph legend', { dir: 'HORIZONTAL', pad: [6, 10], gap: 14, cross: 'CENTER', fill: 'bg/surface', fillOp: 0.92, radius: 6, stroke: 'border/default' });
  for (const [name, tok] of [['Core router', 'accent/default'], ['Substation', 'series/1'], ['Edge device', 'text/muted'], ['Alerting', 'status/critical']]) {
    const g = AL(name, { dir: 'HORIZONTAL', gap: 6, cross: 'CENTER' });
    add(g, mkDot(8, tok));
    add(g, await T(name, 'Body/Small', 'text/secondary'));
    add(l, g);
  }
  const bb = AL('Backbone', { dir: 'HORIZONTAL', gap: 6, cross: 'CENTER' });
  const ln = BOX('Swatch', 16, 8); poly(ln, [[0, 4], [16, 4]], 'accent/default', 2, { dash: [4, 3] }); add(bb, ln);
  add(bb, await T('Backbone flow', 'Body/Small', 'text/secondary'));
  add(l, bb);
  at(p, l, x, y);
  return l;
}

async function drawMap(p, w, h, o) {
  o = o || {};
  srand(o.seed || 21);
  const m = BOX('Map', w, h, { fill: 'map/land', clip: true }); at(p, m, 0, 0);
  for (let x = 40; x < w; x += 40) poly(m, [[x, 0], [x, h]], 'chart/grid', 1, { op: 0.6, name: 'Graticule' });
  for (let y = 40; y < h; y += 40) poly(m, [[0, y], [w, y]], 'chart/grid', 1, { op: 0.6, name: 'Graticule' });
  poly(m, blob(w * 1.02, h * 1.08, w * 0.42, h * 0.36, 20, 0.15), null, 0, { close: true, fill: 'map/water', name: 'Sea' });
  poly(m, blob(w * 0.26, h * 0.22, 46, 28, 14, 0.18), null, 0, { close: true, fill: 'map/water', name: 'Lake' });
  poly(m, smooth([[w * 0.3, h * 0.27], [w * 0.38, h * 0.38], [w * 0.5, h * 0.44], [w * 0.58, h * 0.58], [w * 0.7, h * 0.72], [w * 0.8, h * 0.8]], 6), 'map/water', 7, { name: 'River' });
  const roads = [
    [[0, h * 0.62], [w * 0.35, h * 0.55], [w * 0.7, h * 0.48], [w, h * 0.4]],
    [[w * 0.18, 0], [w * 0.22, h * 0.5], [w * 0.15, h]],
    [[w * 0.55, 0], [w * 0.6, h * 0.35], [w * 0.78, h * 0.56], [w * 0.86, h]],
  ];
  for (const r of roads) poly(m, smooth(r, 6), 'map/road', 3.5, { name: 'Major road' });
  for (let i = 0; i < 9; i++) {
    const x1 = rr(0, w), y1 = rr(0, h);
    poly(m, [[x1, y1], [x1 + rr(-120, 120), y1 + rr(-80, 80)]], 'map/road', 1.5, { name: 'Minor road' });
  }
  poly(m, blob(w * 0.56, h * 0.5, w * 0.3, h * 0.32, 10, 0.12), 'accent/default', 1.5, { close: true, fill: 'accent/default', fillOp: 0.05, dash: [6, 4], op: 0.8, name: 'Region: East corridor' });
  const assets = [];
  for (let i = 0; i < 14; i++) {
    const a = rr(0, Math.PI * 2), d = Math.sqrt(rnd());
    assets.push({ x: w * 0.56 + Math.cos(a) * w * 0.26 * d, y: h * 0.5 + Math.sin(a) * h * 0.28 * d });
  }
  for (let i = 0; i < assets.length; i++) {
    const a = assets[i];
    const near = assets.map((b, j) => ({ b, j, d: Math.hypot(a.x - b.x, a.y - b.y) })).filter(q => q.j > i).sort((q1, q2) => q1.d - q2.d).slice(0, 2);
    for (const q of near) {
      const active = (i + q.j) % 4 === 0;
      poly(m, [[a.x, a.y], [q.b.x, q.b.y]], active ? 'accent/default' : 'border/strong', active ? 2 : 1.5, { dash: active ? [6, 4] : null, name: active ? 'Link (active)' : 'Link' });
    }
  }
  assets.forEach((a, i) => {
    const tok = i === 0 ? 'status/critical' : i === 5 ? 'status/warning' : 'series/1';
    if (i === 0) ring(m, a.x, a.y, 13, tok, 1.5, 0.5);
    dot(m, a.x, a.y, 6, tok, { ring: 'bg/surface', ringW: 2, name: i === 0 ? 'SUB-114' : 'Asset' });
  });
  const cx = w * 0.2, cy = h * 0.72;
  dot(m, cx, cy, 17, 'accent/default', { op: 0.18, name: 'Cluster' });
  ring(m, cx, cy, 17, 'accent/default', 1.5);
  const ct = await T('24', 'Data/Mono Strong', 'text/primary'); at(m, ct, cx - ct.width / 2, cy - 8);
  await callout(m, Math.min(assets[0].x + 14, w - 180), Math.max(assets[0].y - 38, 8), 'SUB-114 · 132 MW', 'status/critical');
  const ctr = AL('Map controls', { dir: 'VERTICAL', gap: 6 });
  add(ctr, await iconBtn('Plus')); add(ctr, await iconBtn('Minus')); add(ctr, await iconBtn('Layers'));
  at(m, ctr, w - 44, 12);
  poly(m, [[16, h - 18], [96, h - 18]], 'text/secondary', 2, { name: 'Scale bar' });
  poly(m, [[16, h - 23], [16, h - 13]], 'text/secondary', 2); poly(m, [[96, h - 23], [96, h - 13]], 'text/secondary', 2);
  at(m, await T('2 km', 'Data/Mono', 'text/secondary'), 104, h - 26);
  const note = await T('Synthetic map data', 'Body/Small', 'text/muted'); at(m, note, w - note.width - 12, h - 24);
  return m;
}

// orthographic projection for the globe
function proj(lat, lon, cx, cy, R, alt) {
  const k = Math.PI / 180, lat0 = 30 * k, lon0 = -50 * k;
  const f = lat * k, l = lon * k; alt = alt || 1;
  const cosc = Math.sin(lat0) * Math.sin(f) + Math.cos(lat0) * Math.cos(f) * Math.cos(l - lon0);
  let x = R * alt * Math.cos(f) * Math.sin(l - lon0);
  let y = R * alt * (Math.cos(lat0) * Math.sin(f) - Math.sin(lat0) * Math.cos(f) * Math.cos(l - lon0));
  const outside = x * x + y * y > R * R;
  const v = cosc > 0 || outside;
  return { x: cx + x, y: cy - y, v, cosc };
}
function runs(samples) {
  const out = []; let cur = [];
  for (const s of samples) { if (s.v) cur.push([s.x, s.y]); else { if (cur.length > 1) out.push(cur); cur = []; } }
  if (cur.length > 1) out.push(cur);
  return out;
}
const LAND = {
  'North America': [[70, -160], [71, -125], [70, -100], [74, -85], [62, -75], [58, -64], [47, -53], [44, -66], [41, -70], [35, -76], [30, -81], [25, -80], [29, -90], [26, -97], [19, -96], [21, -87], [15, -88], [9, -79], [16, -95], [23, -106], [31, -113], [34, -120], [40, -124], [48, -125], [56, -134], [60, -146], [57, -158], [64, -166]],
  'South America': [[12, -72], [10, -62], [5, -52], [-2, -44], [-8, -35], [-15, -39], [-23, -42], [-34, -53], [-39, -62], [-47, -66], [-54, -68], [-52, -75], [-41, -73], [-30, -71], [-18, -70], [-6, -81], [1, -80], [8, -77]],
  Greenland: [[83, -35], [80, -68], [76, -71], [70, -54], [60, -44], [65, -38], [70, -22], [77, -18]],
  Europe: [[71, 26], [69, 40], [60, 32], [55, 38], [46, 38], [41, 29], [37, 22], [39, 18], [42, 13], [44, 8], [42, 3], [36, -5], [38, -9], [43, -9], [48, -5], [51, 2], [54, 8], [57, 8], [58, 6], [63, 9], [68, 15]],
  Britain: [[58.6, -5], [57, -2], [53, 0.5], [51, 1.3], [50.2, -5.5], [53.5, -4.5], [56, -6]],
  Africa: [[37, 10], [32, 22], [31, 32], [22, 37], [12, 44], [11, 51], [2, 45], [-5, 40], [-15, 41], [-26, 33], [-34, 26], [-34, 18], [-23, 14], [-12, 13], [-5, 12], [4, 9], [5, -4], [7, -12], [15, -17], [21, -17], [28, -13], [35, -6]],
};
function densify(poly0, steps) {
  const out = [];
  for (let i = 0; i < poly0.length; i++) {
    const a = poly0[i], b = poly0[(i + 1) % poly0.length];
    for (let s = 0; s < steps; s++) out.push([a[0] + ((b[0] - a[0]) * s) / steps, a[1] + ((b[1] - a[1]) * s) / steps]);
  }
  return out;
}
function vec(lat, lon) { const k = Math.PI / 180; return [Math.cos(lat * k) * Math.cos(lon * k), Math.cos(lat * k) * Math.sin(lon * k), Math.sin(lat * k)]; }
function unvec(v) { const k = 180 / Math.PI; return [Math.asin(Math.max(-1, Math.min(1, v[2]))) * k, Math.atan2(v[1], v[0]) * k]; }

async function drawGlobe(p, cx, cy, R, sites, arcs) {
  const g = BOX('Globe', p.width, p.height); at(p, g, 0, 0);
  dot(g, cx, cy, R + 22, 'accent/default', { op: 0.05, name: 'Atmosphere' });
  dot(g, cx, cy, R + 8, 'accent/default', { op: 0.07, name: 'Atmosphere' });
  dot(g, cx, cy, R, 'globe/ocean', { name: 'Ocean' });
  ring(g, cx, cy, R, 'accent/default', 1, 0.35);
  for (let lat = -60; lat <= 75; lat += 15) {
    const s = []; for (let lon = -180; lon <= 180; lon += 4) s.push(proj(lat, lon, cx, cy, R));
    for (const r of runs(s)) poly(g, r, 'globe/grid', 1, { name: 'Latitude ' + lat });
  }
  for (let lon = -180; lon < 180; lon += 15) {
    const s = []; for (let lat = -88; lat <= 88; lat += 4) s.push(proj(lat, lon, cx, cy, R));
    for (const r of runs(s)) poly(g, r, 'globe/grid', 1, { name: 'Longitude ' + lon });
  }
  for (const name of Object.keys(LAND)) {
    const pts = densify(LAND[name], 4).map(([la, lo]) => {
      const q = proj(la, lo, cx, cy, R);
      if (q.cosc > 0) return [q.x, q.y];
      const dx = q.x - cx, dy = q.y - cy, d = Math.hypot(dx, dy) || 1;
      return [cx + (dx / d) * R, cy + (dy / d) * R];
    });
    poly(g, pts, 'globe/grid', 1, { close: true, fill: 'globe/land', name: name });
  }
  for (const a of arcs) {
    const A = vec(sites[a[0]].lat, sites[a[0]].lon), B = vec(sites[a[1]].lat, sites[a[1]].lon);
    const om = Math.acos(Math.max(-1, Math.min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2])));
    const s = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40, s1 = Math.sin((1 - t) * om) / Math.sin(om), s2 = Math.sin(t * om) / Math.sin(om);
      const [la, lo] = unvec([A[0] * s1 + B[0] * s2, A[1] * s1 + B[1] * s2, A[2] * s1 + B[2] * s2]);
      s.push(proj(la, lo, cx, cy, R, 1 + 0.22 * Math.sin(Math.PI * t) * Math.min(1, om)));
    }
    const tok = a[2] === 'warning' ? 'status/warning' : 'accent/default';
    for (const r of runs(s)) poly(g, r, tok, 2, { dash: [7, 5], name: 'Arc ' + sites[a[0]].name + ' - ' + sites[a[1]].name });
    const m = s[Math.round(s.length * 0.6)];
    if (m.v) dot(g, m.x, m.y, 3.5, tok, { ring: 'bg/surface', ringW: 1.5, name: 'Packet' });
  }
  for (const st of sites) {
    const q = proj(st.lat, st.lon, cx, cy, R);
    if (!q.v) continue;
    const tok = 'status/' + st.status;
    if (st.status !== 'good') ring(g, q.x, q.y, 13, tok, 1.5, 0.5);
    dot(g, q.x, q.y, 6, tok, { ring: 'bg/surface', ringW: 2, name: st.name });
    const lb = AL('Label/' + st.name, { dir: 'HORIZONTAL', pad: [2, 6], radius: 4, fill: 'bg/surface', fillOp: 0.9, stroke: 'border/default' });
    add(lb, await T(st.name, 'Body/Small', 'text/primary'));
    at(g, lb, q.x + 10, q.y - 26);
  }
  return g;
}

// ---------- KPI tile ----------
async function kpi(p, x, y, w, h, label, value, sub, o) {
  o = o || {};
  const b = BOX('KPI/' + label, w, h, { fill: 'bg/surface', radius: 10, stroke: 'border/default' });
  at(p, b, x, y);
  at(b, await T(label, 'Label/Caption', 'text/secondary'), 16, 14);
  at(b, await T(value, 'Data/Hero'), 16, 32);
  at(b, await T(sub, 'Body/Small', 'text/secondary'), 16, 70);
  if (o.spark) {
    const d = o.spark, n = d.length, min = Math.min.apply(null, d), max = Math.max.apply(null, d);
    const X = i => w - 128 + (112 * i) / (n - 1), Y = v => 58 - (34 * (v - min)) / (max - min || 1);
    poly(b, d.map((v, i) => [X(i), Y(v)]), o.tok || 'series/1', 2, { name: 'Sparkline' });
    dot(b, X(n - 1), Y(d[n - 1]), 3.5, o.tok || 'series/1', { ring: 'bg/surface', ringW: 1.5 });
  }
  if (o.stack) {
    const total = o.stack.reduce((s, q) => s + q[0], 0);
    let xx = w - 128; const bw = 112 - 2 * (o.stack.length - 1);
    for (const [v, tok] of o.stack) { const ww = (bw * v) / total; rect(b, xx, 38, ww, 10, tok, { r: 3 }); xx += ww + 2; }
  }
  return b;
}

// ---------- screens ----------
const SER = () => [
  { name: 'Feeder A', tok: 'series/1' },
  { name: 'Feeder B', tok: 'series/2' },
  { name: 'Feeder C', tok: 'series/3' },
];

async function screenConsole(theme) {
  srand(11);
  const f = await Shell('01 Console — ' + theme, 0, theme);
  const tw = (1344 - 48) / 4;
  await kpi(f, 80, 72, tw, 96, 'Assets online', '1,284', 'of 1,302 · 18 offline', { spark: walk(30, 60, 10, 30, 90) });
  await kpi(f, 80 + (tw + 16), 72, tw, 96, 'Active alerts', '7', '2 critical · 3 serious · 2 warning', { stack: [[2, 'status/critical'], [3, 'status/serious'], [2, 'status/warning']] });
  await kpi(f, 80 + 2 * (tw + 16), 72, tw, 96, 'Median link latency', '38 ms', 'p95 212 ms · last 15 min', { spark: walk(30, 40, 12, 10, 80) });
  await kpi(f, 80 + 3 * (tw + 16), 72, tw, 96, 'Grid load', '71%', '4,812 of 6,750 MW capacity', { spark: walk(30, 50, 8, 30, 80) });

  const tb = await Panel(f, 80, 184, 820, 400, 'Network topology', [await T('10,240 nodes · 60 fps', 'Data/Mono', 'text/secondary'), await seg(['Force', 'Hierarchy', 'Radial'], 0, 'Layout')], { sub: 'Live · WebGL' });
  await drawGraph(tb, 820, 356, { seed: 5, clusters: 6, subs: [5, 7], leaves: [3, 6], sd: [38, 62], rx: 0.33, ry: 0.3, alertSub: 3, labels: true });
  await graphLegend(tb, 12, 356 - 44);
  await cursor(tb, 560, 96, 'Maya R.', 'series/1');
  await cursor(tb, 250, 230, 'Dev K.', 'series/2');

  const mb = await Panel(f, 916, 184, 508, 400, 'Asset map', [await chip('East corridor', 'accent/default')], { sub: 'MapLibre + deck.gl' });
  await drawMap(mb, 508, 356, { seed: 21 });

  srand(31);
  const ser = SER();
  ser[0].data = walk(60, 96, 9, 40, 140); ser[1].data = walk(60, 70, 8, 20, 140); ser[2].data = walk(60, 44, 7, 10, 140);
  const lg = await legend(ser);
  const cb = await Panel(f, 80, 600, 820, 284, 'Feeder load', [lg, await seg(['5m', '15m', '1h'], 1, 'Time range')], { sub: 'MW · last 15 min' });
  await lineChart(cb, 12, 8, 796, 224, ser, {
    yMax: 150, ticks: [0, 50, 100, 150], endLabels: true, unit: ' MW',
    xLabels: [[0, '11:35'], [12, '11:38'], [24, '11:41'], [36, '11:44'], [48, '11:47'], [59, '11:50']],
    cross: 44, crossLabel: '11:46:00',
  });

  const ab = await Panel(f, 916, 600, 508, 284, 'Alerts', [await chip('7 open')], { list: true });
  const alerts = [
    ['Critical', 'Critical', 'Feeder overload on SUB-114', '11:49:52 · East corridor'],
    ['Serious', 'Serious', 'Link latency above 250 ms on LNK-2207', '11:48:10 · CORE-02 to SUB-131'],
    ['Warning', 'Warning', 'Transformer temperature rising, TX-031', '11:46:37 · Harbor district'],
    ['Good', 'Recovered', 'SUB-087 back online', '11:44:05 · North ridge'],
  ];
  for (const [k, lbl, title, meta] of alerts) {
    const row = AL('Alert/' + title, { dir: 'HORIZONTAL', pad: [10, 16], gap: 12, cross: 'CENTER' });
    row.strokes = [P('border/default')]; row.strokeAlign = 'INSIDE';
    row.strokeTopWeight = 0; row.strokeLeftWeight = 0; row.strokeRightWeight = 0; row.strokeBottomWeight = 1;
    const bc = AL('Badge slot', { dir: 'HORIZONTAL', w: 96 }); add(bc, badge(k, lbl)); add(row, bc);
    const col = AL('Text', { dir: 'VERTICAL', gap: 2 });
    add(col, await T(title, 'Body/Strong'));
    add(col, await T(meta, 'Data/Mono', 'text/muted'));
    add(row, col, { grow: true });
    add(row, icon('Chevron', 'text/muted'));
    add(ab, row, { fillW: true });
  }
  return f;
}

async function section(parent, title, w) {
  const s = AL('Section/' + title, { dir: 'VERTICAL', w, pad: 16, gap: 12 });
  s.strokes = [P('border/default')]; s.strokeAlign = 'INSIDE';
  s.strokeTopWeight = 0; s.strokeLeftWeight = 0; s.strokeRightWeight = 0; s.strokeBottomWeight = 1;
  add(s, await T(title, 'Label/Caption', 'text/secondary'));
  add(parent, s);
  return s;
}
async function slider(parent, label, value, frac, w) {
  const s = AL('Slider/' + label, { dir: 'VERTICAL', gap: 6, w });
  const row = AL('Row', { dir: 'HORIZONTAL', main: 'SPACE_BETWEEN', w });
  add(row, await T(label, 'Body/Small', 'text/secondary'));
  add(row, await T(value, 'Data/Mono', 'text/primary'));
  add(s, row);
  const tr = BOX('Track', w, 16);
  rect(tr, 0, 6, w, 4, 'bg/raised', { r: 2 });
  rect(tr, 0, 6, w * frac, 4, 'accent/default', { r: 2 });
  dot(tr, w * frac, 8, 7, 'bg/surface', { ring: 'accent/default', ringW: 2, name: 'Thumb' });
  add(s, tr);
  add(parent, s);
}
async function checkRow(parent, label, count, tok, on, w) {
  const r = AL('Filter/' + label, { dir: 'HORIZONTAL', gap: 8, cross: 'CENTER', w });
  const b = AL('Checkbox', { dir: 'HORIZONTAL', w: 16, h: 16, radius: 4, main: 'CENTER', cross: 'CENTER', fill: on ? 'accent/default' : null });
  if (on) { const c = icon('Check', 'text/on-accent'); c.rescale(0.7); add(b, c); } else stroke(b, 'border/strong', 1.5);
  add(r, b);
  add(r, mkDot(8, tok));
  add(r, await T(label, 'Body/Default'), { grow: true });
  add(r, await T(count, 'Data/Mono', 'text/muted'));
  add(parent, r);
}
async function kv(parent, k, v, w) {
  const r = AL('KV/' + k, { dir: 'HORIZONTAL', main: 'SPACE_BETWEEN', cross: 'CENTER', w });
  add(r, await T(k, 'Body/Small', 'text/secondary'));
  add(r, await T(v, 'Data/Mono', 'text/primary'));
  add(parent, r);
}

async function screenTopology(theme) {
  const f = await Shell('02 Topology — ' + theme, 1, theme);
  // left: controls
  const left = AL('Graph controls', { dir: 'VERTICAL', w: 280, h: 812, fill: 'bg/surface', radius: 10, clip: true, stroke: 'border/default' });
  at(f, left, 80, 72);
  const s1 = await section(left, 'Force layout', 280);
  await slider(s1, 'Link distance', '48 px', 0.42, 248);
  await slider(s1, 'Repulsion', '-220', 0.64, 248);
  await slider(s1, 'Gravity', '0.08', 0.18, 248);
  add(s1, await seg(['Worker: on', 'Main thread'], 0, 'Simulation thread'));
  const s2 = await section(left, 'Filter', 280);
  await checkRow(s2, 'Core routers', '24', 'accent/default', true, 248);
  await checkRow(s2, 'Substations', '312', 'series/1', true, 248);
  await checkRow(s2, 'Edge devices', '9,904', 'text/muted', true, 248);
  await checkRow(s2, 'Healthy links', '18,604', 'border/strong', false, 248);
  await checkRow(s2, 'Alerting only', '19', 'status/critical', false, 248);
  const s3 = await section(left, 'Renderer', 280);
  for (const [k, v] of [['Nodes', '10,240'], ['Edges', '18,912'], ['Draw calls', '3'], ['GPU memory', '41 MB'], ['Frame time (p95)', '6.8 ms']]) await kv(s3, k, v, 248);
  srand(77);
  const ft = BOX('Frame time chart', 248, 72);
  const bars = 40;
  rect(ft, 0, 71, 248, 1, 'chart/axis');
  for (let i = 0; i < bars; i++) { const v = rr(3, 7.5) + (i === 28 ? 6 : 0); const hh = (v / 20) * 64; rect(ft, i * 6.2, 71 - hh, 4.2, hh, 'series/1', { r: 1, name: 'Frame ' + i }); }
  const by = 71 - (16.7 / 20) * 64;
  poly(ft, [[0, by], [248, by]], 'text/muted', 1, { dash: [3, 3], name: 'Budget 16.7 ms' });
  add(s3, ft);
  add(s3, await T('Frame time per frame (ms) · dashed line = 16.7 ms budget', 'Body/Small', 'text/secondary', { w: 248 }));

  // center: canvas
  const cv = BOX('Graph canvas', 712, 812, { fill: 'bg/surface', radius: 10, clip: true, stroke: 'border/default' });
  at(f, cv, 376, 72);
  const g = await drawGraph(cv, 712, 812, { seed: 9, clusters: 8, subs: [6, 8], leaves: [4, 7], sd: [52, 86], rx: 0.3, ry: 0.32, alertSub: 4, labels: true, select: true, scale: 1.15 });
  const tbar = AL('Canvas toolbar', { dir: 'HORIZONTAL', gap: 8, cross: 'CENTER' });
  add(tbar, await searchField(220, 'Find node or link'));
  add(tbar, await seg(['Force', 'Hierarchy', 'Radial'], 0, 'Layout'));
  add(tbar, btn('Secondary', 'Fit to view'));
  at(cv, tbar, 16, 16);
  const zoom = AL('Zoom controls', { dir: 'VERTICAL', gap: 6 });
  add(zoom, await iconBtn('Plus')); add(zoom, await iconBtn('Minus')); add(zoom, await iconBtn('Fit'));
  at(cv, zoom, 16, 812 - 16 - 108);
  const mm = BOX('Minimap', 180, 112, { fill: 'bg/raised', radius: 8, clip: true, stroke: 'border/default' });
  const sx = 180 / 712, sy = 112 / 812;
  for (const n of g.nodes) if (n.type !== 'leaf') dot(mm, n.x * sx, n.y * sy, n.type === 'core' ? 2 : 1.2, n.status ? 'status/' + n.status : n.type === 'core' ? 'accent/default' : 'series/1');
  const vp = figma.createRectangle(); mm.appendChild(vp); vp.x = 34; vp.y = 20; vp.resize(96, 64); vp.fills = []; stroke(vp, 'accent/default', 1.5); vp.cornerRadius = 3; vp.name = 'Viewport';
  const vpt = rect(mm, 34, 20, 96, 64, 'accent/default', { r: 3, op: 0.08, name: 'Viewport tint' }); mm.insertChild(mm.children.indexOf(vp), vpt);
  at(cv, mm, 712 - 196, 812 - 128);
  await graphLegend(cv, 64, 812 - 52);
  await cursor(cv, 420, 260, 'Maya R.', 'series/1');

  // right: inspector
  const ins = AL('Inspector', { dir: 'VERTICAL', w: 320, h: 812, fill: 'bg/surface', radius: 10, clip: true, stroke: 'border/default' });
  at(f, ins, 1104, 72);
  const hd = AL('Inspector header', { dir: 'VERTICAL', w: 320, pad: 16, gap: 6 });
  const tr = AL('Title row', { dir: 'HORIZONTAL', gap: 10, cross: 'CENTER' });
  add(tr, await T('SUB-114', 'Title/Large')); add(tr, badge('Critical', 'Critical'));
  add(hd, tr);
  add(hd, await T('Northgate East substation · selected', 'Body/Default', 'text/secondary'));
  add(ins, hd);
  divider(ins);
  const kvs = AL('Properties', { dir: 'VERTICAL', w: 320, pad: 16, gap: 10 });
  for (const [k, v] of [['Type', 'Substation'], ['Region', 'East corridor'], ['Firmware', '4.2.1'], ['Uptime', '41d 06h'], ['Links', '14'], ['Last message', '11:49:52.118']]) await kv(kvs, k, v, 288);
  add(ins, kvs);
  divider(ins);
  const mc = AL('Load chart', { dir: 'VERTICAL', w: 320, pad: 16, gap: 8 });
  const mh = AL('Chart header', { dir: 'HORIZONTAL', w: 288, main: 'SPACE_BETWEEN', cross: 'CENTER' });
  add(mh, await T('Load, last 15 min (MW)', 'Heading/Panel'));
  const key = AL('Limit key', { dir: 'HORIZONTAL', gap: 6, cross: 'CENTER' });
  const ks = BOX('Swatch', 16, 8); poly(ks, [[0, 4], [16, 4]], 'status/critical', 1.5, { dash: [4, 3] }); add(key, ks);
  add(key, await T('Limit 120', 'Body/Small', 'text/secondary'));
  add(mh, key);
  add(mc, mh);
  srand(41);
  const ld = walk(40, 104, 7, 80, 118).map((v, i) => (i > 30 ? v + (i - 30) * 2.4 : v));
  const ch = BOX('Chart', 288, 120);
  await lineChart(ch, 0, 0, 288, 120, [{ name: 'Load', tok: 'series/1', data: ld }], { yMax: 150, ticks: [0, 75, 150], threshold: 120, left: 32 });
  add(mc, ch);
  add(ins, mc);
  divider(ins);
  const ln = AL('Connected links', { dir: 'VERTICAL', w: 320, pad: 16, gap: 10 });
  add(ln, await T('Connected links', 'Heading/Panel'));
  for (const [id, to, ms, k] of [['LNK-2207', 'CORE-02', '248 ms', 'Serious'], ['LNK-2211', 'SUB-131', '31 ms', 'Good'], ['LNK-2215', 'EDGE-5512', '64 ms', 'Warning']]) {
    const r = AL('Link/' + id, { dir: 'HORIZONTAL', w: 288, gap: 8, cross: 'CENTER' });
    const c = AL('Ids', { dir: 'VERTICAL', gap: 2 });
    add(c, await T(id, 'Data/Mono Strong')); add(c, await T('to ' + to + ' · ' + ms, 'Data/Mono', 'text/muted'));
    add(r, c, { grow: true });
    add(r, badge(k, k === 'Good' ? 'Healthy' : k));
    add(ln, r);
  }
  add(ins, ln);
  add(ins, spacer(), { grow: true });
  const act = AL('Actions', { dir: 'HORIZONTAL', w: 320, pad: 16, gap: 8 });
  add(act, btn('Primary', 'Open in replay', 'Action/Open in replay'), { grow: true });
  add(act, btn('Secondary', 'Acknowledge'), { grow: true });
  add(ins, act);
  return f;
}

async function screenReplay(theme) {
  const f = await Shell('03 Replay — ' + theme, 2, theme);
  const hd = AL('Incident header', { dir: 'HORIZONTAL', w: 1344, h: 64, pad: [0, 20], main: 'SPACE_BETWEEN', cross: 'CENTER', fill: 'bg/surface', radius: 10, stroke: 'border/default' });
  at(f, hd, 80, 72);
  const l = AL('Incident', { dir: 'VERTICAL', gap: 4 });
  const tr = AL('Title row', { dir: 'HORIZONTAL', gap: 10, cross: 'CENTER' });
  add(tr, await T('INC-2041 · Feeder overload, East corridor', 'Title/Large')); add(tr, badge('Critical', 'Critical'));
  add(l, tr);
  add(l, await T('Dec 10, 2026 · 11:42:10 to 11:51:30 CST · 2.1M messages recorded', 'Body/Small', 'text/secondary'));
  add(hd, l);
  const r = AL('Incident actions', { dir: 'HORIZONTAL', gap: 10, cross: 'CENTER' });
  add(r, await avatars([['TA', 'accent/default'], ['MR', 'series/1']]));
  add(r, btn('Secondary', 'Export clip'));
  add(r, btn('Primary', 'Share session'));
  add(hd, r);

  // video
  const vb = await Panel(f, 80, 152, 820, 440, 'CAM-07 · Substation East yard', [await seg(['Thermal', 'Visible'], 0, 'Feed')], { sub: 'Synced to playhead' });
  const v = BOX('Video frame', 820, 396, { clip: true }); v.fills = [RAW('#070A0D')]; at(vb, v, 0, 0);
  const HZ = 250;
  const sky = rect(v, 0, 0, 820, HZ, null, { raw: '#0E1620', name: 'Sky' });
  sky.fills = [{ type: 'GRADIENT_LINEAR', gradientTransform: [[0, 1, 0], [-1, 0, 1]], gradientStops: [{ position: 0, color: Object.assign(hex('#0B121A'), { a: 1 }) }, { position: 1, color: Object.assign(hex('#1C2A38'), { a: 1 }) }] }];
  rect(v, 0, HZ, 820, 396 - HZ, null, { raw: '#121A22', name: 'Ground' });
  // gravel yard in perspective
  for (let k = -8; k <= 8; k++) poly(v, [[410 + k * 18, HZ], [410 + k * 120, 396]], null, 1, { rawStroke: '#1A2430', name: 'Yard line' });
  for (const yy of [272, 300, 338, 388]) poly(v, [[0, yy], [820, yy]], null, 1, { rawStroke: '#1A2430', name: 'Yard line' });
  for (const x of [60, 270, 470, 700]) poly(v, [[x, HZ], [x, 70]], null, 3, { rawStroke: '#2C3A4A', name: 'Pole' });
  poly(v, [[60, 80], [270, 95], [470, 85], [700, 98], [820, 92]], null, 1.5, { rawStroke: '#3A4A5C', name: 'Line' });
  for (const [x, w, h] of [[110, 130, 96], [300, 150, 116], [530, 120, 86]]) {
    rect(v, x, HZ - h, w, h, null, { raw: '#263342', r: 4, name: 'Transformer' });
    for (let k = 0; k < 4; k++) rect(v, x + 10 + k * (w - 20) / 4, HZ - h - 18, 8, 18, null, { raw: '#324154', name: 'Bushing' });
    for (let k = 0; k < 5; k++) rect(v, x + 8 + k * (w - 16) / 5, HZ - h + 14, 4, h - 28, null, { raw: '#1F2A37', name: 'Cooling fin' });
  }
  poly(v, [[0, 276], [820, 276]], null, 2, { rawStroke: '#2C3A4A', dash: [3, 5], name: 'Fence' });
  // foreground switchgear and cable trench
  for (const [x, w] of [[24, 150], [646, 150]]) {
    rect(v, x, 300, w, 70, null, { raw: '#1D2834', r: 3, name: 'Switchgear' });
    for (let k = 0; k < 3; k++) rect(v, x + 10 + k * (w - 20) / 3, 310, (w - 40) / 3, 50, null, { raw: '#253241', r: 2, name: 'Cabinet door' });
  }
  rect(v, 190, 352, 440, 10, null, { raw: '#0E141B', r: 2, name: 'Cable trench' });
  const hot = figma.createEllipse(); v.appendChild(hot); hot.resize(180, 140); hot.x = 285; hot.y = 110; hot.name = 'Thermal hotspot';
  hot.fills = [{ type: 'GRADIENT_RADIAL', gradientTransform: [[1, 0, 0], [0, 1, 0]], gradientStops: [
    { position: 0, color: { r: 1, g: 0.86, b: 0.45, a: 0.95 } }, { position: 0.35, color: { r: 0.96, g: 0.45, b: 0.16, a: 0.8 } }, { position: 1, color: { r: 0.6, g: 0.1, b: 0.1, a: 0 } }] }];
  const box = figma.createRectangle(); v.appendChild(box); box.x = 305; box.y = 120; box.resize(140, 120); box.fills = []; box.strokes = [RAW('#DC3C3D')]; box.strokeWeight = 2; box.name = 'Detection box';
  const tag = AL('Detection label', { dir: 'HORIZONTAL', pad: [3, 8], radius: 4 }); tag.fills = [RAW('#000000', 0.72)];
  add(tag, await T('Hotspot 94 °C · TX-114A', 'Data/Mono Strong', null, { raw: '#FFFFFF' }));
  at(v, tag, 305, 96);
  const ts = AL('Timestamp', { dir: 'HORIZONTAL', pad: [4, 8], radius: 4, gap: 8, cross: 'CENTER' }); ts.fills = [RAW('#000000', 0.6)];
  const rec = figma.createEllipse(); rec.resize(8, 8); rec.fills = [RAW('#DC3C3D')]; add(ts, rec);
  add(ts, await T('2026-12-10 11:48:27.412', 'Data/Mono', null, { raw: '#FFFFFF' }));
  at(v, ts, 16, 16);
  // camera telemetry and thermal scale
  const meta = AL('Camera info', { dir: 'HORIZONTAL', pad: [4, 8], radius: 4 }); meta.fills = [RAW('#000000', 0.6)];
  add(meta, await T('CAM-07 · thermal · 640×480 · 30 fps', 'Data/Mono', null, { raw: '#FFFFFF' }));
  at(v, meta, 16, 396 - 36);
  const scale = AL('Thermal scale', { dir: 'HORIZONTAL', pad: [6, 8], gap: 8, radius: 4, cross: 'CENTER' }); scale.fills = [RAW('#000000', 0.6)];
  add(scale, await T('20 °C', 'Data/Mono', null, { raw: '#FFFFFF' }));
  const bar = figma.createRectangle(); bar.resize(120, 8); bar.cornerRadius = 2; bar.name = 'Palette';
  bar.fills = [{ type: 'GRADIENT_LINEAR', gradientTransform: [[1, 0, 0], [0, 1, 0]], gradientStops: [
    { position: 0, color: { r: 0.1, g: 0.1, b: 0.35, a: 1 } }, { position: 0.4, color: { r: 0.6, g: 0.1, b: 0.4, a: 1 } }, { position: 0.7, color: { r: 0.96, g: 0.45, b: 0.16, a: 1 } }, { position: 1, color: { r: 1, g: 0.92, b: 0.6, a: 1 } }] }];
  add(scale, bar);
  add(scale, await T('100 °C', 'Data/Mono', null, { raw: '#FFFFFF' }));
  at(v, scale, 820 - 16 - 236, 396 - 38);
  scale.x = 820 - 16 - scale.width;
  const sim = await T('Simulated footage', 'Body/Small', null, { raw: '#C9D3DD' }); at(v, sim, 820 - sim.width - 16, 20);

  // event log
  const eb = await Panel(f, 916, 152, 508, 440, 'Event log', [await chip('Filtered: SUB-114')], { list: true });
  const evs = [
    ['11:42:10', 'Good', 'Healthy', 'Recording started'],
    ['11:44:51', 'Warning', 'Warning', 'Feeder A load above 100 MW'],
    ['11:46:02', 'Warning', 'Warning', 'TX-114A temperature 78 °C'],
    ['11:47:40', 'Serious', 'Serious', 'LNK-2207 latency 248 ms'],
    ['11:48:27', 'Critical', 'Critical', 'Feeder A above 120 MW limit'],
    ['11:48:31', 'Critical', 'Critical', 'Thermal hotspot detected, CAM-07'],
    ['11:49:52', 'Serious', 'Serious', 'Automatic load shed, 18 MW'],
    ['11:51:30', 'Good', 'Healthy', 'Feeder A back under limit'],
  ];
  for (const [t, k, lbl, txt] of evs) {
    const cur = t === '11:48:27';
    const row = AL('Event ' + t, { dir: 'HORIZONTAL', pad: [9, 16], gap: 12, cross: 'CENTER', fill: cur ? 'accent/default' : null, fillOp: 0.1 });
    if (cur) { const bar = figma.createRectangle(); bar.name = 'Current marker'; bar.resize(3, 38); fill(bar, 'accent/default'); add(row, bar, { abs: [0, 0] }); }
    add(row, await T(t, 'Data/Mono', cur ? 'text/primary' : 'text/muted'));
    const bc = AL('Badge slot', { dir: 'HORIZONTAL', w: 92 }); add(bc, badge(k, lbl)); add(row, bc);
    add(row, await T(txt, cur ? 'Body/Strong' : 'Body/Default'), { grow: true });
    add(eb, row, { fillW: true });
  }

  // timeline
  const ctr = AL('Playback', { dir: 'HORIZONTAL', gap: 8, cross: 'CENTER' });
  add(ctr, await iconBtn('StepBack'));
  const play = AL('Play', { dir: 'HORIZONTAL', w: 36, h: 36, radius: 18, main: 'CENTER', cross: 'CENTER', fill: 'accent/default' });
  add(play, icon('Pause', 'text/on-accent')); add(ctr, play);
  add(ctr, await iconBtn('StepForward'));
  add(ctr, await T('11:48:27 / 11:51:30', 'Data/Mono Strong'));
  const tser = SER();
  const tb = await Panel(f, 80, 608, 1344, 276, 'Timeline', [await legend(tser), ctr, await seg(['0.5×', '1×', '2×', '4×'], 2, 'Speed')], { sub: '9 min 20 s' });
  const TW = 1344, X0 = 152, X1 = TW - 24, N = 60;
  const X = i => X0 + ((X1 - X0) * i) / (N - 1);
  for (const [y, s] of [[16, 'Events'], [70, 'Feeder load (MW)'], [190, 'Overview']]) at(tb, await T(s, 'Body/Small', 'text/secondary'), 16, y);
  // event markers
  poly(tb, [[X0, 26], [X1, 26]], 'chart/grid', 1);
  const evIdx = [0, 17, 25, 35, 40, 41, 50, 59];
  evs.forEach((e, j) => {
    const d = figma.createRectangle(); tb.appendChild(d); d.resize(9, 9); fill(d, 'status/' + e[1].toLowerCase()); d.rotation = 45;
    d.x = X(evIdx[j]) - 6.36; d.y = 26; d.name = 'Event ' + e[0];
  });
  srand(55);
  const ser = SER();
  const spike = i => 46 * Math.exp(-Math.pow((i - 41) / 6, 2));
  ser[0].data = walk(N, 92, 6, 70, 110).map((v, i) => v + spike(i));
  ser[1].data = walk(N, 66, 6, 40, 90).map((v, i) => v + spike(i) * 0.3);
  ser[2].data = walk(N, 40, 5, 20, 60);
  await lineChart(tb, X0 - 40, 40, X1 - X0 + 40, 132, ser, {
    yMax: 160, ticks: [0, 80, 160], threshold: 120, thresholdLabel: 'Limit 120 MW', left: 40, right: 0,
    xLabels: [[0, '11:42'], [12, '11:44'], [24, '11:46'], [36, '11:48'], [48, '11:50'], [59, '11:51']],
  });
  rect(tb, X0, 192, X1 - X0, 32, 'bg/raised', { r: 6, name: 'Overview track' });
  poly(tb, ser[0].data.map((v, i) => [X(i), 220 - (v / 160) * 24]), 'text/muted', 1.5, { name: 'Overview line' });
  const win = figma.createRectangle(); tb.appendChild(win); win.x = X(30); win.y = 192; win.resize(X(52) - X(30), 32); win.fills = []; stroke(win, 'accent/default', 1.5); win.cornerRadius = 6; win.name = 'Selected window';
  rect(tb, X(30), 192, X(52) - X(30), 32, 'accent/default', { r: 6, op: 0.14, name: 'Selected window tint' });
  rect(tb, X(30) - 3, 198, 6, 20, 'accent/default', { r: 3, name: 'Handle' });
  rect(tb, X(52) - 3, 198, 6, 20, 'accent/default', { r: 3, name: 'Handle' });
  const ph = X(40);
  poly(tb, [[ph, 10], [ph, 224]], 'accent/default', 2, { name: 'Playhead' });
  dot(tb, ph, 10, 6, 'accent/default', { ring: 'bg/surface', ringW: 2, name: 'Playhead knob' });
  return f;
}

async function screenGlobe(theme) {
  const f = await Shell('04 Globe — ' + theme, 3, theme);
  const gb = await Panel(f, 80, 72, 900, 812, 'Fleet overview', [await seg(['Globe', 'Flat'], 0, 'Projection'), btn('Secondary', 'Reset view')], { sub: '6 regions · WebGL globe' });
  const sites = [
    { name: 'Upper Midwest', lat: 45, lon: -93.3, status: 'good' },
    { name: 'Mid-Atlantic', lat: 38.9, lon: -77, status: 'critical' },
    { name: 'Gulf Coast', lat: 29.8, lon: -95.4, status: 'good' },
    { name: 'Pacific Northwest', lat: 47.6, lon: -122.3, status: 'warning' },
    { name: 'North Sea', lat: 55.5, lon: 3, status: 'good' },
    { name: 'Iberia', lat: 40.4, lon: -3.7, status: 'good' },
  ];
  const arcs = [[0, 1], [0, 2], [0, 3], [1, 4], [1, 5, 'warning'], [2, 1], [4, 5]];
  await drawGlobe(gb, 450, 392, 318, sites, arcs);
  const stats = AL('Globe stats', { dir: 'HORIZONTAL', gap: 8 });
  add(stats, await chip('1,302 assets')); add(stats, await chip('7 inter-region links')); add(stats, await chip('Median 38 ms'));
  at(gb, stats, 16, 16);
  const lg = AL('Globe legend', { dir: 'VERTICAL', pad: 12, gap: 8, fill: 'bg/surface', fillOp: 0.92, radius: 8, stroke: 'border/default' });
  add(lg, await T('Site status', 'Label/Caption', 'text/secondary'));
  for (const [n, t] of [['Healthy', 'status/good'], ['Warning', 'status/warning'], ['Critical', 'status/critical']]) {
    const r = AL(n, { dir: 'HORIZONTAL', gap: 8, cross: 'CENTER' }); add(r, mkDot(8, t)); add(r, await T(n, 'Body/Small', 'text/secondary')); add(lg, r);
  }
  const ar = AL('Arc', { dir: 'HORIZONTAL', gap: 8, cross: 'CENTER' });
  const sw = BOX('Swatch', 16, 8); poly(sw, [[0, 4], [16, 4]], 'accent/default', 2, { dash: [4, 3] }); add(ar, sw);
  add(ar, await T('Data link (animated)', 'Body/Small', 'text/secondary')); add(lg, ar);
  at(gb, lg, 16, 768 - 16 - 132);
  const zc = AL('Globe controls', { dir: 'VERTICAL', gap: 6 });
  add(zc, await iconBtn('Plus')); add(zc, await iconBtn('Minus')); add(zc, await iconBtn('Fit'));
  at(gb, zc, 900 - 48, 768 - 16 - 108);
  await cursor(gb, 600, 300, 'Dev K.', 'series/2');

  const rp = await Panel(f, 996, 72, 428, 812, 'Regions', [await chip('6')], { list: true });
  const regions = [
    ['Mid-Atlantic', 'Critical', 'Critical', '226 assets · 3 alerts', '41 ms'],
    ['Pacific Northwest', 'Warning', 'Warning', '188 assets · 1 alert', '56 ms'],
    ['Upper Midwest', 'Good', 'Healthy', '264 assets', '22 ms'],
    ['Gulf Coast', 'Good', 'Healthy', '241 assets', '35 ms'],
    ['North Sea', 'Good', 'Healthy', '205 assets', '88 ms'],
    ['Iberia', 'Good', 'Healthy', '178 assets', '94 ms'],
  ];
  for (const [n, k, lbl, sub, ms] of regions) {
    const row = AL('Region/' + n, { dir: 'HORIZONTAL', pad: [12, 16], gap: 12, cross: 'CENTER' });
    row.strokes = [P('border/default')]; row.strokeAlign = 'INSIDE';
    row.strokeTopWeight = 0; row.strokeLeftWeight = 0; row.strokeRightWeight = 0; row.strokeBottomWeight = 1;
    const c = AL('Text', { dir: 'VERTICAL', gap: 2 });
    add(c, await T(n, 'Body/Strong')); add(c, await T(sub, 'Body/Small', 'text/secondary'));
    add(row, c, { grow: true });
    add(row, await T(ms, 'Data/Mono', 'text/secondary'));
    add(row, badge(k, lbl));
    add(rp, row, { fillW: true });
  }
  const sum = AL('Link summary', { dir: 'VERTICAL', pad: 16, gap: 12 });
  add(sum, await T('Inter-region traffic, last hour', 'Heading/Panel'));
  srand(61);
  const tr = BOX('Throughput chart', 396, 140);
  await lineChart(tr, 0, 0, 396, 140, [{ name: 'Throughput', tok: 'series/1', data: walk(40, 60, 10, 30, 90) }], { yMax: 100, ticks: [0, 50, 100], left: 32, xLabels: [[0, '10:50'], [20, '11:20'], [39, '11:50']] });
  add(sum, tr);
  add(sum, await T('Throughput in Gbit/s across all 7 links.', 'Body/Small', 'text/secondary'));
  add(rp, sum, { fillW: true });
  return f;
}

// ---------- cover & foundations ----------
async function buildCover(page) {
  const f = BOX('Cover', W, H, { fill: 'bg/canvas', clip: true });
  setMode(f, 'Dark');
  page.appendChild(f);
  const art = BOX('Graph art', 760, 900); at(f, art, 680, 0);
  await drawGraph(art, 760, 900, { seed: 3, clusters: 7, subs: [5, 7], leaves: [3, 6], sd: [50, 80], rx: 0.32, ry: 0.32, alertSub: 2, scale: 1.2 });
  const col = AL('Intro', { dir: 'VERTICAL', w: 560, gap: 20 });
  add(col, await chip('Portfolio concept · Dec 2026', 'accent/default'));
  add(col, await T('GridOps', 'Display/Cover'));
  add(col, await T('A real-time operations console for distributed infrastructure', 'Title/Large', 'text/secondary', { w: 560 }));
  add(col, await T('Streaming telemetry, a WebGL topology graph, geospatial and globe views, incident replay and multiplayer presence. All data, names and places are synthetic.', 'Body/Default', 'text/secondary', { w: 520 }));
  const stack = AL('Stack', { dir: 'HORIZONTAL', gap: 8, w: 560 });
  stack.layoutWrap = 'WRAP'; stack.counterAxisSpacing = 8; stack.counterAxisSizingMode = 'AUTO';
  for (const s of ['React', 'TypeScript', 'WebGL2', 'Apache ECharts', 'MapLibre + deck.gl', 'Node + WebSockets', 'Tailwind CSS']) add(stack, await chip(s));
  add(col, stack);
  const sc = AL('Screens', { dir: 'VERTICAL', gap: 6 });
  for (const s of ['01 Console', '02 Topology', '03 Incident replay', '04 Globe overview']) add(sc, await T(s, 'Data/Mono', 'text/secondary'));
  add(col, sc);
  at(f, col, 96, 200);
  return f;
}

async function buildFoundations(page, theme, x) {
  const f = AL('Foundations — ' + theme, { dir: 'VERTICAL', w: 1440, pad: 64, gap: 40, fill: 'bg/canvas' });
  setMode(f, theme);
  page.appendChild(f); f.x = x; f.y = 0;
  add(f, await T('Foundations · ' + theme, 'Title/Large'));
  const groups = {};
  for (const name of Object.keys(TOKENS)) { const g = name.split('/')[0]; (groups[g] = groups[g] || []).push(name); }
  for (const g of Object.keys(groups)) {
    const sec = AL(g, { dir: 'VERTICAL', gap: 12 });
    add(sec, await T(g, 'Label/Caption', 'text/secondary'));
    const row = AL('Swatches', { dir: 'HORIZONTAL', gap: 16 });
    for (const name of groups[g]) {
      const sw = AL(name, { dir: 'VERTICAL', gap: 6, w: 148 });
      const r = figma.createRectangle(); r.resize(148, 56); r.cornerRadius = 8; fill(r, name); stroke(r, 'border/default');
      add(sw, r);
      add(sw, await T(name, 'Data/Mono', 'text/primary'));
      const idx = theme === 'Dark' ? 0 : 1;
      add(sw, await T(TOKENS[name][idx], 'Data/Mono', 'text/muted'));
      add(row, sw);
    }
    add(sec, row);
    add(f, sec);
  }
  const ty = AL('Type', { dir: 'VERTICAL', gap: 14 });
  add(ty, await T('Text styles', 'Label/Caption', 'text/secondary'));
  for (const name of Object.keys(TSDEF)) {
    const r = AL(name, { dir: 'HORIZONTAL', gap: 24, cross: 'CENTER' });
    const n = await T(name, 'Data/Mono', 'text/muted'); add(r, n); n.textAutoResize = 'HEIGHT'; n.resize(200, n.height);
    add(r, await T(name.startsWith('Data') ? '1,284 · 11:49:52' : 'Northgate Regional Grid', name));
    add(ty, r);
  }
  add(f, ty);
  return f;
}

async function buildComponentsPage(page) {
  const h = await T('Components', 'Title/Large'); page.appendChild(h); h.x = 0; h.y = -60;
  buildIcons(page, 0, 0);
  const b = await buildBadges(page); b.x = 0; b.y = 60;
  const bt = await buildButtons(page); bt.x = 0; bt.y = 140;
  for (const n of [b, bt]) { n.fills = [P('bg/surface')]; n.cornerRadius = 8; stroke(n, 'border/default'); n.dashPattern = [4, 4]; }
}

// ---------- prototype ----------
async function link(node, dest) {
  const action = { type: 'NODE', destinationId: dest.id, navigation: 'NAVIGATE', transition: null };
  await node.setReactionsAsync([{ trigger: { type: 'ON_CLICK' }, actions: [action] }]);
}

// ---------- main ----------
async function main() {
  figma.notify('GridOps: setting up tokens and styles…', { timeout: 2000 });
  await setupTokens();
  await setupTextStyles();

  const NAMES = ['Cover', 'Foundations', 'Components', 'Screens'];
  const oldPages = figma.root.children.filter(p => NAMES.includes(p.name));
  const pages = NAMES.map((n, i) => {
    if (oldPages.length) { const p = figma.createPage(); p.name = n; return p; }
    if (i === 0 && figma.root.children.length === 1 && figma.currentPage.children.length === 0) { figma.currentPage.name = n; return figma.currentPage; }
    const p = figma.createPage(); p.name = n; return p;
  });
  const [cover, found, comps, screens] = pages;

  await figma.setCurrentPageAsync(comps);
  await buildComponentsPage(comps);

  await figma.setCurrentPageAsync(cover);
  await buildCover(cover);

  await figma.setCurrentPageAsync(found);
  await buildFoundations(found, 'Dark', 0);
  await buildFoundations(found, 'Light', 1560);

  await figma.setCurrentPageAsync(screens);
  const built = {};
  const themes = ['Dark', 'Light'];
  for (let t = 0; t < themes.length; t++) {
    const th = themes[t];
    figma.notify('GridOps: building ' + th + ' screens…', { timeout: 2500 });
    const list = [await screenConsole(th), await screenTopology(th), await screenReplay(th), await screenGlobe(th)];
    list.forEach((fr, i) => { screens.appendChild(fr); fr.x = i * (W + 120); fr.y = t * (H + 200); });
    built[th] = list;
  }

  let protoOk = true;
  try {
    for (const th of themes) {
      const list = built[th];
      for (const fr of list) {
        for (let i = 0; i < NAV.length; i++) {
          const item = fr.findOne(n => n.name === 'Nav/' + NAV[i]);
          if (item && list[i] !== fr) await link(item, list[i]);
        }
        const open = fr.findOne(n => n.name === 'Action/Open in replay');
        if (open && list[2] !== fr) await link(open, list[2]);
      }
    }
    screens.flowStartingPoints = [
      { nodeId: built.Dark[0].id, name: 'GridOps · Dark' },
      { nodeId: built.Light[0].id, name: 'GridOps · Light' },
    ];
  } catch (e) { protoOk = false; console.error('Prototype wiring failed', e); }

  // replace pages left by an earlier run
  for (const p of oldPages) { try { p.remove(); } catch (e) { console.error('Could not remove old page', p.name, e); } }
  for (let i = 0; i < pages.length; i++) figma.root.insertChild(i, pages[i]);
  figma.viewport.scrollAndZoomIntoView(built.Dark);
  figma.closePlugin('GridOps mockup generated' + (protoOk ? '' : ' (prototype links could not be added)'));
}

main().catch(e => { console.error(e); figma.closePlugin('GridOps generator error: ' + (e && e.message ? e.message : e)); });
