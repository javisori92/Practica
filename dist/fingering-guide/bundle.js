/* PepperHorn fingering-components (MIT) — see vendor/LICENSE. */
(()=>{
const keys=(()=>{

/*
 * keys.js — SVG key-shape primitives for woodwind/brass fingering charts.
 *
 * Every key on every instrument is drawn by one of these shape functions.
 * A shape function receives a resolved key object (geometry + state) and
 * returns an SVG fragment string.
 *
 * Geometry convention: x,y is always the CENTRE of the shape.
 */

let uid = 0;
const nextId = (p) => `${p}-${(uid++).toString(36)}`;

const INK = 'var(--fc-ink, #16212b)';          // pressed / covered
const LINE = 'var(--fc-line, #8795a3)';        // key outline
const KEY = 'var(--fc-key, #eef1f4)';          // unpressed key surface
const ACCENT = 'var(--fc-accent, #16212b)';    // ring, trill, alt hatching
const INK2 = 'var(--fc-ink-2, #5b7fa6)';       // second tone (two-tone mode)
const HIGHLIGHT = 'var(--fc-highlight, #e2553b)'; // called-out keys
const PAPER = 'var(--fc-paper, #ffffff)';
const TEXT = 'var(--fc-text, #16212b)';
const FONT = 'var(--fc-font, Poppins, system-ui, sans-serif)';
const SW = 'var(--fc-stroke, 1.4)';                   // outline weight

/* ------------------------------------------------------------------ */
/* States                                                              */
/* ------------------------------------------------------------------ */
/*
 * open        outline only — hole uncovered / key not pressed
 * closed      solid fill — hole covered / key pressed
 * half        half covered (recorder & whistle half-holing, thumb pinch)
 * quarter     a quarter covered (fine thumb pinch)
 * three-q     three-quarters covered
 * ring        ring/plateau touched but hole stays open (clarinet, open-hole flute)
 * optional    dashed — may be added, e.g. tuning or stability keys
 * alt         hatched — alternate/secondary fingering member
 * trill       small caret above the key — flick/trill action
 * na          not present on this instrument variant — drawn ghosted or skipped
 * highlight   pressed and called out (the key that changes, a new key to learn)
 */
const STATES = [
  'open', 'closed', 'half', 'quarter', 'three-q',
  'ring', 'optional', 'alt', 'trill', 'na', 'highlight',
];

const FILL_FRACTION = { half: 0.5, quarter: 0.25, 'three-q': 0.75 };

function strokeFor(state, INK, k = {}) {
  // `naStyle: "dotted"` draws an na key as a dotted outline at full strength
  if (state === 'na' && k.naStyle === 'dotted') return `stroke="${LINE}" stroke-width="1.2" stroke-dasharray=".01 2.4" stroke-linecap="round"`;
  if (state === 'highlight') return `stroke="${HIGHLIGHT}" stroke-width="${SW}" stroke-linejoin="round"`;
  if (state === 'optional') return `stroke="${INK}" stroke-width="${SW}" stroke-dasharray="2.2 1.8" stroke-linecap="round"`;
  if (state === 'na') return `stroke="${LINE}" stroke-width="0.8" stroke-opacity="0.3"`;
  if (state === 'closed') return `stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"`;
  return `stroke="${LINE}" stroke-width="${SW}" stroke-linejoin="round"`;
}

/* Wraps a geometry element so it can be partially filled by clipping. */
function partial(geomOpen, geomFilled, box, fraction, from) {
  const id = nextId('clip');
  const [x, y, w, h] = box;
  let r;
  switch (from) {
    case 'top':   r = `x="${x}" y="${y}" width="${w}" height="${h * fraction}"`; break;
    case 'left':  r = `x="${x}" y="${y}" width="${w * fraction}" height="${h}"`; break;
    case 'right': r = `x="${x + w * (1 - fraction)}" y="${y}" width="${w * fraction}" height="${h}"`; break;
    default:      r = `x="${x}" y="${y + h * (1 - fraction)}" width="${w}" height="${h * fraction}"`;
  }
  return `<defs><clipPath id="${id}"><rect ${r}/></clipPath></defs>`
       + `${geomOpen}<g clip-path="url(#${id})">${geomFilled}</g>`;
}

const HATCH_ID = 'fc-hatch';
const DEFS = `<defs><pattern id="${HATCH_ID}" width="3" height="3" patternTransform="rotate(45)" patternUnits="userSpaceOnUse"><line x1="0" y1="0" x2="0" y2="3" stroke="${ACCENT}" stroke-width="1.4"/></pattern></defs>`;

function fillFor(state, INK) {
  if (state === 'closed') return INK;
  if (state === 'highlight') return HIGHLIGHT;
  if (state === 'alt') return `url(#${HATCH_ID})`;
  if (state === 'na' || state === 'optional') return 'none';
  return KEY;
}

/* Builds the standard open/closed/partial treatment for any geometry. */
function paint(k, box, geom, fillDir) {
  const state = k.state;
  const INK = inkFor(k);
  const stroke = strokeFor(state, INK, k);
  if (state === 'na') return geom(`fill="none" ${stroke}`);
  if (state === 'ring') {
    // touched but open: solid annulus, open centre
    return geom(`fill="${ACCENT}" stroke="${ACCENT}" stroke-width="${SW}"`)
         + geom(`fill="var(--fc-ring-hole, ${KEY})" stroke="none"`, 0.5);
  }
  const frac = FILL_FRACTION[state];
  if (frac) {
    return partial(
      geom(`fill="${KEY}" ${stroke}`),
      geom(`fill="${INK}" stroke="none"`),
      box, frac, fillDir || 'bottom',
    );
  }
  return geom(`fill="${fillFor(state, INK)}" ${stroke}`);
}

/* Pressed colour: second tone for keys marked tone 2 (e.g. the right hand). */
const inkFor = (k) => (k.tone === 2 ? INK2 : INK);

/* ------------------------------------------------------------------ */
/* Shape primitives                                                    */
/* ------------------------------------------------------------------ */

/**
 * Round tone hole or pearl touchpiece. Sax/flute/clarinet stacks, recorder holes.
 * `ringed: true` adds the metal ring of a ring key (clarinet, open-hole flute):
 * a thin concentric outline `ringGap` outside the hole. `hole: true` marks an
 * open tone hole: its centre stays empty (`--fc-hole`, default none) until
 * covered, instead of taking the key-surface fill. `inner: 0.55` draws a
 * concentric ring at that fraction of the radius (flute cups).
 */
function circle(k) {
  const r = k.r ?? 9;
  const geom = (attr, shrink = 1) =>
    `<circle cx="${k.x}" cy="${k.y}" r="${r * shrink}" ${attr}/>`;
  // open tone holes (clarinet, recorder) are empty until covered
  const g = k.hole ? (attr, shrink) => geom(attr.replace(`fill="${KEY}"`, 'fill="var(--fc-hole, none)"'), shrink) : geom;
  let hole = paint(k, [k.x - r, k.y - r, r * 2, r * 2], g, k.fillFrom);
  if (k.inner && k.state !== 'na') {
    // the chimney rim inside a flute cup, drawn as a concentric ring
    hole += `<circle cx="${k.x}" cy="${k.y}" r="${Math.round(r * k.inner * 100) / 100}" fill="none" stroke="${LINE}" stroke-width="${SW}"/>`;
  }
  if (!k.ringed || k.state === 'na') return hole;
  const pressed = k.state === 'closed' || k.state === 'highlight';
  const ring = `<circle cx="${k.x}" cy="${k.y}" r="${r + (k.ringGap ?? 2.4)}" fill="none"`
    + ` stroke="${pressed ? (k.state === 'highlight' ? HIGHLIGHT : inkFor(k)) : LINE}" stroke-width="${pressed ? 1.8 : 1}"/>`;
  return ring + hole;
}

/** Ellipse. Bis key, side keys, rollers, small auxiliary touchpieces. */
function oval(k) {
  const rx = k.rx ?? 6.5, ry = k.ry ?? 3.8;
  const geom = (attr, shrink = 1) =>
    `<ellipse cx="${k.x}" cy="${k.y}" rx="${rx * shrink}" ry="${ry * shrink}" ${attr}/>`;
  return paint(k, [k.x - rx, k.y - ry, rx * 2, ry * 2], geom, k.fillFrom);
}

/** Rounded rectangle. Palm keys, side keys, trill keys, thumb plates. */
function pill(k) {
  const w = k.w ?? 8, h = k.h ?? 16;
  const rad = k.rad ?? Math.min(w, h) / 2;
  const geom = (attr, shrink = 1) => {
    const ww = w * shrink, hh = h * shrink;
    return `<rect x="${k.x - ww / 2}" y="${k.y - hh / 2}" width="${ww}" height="${hh}" rx="${rad * shrink}" ${attr}/>`;
  };
  return paint(k, [k.x - w / 2, k.y - h / 2, w, h], geom, k.fillFrom);
}

/**
 * Plate — a rectangle with its own radius on each corner, [tl, tr, br, bl].
 * Plates tile: give neighbours small inner radii and large outer ones and a
 * group reads as a single table cut into keys, like the sax LH pinky table.
 */
function plate(k) {
  const w = k.w ?? 16, h = k.h ?? 14;
  const r = [].concat(k.radii ?? k.rad ?? 3);
  const [tl, tr, br, bl] = [0, 1, 2, 3].map((i) => Math.min(r[i] ?? r[0], w / 2, h / 2));
  const n = (v) => Math.round(v * 100) / 100;
  const geom = (attr, s = 1) => {
    const ww = w * s, hh = h * s, x = k.x - ww / 2, y = k.y - hh / 2;
    const [a, b, c, d] = [tl * s, tr * s, br * s, bl * s];
    return `<path d="M ${n(x + a)} ${n(y)} H ${n(x + ww - b)} A ${n(b)} ${n(b)} 0 0 1 ${n(x + ww)} ${n(y + b)}`
      + ` V ${n(y + hh - c)} A ${n(c)} ${n(c)} 0 0 1 ${n(x + ww - c)} ${n(y + hh)}`
      + ` H ${n(x + d)} A ${n(d)} ${n(d)} 0 0 1 ${n(x)} ${n(y + hh - d)}`
      + ` V ${n(y + a)} A ${n(a)} ${n(a)} 0 0 1 ${n(x + a)} ${n(y)} Z" ${attr}/>`;
  };
  return paint(k, [k.x - w / 2, k.y - h / 2, w, h], geom, k.fillFrom);
}

/**
 * Dome — half an ellipse on a flat base. Points up by default (flat side
 * down); `dir: "down"` flips it. Two domes base-to-base make the split circle
 * used for the sax low E♭ / C pair; a dome caps each end of the LH table.
 */
function dome(k) {
  const w = k.w ?? 16, h = k.h ?? 8;
  const n = (v) => Math.round(v * 100) / 100;
  const geom = (attr, s = 1) => {
    const rx = (w / 2) * s, ry = h * s, yb = k.y + (h / 2) * s;
    return `<path d="M ${n(k.x - rx)} ${n(yb)} A ${n(rx)} ${n(ry)} 0 0 1 ${n(k.x + rx)} ${n(yb)} Z" stroke-linejoin="round" ${attr}/>`;
  };
  return paint(k, [k.x - w / 2, k.y - h / 2, w, h], geom, k.fillFrom);
}

/**
 * Pin — a key body hung from a pivot pearl: a small grey knob, a thin arm,
 * and a teardrop body (bulb at the bottom). The clarinet register key and
 * throat A. `w`/`h` size the body; `knob` is the pearl radius; `kdx` moves
 * the pearl sideways so the arm runs across then down (clarinet G♯ lever).
 */
function pin(k) {
  const w = k.w ?? 8, h = k.h ?? 16, kr = k.knob ?? 2.6, kdx = k.kdx ?? 0, gap = k.armLen ?? 4;
  const tipY = k.y - h / 2, ky = tipY - gap - kr;
  const kx = k.x + kdx;
  const arm = kdx
    ? `M ${kx} ${ky} H ${k.x} V ${tipY + 1}`
    : `M ${kx} ${ky + kr} V ${tipY + 1}`;
  const deco = `<path d="${arm}" fill="none" stroke="${LINE}" stroke-width="${SW}" stroke-linecap="round" stroke-linejoin="round"/>`
    + `<circle cx="${kx}" cy="${ky}" r="${kr}" fill="var(--fc-pearl, ${LINE})" stroke="${LINE}" stroke-width="${SW}"/>`;
  return deco + teardrop({ ...k, w, h, tipRound: k.tipRound ?? 1.2 });
}

/**
 * Hook — a pinky lobe that turns down into a stem: rounded outer end,
 * straight top, and at the inner end a stem dropping `stem` below the lobe.
 * Stack several for the clarinet RH pinky keys. Lobe points left by
 * default; `flip: true` points it right. Registered as `lh-hook` (lobe left,
 * rod right — clarinet RH pinky keys) and `rh-hook` (mirrored: lobe right,
 * rod left — clarinet LH pinky keys); `hook` is an alias of `lh-hook`.
 */
function hook(k) {
  const w = k.w ?? 16, h = k.h ?? 7, st = k.stem ?? 12, sw = k.stemW ?? 3;
  const n = (v) => Math.round(v * 100) / 100;
  const geom = (attr, s = 1) => {
    const W = w * s, Hh = h * s, S = st * s, SW2 = sw * s, r = Hh / 2;
    const x0 = k.x - W / 2, x1 = k.x + W / 2, top = k.y - Hh / 2, bot = k.y + Hh / 2;
    const rr = Math.min(r, SW2);
    const d = `M ${n(x0 + r)} ${n(top)} H ${n(x1 - rr)} A ${n(rr)} ${n(rr)} 0 0 1 ${n(x1)} ${n(top + rr)}`
      + ` V ${n(bot + S)} H ${n(x1 - SW2)} V ${n(bot)} H ${n(x0 + r)} A ${n(r)} ${n(r)} 0 0 1 ${n(x0 + r)} ${n(top)} Z`;
    const flip = k.flip ? ` transform="translate(${n(2 * k.x)} 0) scale(-1 1)"` : '';
    return `<path d="${d}"${flip} stroke-linejoin="round" ${attr}/>`;
  };
  return paint(k, [k.x - w / 2, k.y - h / 2, w, h + st], geom, k.fillFrom ?? 'left');
}

/** Long thin bar. Clarinet lever bars, flute Bb bar, low-B footjoint. */
function bar(k) {
  return pill({ ...k, w: k.w ?? 20, h: k.h ?? 5 });
}

/** Pinky spatula / paddle. Sax LH table + RH Eb-C, clarinet & flute levers. */
function spatula(k) {
  return pill({ ...k, w: k.w ?? 15, h: k.h ?? 13, rad: k.rad ?? 4 });
}

/* Lever key sizes: touchpiece w/h, rod length and rod thickness. */
const LEVER_SIZES = {
  sm: { w: 5, h: 9, stem: 6, rod: 2 },
  md: { w: 6, h: 12, stem: 7, rod: 2.4 },
  lg: { w: 8, h: 16, stem: 9, rod: 3 },
};

/**
 * Small stemmed lever — side/trill levers where the stem shows articulation.
 * `size` picks sm / md / lg (explicit w, h, stem, rod still win). The stem is
 * drawn as a rod with a pivot post at its far end; `stemStyle: "line"` gives
 * the original hairline stem and `pivot: false` drops the post.
 */
function lever(k) {
  const z = LEVER_SIZES[k.size] || LEVER_SIZES.md;
  const w = k.w ?? z.w, h = k.h ?? z.h, sl = k.stem ?? z.stem, t = k.rod ?? z.rod;
  const dir = k.stemDir ?? 'left';
  const x0 = dir === 'left' ? k.x - w / 2 - sl : k.x + w / 2;   // rod start
  const x1 = dir === 'left' ? k.x - w / 2 : k.x + w / 2 + sl;   // rod end
  let stem;
  if (k.stemStyle === 'line') {
    stem = `<line x1="${x0}" y1="${k.y}" x2="${x1}" y2="${k.y}" stroke="${LINE}" stroke-width="${SW}" stroke-linecap="round"/>`;
  } else {
    // rod runs a little under the touchpiece so the join reads as solid
    const tuck = w * 0.3;
    const rx0 = dir === 'left' ? x0 : x0 - tuck, rx1 = dir === 'left' ? x1 + tuck : x1;
    stem = `<rect x="${rx0}" y="${k.y - t / 2}" width="${rx1 - rx0}" height="${t}" rx="${t / 2}"`
         + ` fill="${KEY}" stroke="${LINE}" stroke-width="${SW}"/>`;
    if (k.pivot !== false) {
      const px = dir === 'left' ? x0 : x1;
      stem += `<circle cx="${px}" cy="${k.y}" r="${t * 0.9}" fill="${KEY}" stroke="${LINE}" stroke-width="${SW}"/>`;
    }
  }
  return stem + pill({ ...k, w, h });
}

/**
 * Cylinder — a roller seen side-on: a capsule with a band line near each end
 * so it reads as something that turns. Sits between neighbouring pinky keys
 * (sax LH B | C♯, RH E♭ | C). Upright by default; tilt with `rot`.
 */
function cylinder(k) {
  const w = k.w ?? 3.2, h = k.h ?? 7;
  const r = w / 2;
  // rollers are bright metal, not key surface: paper fill unless pressed
  const body = k.state === 'open'
    ? pill({ ...k, w, h, rad: r }).replace(`fill="${KEY}"`, `fill="var(--fc-roller, ${PAPER})"`)
    : pill({ ...k, w, h, rad: r });
  if (k.state === 'na') return body;
  const band = (y) => `<path d="M ${k.x - r} ${y} Q ${k.x} ${y + r * 0.7} ${k.x + r} ${y}" fill="none"`
    + ` stroke="${LINE}" stroke-width="0.8" stroke-linecap="round"/>`;
  return body + band(k.y - h / 2 + r * 1.1) + band(k.y + h / 2 - r * 1.6);
}

/** Rocker for paired rollers (sax low C#/B/Bb, bass clarinet). */
function roller(k) {
  return oval({ ...k, rx: k.rx ?? 6, ry: k.ry ?? 3.2 });
}

/**
 * Teardrop / pear touchpiece — sax palm keys, and any lever with a bulb at one
 * end tapering to a point. Tip points UP by default; use `dir` (up/right/down/
 * left) or `rot` to aim it. `w` is the bulb diameter, `h` the overall length,
 * `tipRound` how blunt the point is.
 */
function teardrop(k) {
  const w = k.w ?? 11, h = k.h ?? 20;
  const path = (s = 1) => dropPath(k.x, k.y, w * s, h * s, (k.tipRound ?? 1.6) * s);
  const geom = (attr, s = 1) => `<path d="${path(s)}" ${attr}/>`;
  return paint(k, [k.x - w / 2, k.y - h / 2, w, h], geom, k.fillFrom);
}

function dropPath(cx, cy, w, h, tipRound) {
  const R = w / 2;
  const Cy = cy + h / 2 - R;          // bulb centre
  const Py = cy - h / 2;              // apex
  const d = Cy - Py;                  // apex distance from bulb centre
  const n = (v) => Math.round(v * 100) / 100;
  if (d <= R * 1.05) {                // too stubby to taper — draw the bulb
    return `M ${n(cx - R)} ${n(cy)} a ${n(R)} ${n(R)} 0 1 0 ${n(R * 2)} 0 a ${n(R)} ${n(R)} 0 1 0 ${n(-R * 2)} 0 Z`;
  }
  const a = Math.acos(R / d);         // half-angle to the tangent points
  const tx = R * Math.sin(a), ty = R * Math.cos(a);
  const T1 = [cx + tx, Cy - ty];      // right tangent point
  const T2 = [cx - tx, Cy - ty];      // left tangent point
  // back off along each straight edge so the apex can be rounded
  const back = Math.min(tipRound, d * 0.3);
  const len = Math.hypot(T1[0] - cx, T1[1] - Py);
  const f = back / len;
  const P1 = [cx + (T1[0] - cx) * f, Py + (T1[1] - Py) * f];
  const P2 = [cx + (T2[0] - cx) * f, Py + (T2[1] - Py) * f];
  return `M ${n(T2[0])} ${n(T2[1])} L ${n(P2[0])} ${n(P2[1])}`
       + ` Q ${n(cx)} ${n(Py)} ${n(P1[0])} ${n(P1[1])}`
       + ` L ${n(T1[0])} ${n(T1[1])}`
       + ` A ${n(R)} ${n(R)} 0 1 1 ${n(T2[0])} ${n(T2[1])} Z`;
}

/**
 * Bean — a curved, optionally tapered capsule. The realistic touchpiece for
 * sax palm keys and the clarinet throat A / G♯ keys. `w` is thickness, `h`
 * overall length, `bend` how far the middle bows sideways (negative bows
 * left), `taper` the top-end thickness as a fraction of the bottom end.
 * Points up by default; aim it with `dir` or `rot` like any other shape.
 */
function bean(k) {
  const w = k.w ?? 8, h = k.h ?? 20, bend = k.bend ?? 2.5, taper = k.taper ?? 1;
  const geom = (attr, s = 1) => `<path d="${beanPath(k.x, k.y, w * s, h * s, bend * s, taper)}" ${attr}/>`;
  const x0 = Math.min(0, bend) - w / 2, x1 = Math.max(0, bend) + w / 2;
  return paint(k, [k.x + x0, k.y - h / 2, x1 - x0, h], geom, k.fillFrom);
}

function beanPath(cx, cy, w, h, bend, taper) {
  const hw = (t) => (w / 2) * (taper + (1 - taper) * t);
  return sweptPath(cx, cy, h - w / 2 - hw(0), bend, hw, w / 2 - hw(0));
}

/*
 * Outline of a round-capped stroke swept along a bowed centreline.
 * `L` is the centreline length (cap centre to cap centre), `hw(t)` the
 * half-width at t (0 = top, 1 = bottom), `shift` nudges the centreline
 * down so unequal caps still centre the shape's full length on cy.
 */
function sweptPath(cx, cy, L, bend, hw, shift = 0) {
  const n = (v) => Math.round(v * 100) / 100;
  L = Math.max(L, 0.01);
  const N = 24, C = 10;
  const y0 = cy - L / 2 + shift / 2;
  const at = (t) => [cx + 4 * bend * t * (1 - t), y0 + L * t];
  const tan = (t) => { const dx = 4 * bend * (1 - 2 * t), m = Math.hypot(dx, L); return [dx / m, L / m]; };
  const side = (t, sgn) => {                          // sgn 1 = right of travel, -1 = left
    const [px, py] = at(t), [tx, ty] = tan(t), r = hw(t) * sgn;
    return [px + ty * r, py - tx * r];
  };
  const cap = (t, sgn) => {                           // half-turn from one side to the other
    const [px, py] = at(t), [tx, ty] = tan(t), r = hw(t);
    const a0 = Math.atan2(-tx * sgn, ty * sgn);
    const pts = [];
    for (let i = 1; i < C; i++) {
      const a = a0 + (i / C) * Math.PI;
      pts.push([px + Math.cos(a) * r, py + Math.sin(a) * r]);
    }
    return pts;
  };
  const pts = [];
  for (let i = 0; i <= N; i++) pts.push(side(i / N, 1));
  pts.push(...cap(1, 1));
  for (let i = N; i >= 0; i--) pts.push(side(i / N, -1));
  pts.push(...cap(0, -1));
  return 'M ' + pts.map(([x, y]) => `${n(x)} ${n(y)}`).join(' L ') + ' Z';
}

/**
 * Leaf — an almond pad: widest in the middle, easing to rounded ends. The
 * realistic sax palm key (and any long oblong touchpiece). `w` is the widest
 * point, `h` overall length, `end` how round the ends are (0 = pointed,
 * 1 = elliptical), `bend` a gentle sideways bow.
 */
function leaf(k) {
  const w = k.w ?? 8, h = k.h ?? 22, end = k.end ?? 0.45, bend = k.bend ?? 1;
  const geom = (attr, s = 1) => `<path d="${leafPath(k.x, k.y, w * s, h * s, end, bend * s)}" ${attr}/>`;
  const x0 = Math.min(0, bend) - w / 2, x1 = Math.max(0, bend) + w / 2;
  return paint(k, [k.x + x0, k.y - h / 2, x1 - x0, h], geom, k.fillFrom);
}

function leafPath(cx, cy, w, h, end, bend) {
  const n = (v) => Math.round(v * 100) / 100;
  const R = w / 2, H = h / 2, ex = R * end * 1.1, sy = H * 0.55;
  // one quarter as a cubic: tip (0,-H) → shoulder (R,0); mirrored for the rest
  const q = (t) => {
    const u = 1 - t;
    return [3 * u * u * t * ex + 3 * u * t * t * R + t * t * t * R,
            u * u * u * -H + 3 * u * u * t * -H + 3 * u * t * t * -sy];
  };
  const N = 14, pts = [];
  for (let i = 0; i <= N; i++) pts.push(q(i / N));
  const right = [...pts, ...pts.slice(0, -1).reverse().map(([x, y]) => [x, -y])];
  const left = right.slice(1, -1).reverse().map(([x, y]) => [-x, y]);
  const bow = ([x, y]) => [cx + x + bend * (1 - (y / H) ** 2), cy + y];
  return 'M ' + [...right, ...left].map(bow).map(([x, y]) => `${n(x)} ${n(y)}`).join(' L ') + ' Z';
}

/**
 * Tapered drop — a small bulb drawn out into a long, slim, slightly leaning
 * tail. The engraved-chart sax palm key. `w` is the bulb diameter, `h` the
 * overall length, `tip` the tip radius, `bend` the lean of the tail and
 * `curve` how quickly the tail thins (1 = straight sides, higher = slimmer).
 * Tip points up by default; aim with `dir` or `rot`.
 */
function taper(k) {
  const w = k.w ?? 8, h = k.h ?? 24, tip = k.tip ?? 0.9, bend = k.bend ?? 1.2, curve = k.curve ?? 1.6;
  const R = w / 2;
  const hw = (s) => (t) => (tip + (R - tip) * Math.pow(t, curve)) * s;
  const geom = (attr, s = 1) =>
    `<path d="${sweptPath(k.x, k.y, (h - R - tip) * s, bend * s, hw(s), (R - tip) * s)}" ${attr}/>`;
  const x0 = Math.min(0, bend) - R, x1 = Math.max(0, bend) + R;
  return paint(k, [k.x + x0, k.y - h / 2, x1 - x0, h], geom, k.fillFrom);
}

/* ------------------------------------------------------------------ */
/* Flute shapes                                                        */
/* ------------------------------------------------------------------ */

const rnd = (v) => Math.round(v * 100) / 100;

/*
 * Outline shape from a path builder. `build(P, s)` returns path data; `P(x, y)`
 * maps an offset from the key centre (scaled by `s` for the ring hole) to
 * "x y" in chart space.
 */
function outline(k, w, h, build) {
  const geom = (attr, s = 1) => {
    const P = (x, y) => `${rnd(k.x + x * s)} ${rnd(k.y + y * s)}`;
    return `<path d="${build(P, s)}" ${attr}/>`;
  };
  return paint(k, [k.x - w / 2, k.y - h / 2, w, h], geom, k.fillFrom);
}

/**
 * Flag — a stem rising up the right side, its top curled over to the left
 * into a rounded loop with a drooping tip, like a note flag. The flute G♯
 * key standing over LH3. `w` is the loop width, `h` overall height, `t` the
 * stem thickness. `flip: true` curls it to the right.
 */
function flag(k) {
  const w = k.w ?? 10, h = k.h ?? 26, t = k.t ?? 2.6;
  const R = w / 2, top = -h / 2, cy = top + R, tipY = top + w * 1.15;
  const out = outline(k, w, h, (P, s) => {
    const r = (v) => rnd(v * s);
    return `M ${P(R - t, h / 2)} L ${P(R - t, cy + w * 0.35)}`
      + ` C ${P(R - t - w * 0.1, tipY - w * 0.1)} ${P(-R + w * 0.45, tipY)} ${P(-R + w * 0.18, tipY)}`
      + ` C ${P(-R, tipY - w * 0.15)} ${P(-R, cy + w * 0.2)} ${P(-R, cy)}`
      + ` A ${r(R)} ${r(R)} 0 0 1 ${P(R, cy)}`
      + ` L ${P(R, h / 2)} Z`;
  });
  return k.flip ? `<g transform="translate(${rnd(2 * k.x)} 0) scale(-1 1)">${out}</g>` : out;
}

/**
 * Crook — the flute B♭ thumb lever: a long arm along the top whose left end
 * bends down round a heel and runs back as a short tail. `w` overall length,
 * `h` heel height, `t` arm thickness, `tail` how far the lower tail returns.
 */
function crook(k) {
  const w = k.w ?? 26, h = k.h ?? 9, t = k.t ?? 2.6, tail = k.tail ?? w * 0.22;
  const R = h / 2, x0 = -w / 2 + R;
  return outline(k, w, h, (P, s) => {
    const r = (v) => rnd(v * s);
    return `M ${P(w / 2 - t / 2, -h / 2)} L ${P(x0, -h / 2)}`
      + ` A ${r(R)} ${r(R)} 0 0 0 ${P(x0, h / 2)} L ${P(x0 + tail, h / 2)}`
      + ` A ${r(t / 2)} ${r(t / 2)} 0 0 0 ${P(x0 + tail, h / 2 - t)} L ${P(x0, h / 2 - t)}`
      + ` A ${r(R - t)} ${r(R - t)} 0 0 1 ${P(x0, -h / 2 + t)} L ${P(w / 2 - t / 2, -h / 2 + t)}`
      + ` A ${r(t / 2)} ${r(t / 2)} 0 0 0 ${P(w / 2 - t / 2, -h / 2)} Z`;
  });
}

/**
 * Paddle — the flute B♮ thumb key: a slim bar with a rounded head at the
 * left end whose underside swells into a belly. `w` overall length, `h`
 * depth at the belly, `t` bar thickness. `flip: true` swells the belly to
 * the other side (above the bar), for mirrored pairs.
 */
function paddle(k) {
  const w = k.w ?? 26, h = k.h ?? 7, t = k.t ?? 3;
  const L = -w / 2, T = -h / 2, rh = Math.min(t, h / 2);
  const out = outline(k, w, h, (P, s) => {
    const r = (v) => rnd(v * s);
    return `M ${P(L + rh, T)} L ${P(w / 2 - t / 2, T)}`
      + ` A ${r(t / 2)} ${r(t / 2)} 0 0 1 ${P(w / 2 - t / 2, T + t)} L ${P(L + w * 0.5, T + t)}`
      + ` C ${P(L + w * 0.36, T + t)} ${P(L + w * 0.32, h / 2)} ${P(L + w * 0.16, h / 2)}`
      + ` C ${P(L + w * 0.04, h / 2)} ${P(L, h / 2 - h * 0.3)} ${P(L, T + rh)}`
      + ` A ${r(rh)} ${r(rh)} 0 0 1 ${P(L + rh, T)} Z`;
  });
  return k.flip ? `<g transform="translate(0 ${rnd(2 * k.y)}) scale(1 -1)">${out}</g>` : out;
}

/**
 * Ell — the flute foot C♯ and C levers (nest two): a rounded boat along the bottom with an
 * arm standing up from its right end. `w`/`h` overall size, `t` arm
 * thickness, `base` the boat depth. `flip: true` puts the arm on the left.
 */
function ell(k) {
  const w = k.w ?? 16, h = k.h ?? 14, t = k.t ?? 2.8, b = k.base ?? h * 0.45;
  const R = w / 2, B = h / 2;
  const out = outline(k, w, h, (P, s) => {
    const r = (v) => rnd(v * s);
    return `M ${P(R - t, -B + t / 2)} A ${r(t / 2)} ${r(t / 2)} 0 0 1 ${P(R, -B + t / 2)}`
      + ` L ${P(R, B - b * 0.5)} C ${P(R, B)} ${P(R - w * 0.2, B)} ${P(R - w * 0.4, B)}`
      + ` L ${P(-R + b / 2, B)} A ${r(b / 2)} ${r(b / 2)} 0 0 1 ${P(-R + b / 2, B - b)}`
      + ` L ${P(R - t, B - b)} Z`;
  });
  return k.flip ? `<g transform="translate(${rnd(2 * k.x)} 0) scale(-1 1)">${out}</g>` : out;
}

/**
 * Note — a round head with a stem rising from its right edge, like a
 * crotchet. The flute D♯ key. `w` is the head diameter, `h` overall
 * height, `t` stem thickness. `flip: true` puts the stem on the left.
 */
function note(k) {
  const w = k.w ?? 9, h = k.h ?? 18, t = k.t ?? 2.4;
  const R = w / 2, cy = h / 2 - R, dy = Math.sqrt(R * R - (R - t) ** 2);
  const out = outline(k, w, h, (P, s) => {
    const r = (v) => rnd(v * s);
    return `M ${P(R - t, -h / 2 + t / 2)} A ${r(t / 2)} ${r(t / 2)} 0 0 1 ${P(R, -h / 2 + t / 2)}`
      + ` L ${P(R, cy)} A ${r(R)} ${r(R)} 0 1 1 ${P(R - t, cy - dy)} Z`;
  });
  return k.flip ? `<g transform="translate(${rnd(2 * k.x)} 0) scale(-1 1)">${out}</g>` : out;
}

/**
 * Saucer — a key cup seen from low down: a flat ellipse on a shallow rim
 * with the pad showing as an inner ellipse. The flute foot C / B and
 * D♯ cups. `rx`/`ry` size the top face, `depth` the rim.
 */
function saucer(k) {
  if (k.view === 'top') return saucerTop(k);
  const rx = k.rx ?? 8, ry = k.ry ?? 4, d = k.depth ?? 2;
  const top = { ...k, y: k.y - d / 2 };
  const rim = `<ellipse cx="${k.x}" cy="${rnd(k.y + d / 2)}" rx="${rx}" ry="${ry}" fill="${LINE}" stroke="${LINE}" stroke-width="${SW}"/>`;
  const face = oval({ ...top, rx, ry });
  if (k.state === 'na') return rim + face;
  const pad = `<ellipse cx="${k.x}" cy="${rnd(top.y)}" rx="${rnd(rx * 0.55)}" ry="${rnd(ry * 0.55)}" fill="none" stroke="${LINE}" stroke-width="${SW}"/>`;
  return rim + face + pad;
}

/* Top-down saucer sizes: face radius and rim width. */
const SAUCER_SIZES = {
  sm: { r: 5.5, rim: 1.2 },
  md: { r: 8, rim: 1.6 },
  lg: { r: 11, rim: 2 },
};

/**
 * Top-down saucer — the same cup seen from straight above: a round face
 * inside a thin rim, the pad showing as a concentric ring. `r` is the face
 * radius, `rim` the rim width; `size` picks sm / md / lg (explicit r, rim
 * still win). Also reachable as `saucer` with `view: "top"`.
 */
function saucerTop(k) {
  const z = SAUCER_SIZES[k.size] || SAUCER_SIZES.md;
  const r = k.r ?? z.r, rim = k.rim ?? z.rim;
  const edge = `<circle cx="${k.x}" cy="${k.y}" r="${rnd(r + rim)}" fill="${LINE}" stroke="${LINE}" stroke-width="${SW}"/>`;
  const face = circle({ ...k, r, ringed: false });
  if (k.state === 'na') return edge + face;
  // a hairline pad on small cups so the face still reads
  const pad = `<circle cx="${k.x}" cy="${k.y}" r="${rnd(r * 0.55)}" fill="none" stroke="${LINE}" stroke-width="${r < 7 ? 0.9 : SW}"/>`;
  return edge + face + pad;
}

/**
 * Stacked cup — a key cup overlapping the edge of another cup behind it,
 * which shows as a crescent. The flute G / offset-G and RH linked cups.
 * `r` the cup radius, `sdx`/`sdy` where the cup behind sits.
 */
function stacked(k) {
  const r = k.r ?? 9, dx = k.sdx ?? -2.6, dy = k.sdy ?? 2.6;
  const back = `<circle cx="${rnd(k.x + dx)}" cy="${rnd(k.y + dy)}" r="${r}" fill="${KEY}" stroke="${LINE}" stroke-width="${SW}"/>`;
  return back + circle({ ...k, r });
}

/**
 * Club — a small rounded head on a slim neck that runs straight down to the
 * rod. The flute RH trill keys between the stack cups. `w` head diameter,
 * `h` overall length, `t` neck thickness, `neck` how far down the head
 * eases into the neck (0–1). Head points up; aim with `dir` or `rot`.
 */
function club(k) {
  const w = k.w ?? 6, h = k.h ?? 18, t = k.t ?? 2.4, neck = k.neck ?? 0.55;
  const R = w / 2, hs = t / 2;
  const hw = (s) => (u) => {
    if (u >= neck) return hs * s;
    const v = 1 - u / neck;                           // 1 at the head, 0 at the neck
    return (hs + (R - hs) * v * v * (3 - 2 * v)) * s;
  };
  const geom = (attr, s = 1) =>
    `<path d="${sweptPath(k.x, k.y, (h - R - hs) * s, 0, hw(s), (hs - R) * s)}" ${attr}/>`;
  return paint(k, [k.x - R, k.y - h / 2, w, h], geom, k.fillFrom);
}

/**
 * Twin — a recorder double hole: one ring holding a large and a small tone
 * hole side by side. Two keys share the same x, y (the ring centre): `part:
 * "a"` is the large hole and also draws the ring, `part: "b"` the small one.
 * `r` is the ring radius; `flip: true` puts the small hole on the left.
 */
function twin(k) {
  const R = k.r ?? 10, s = k.flip ? -1 : 1;
  const big = k.part !== 'b';
  const hr = big ? R * 0.47 : R * 0.26;
  const hx = k.x + s * (big ? -0.42 : 0.51) * R, hy = k.y + (big ? -0.14 : 0.09) * R;
  const hole = circle({ ...k, x: rnd(hx), y: rnd(hy), r: rnd(hr), hole: true, ringed: false, inner: 0 });
  if (!big) return hole;
  const ring = `<circle cx="${k.x}" cy="${k.y}" r="${R}" fill="var(--fc-twin, none)" stroke="${LINE}" stroke-width="${SW}"/>`;
  return ring + hole;
}

/**
 * Bell — a brass bell flare: a narrow throat easing out to a wide rim.
 * Opens downward by default (aim with `dir` / `rot`). `w` rim width, `h`
 * flare length, `t` throat width, `flare` how late it widens (higher =
 * straighter tube, then a sharper flare).
 */
function bell(k) {
  const w = k.w ?? 26, h = k.h ?? 34, t = k.t ?? 3, fl = k.flare ?? 3;
  return outline(k, w, h, (P) => {
    const N = 18, pts = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      pts.push([t / 2 + (w / 2 - t / 2) * Math.pow(u, fl), -h / 2 + h * u]);
    }
    const right = pts.map(([x, y]) => P(x, y));
    const left = pts.slice().reverse().map(([x, y]) => P(-x, y));
    return 'M ' + [...right, ...left].join(' L ') + ' Z';
  });
}

/**
 * Slide — a trombone outer slide: two tubes joined by a U crook at the far
 * end, with a hand brace near the top. `x, y` is the centre as usual; `w` is
 * the rail spacing (centre to centre), `h` the length from the top of the
 * tubes to the outside of the crook, `t` the tube width, `brace` how far down
 * the hand brace sits. Crook points down; aim with `dir` / `rot`.
 */
function slide(k) {
  const w = k.w ?? 10, h = k.h ?? 64, t = k.t ?? 3, br = k.brace ?? 10;
  const Ro = w / 2 + t / 2, Ri = w / 2 - t / 2;
  return outline(k, w + t, h, (P, s) => {
    const r = (v) => rnd(v * s);
    const top = -h / 2, bot = h / 2 - Ro;                 // crook centre
    const tube = `M ${P(-Ro, top)} L ${P(-Ro, bot)} A ${r(Ro)} ${r(Ro)} 0 0 0 ${P(Ro, bot)} L ${P(Ro, top)}`
      + ` L ${P(Ri, top)} L ${P(Ri, bot)} A ${r(Ri)} ${r(Ri)} 0 0 1 ${P(-Ri, bot)} L ${P(-Ri, top)} Z`;
    const by = top + br;
    const brace = ` M ${P(-Ri, by - 1.2)} L ${P(Ri, by - 1.2)} L ${P(Ri, by + 1.2)} L ${P(-Ri, by + 1.2)} Z`;
    return tube + brace;
  });
}

/**
 * Tick — a light dotted line across a point, `w` long; a marker, not a key
 * (trombone positions already passed). Turn with `rot` / `dir`.
 */
function tick(k) {
  const w = k.w ?? 18;
  return `<line x1="${rnd(k.x - w / 2)}" y1="${k.y}" x2="${rnd(k.x + w / 2)}" y2="${k.y}" stroke="${LINE}"`
    + ` stroke-width="${k.t ?? 1.1}" stroke-dasharray=".01 2.4" stroke-linecap="round" stroke-opacity="${k.opacity ?? 0.8}"/>`;
}

const SHAPES = { circle, oval, pill, bar, spatula, lever, roller, teardrop, drop: teardrop, bean, taper, plate, leaf, dome, cylinder, pin, hook,
  'lh-hook': hook, 'rh-hook': (k) => hook({ ...k, flip: !k.flip }),
  flag, crook, paddle, ell, note, saucer, 'saucer-top': saucerTop, stacked, club, twin, bell, slide, tick };

/** Unrotated width/height of a key — used for alignment and relative placement. */
function bbox(k) {
  switch (k.shape) {
    case 'circle': { const r = (k.r ?? 9) + (k.ringed ? (k.ringGap ?? 2.4) : 0); return [r * 2, r * 2]; }
    case 'oval': { const rx = k.rx ?? 6.5, ry = k.ry ?? 3.8; return [rx * 2, ry * 2]; }
    case 'roller': { const rx = k.rx ?? 6, ry = k.ry ?? 3.2; return [rx * 2, ry * 2]; }
    case 'bar': return [k.w ?? 20, k.h ?? 5];
    case 'spatula': return [k.w ?? 15, k.h ?? 13];
    case 'lever': { const z = LEVER_SIZES[k.size] || LEVER_SIZES.md; return [k.w ?? z.w, k.h ?? z.h]; }
    case 'teardrop': case 'drop': return [k.w ?? 11, k.h ?? 20];
    case 'taper': return [(k.w ?? 8) + Math.abs(k.bend ?? 1.2), k.h ?? 24];
    case 'leaf': return [(k.w ?? 8) + Math.abs(k.bend ?? 1), k.h ?? 22];
    case 'pin': return [k.w ?? 8, (k.h ?? 16) + 2 * (k.knob ?? 2.6) + (k.armLen ?? 4)];
    case 'hook': case 'lh-hook': case 'rh-hook': return [k.w ?? 16, (k.h ?? 7) + (k.stem ?? 12)];
    case 'cylinder': return [k.w ?? 3.2, k.h ?? 7];
    case 'dome': return [k.w ?? 16, k.h ?? 8];
    case 'plate': return [k.w ?? 16, k.h ?? 14];
    case 'bean': return [(k.w ?? 8) + Math.abs(k.bend ?? 2.5), k.h ?? 20];
    case 'flag': return [k.w ?? 10, k.h ?? 26];
    case 'crook': case 'paddle': return [k.w ?? 26, k.h ?? (k.shape === 'crook' ? 9 : 7)];
    case 'ell': return [k.w ?? 16, k.h ?? 14];
    case 'note': return [k.w ?? 9, k.h ?? 18];
    case 'saucer': if (k.view === 'top') return bbox({ ...k, shape: 'saucer-top' }); return [(k.rx ?? 8) * 2, (k.ry ?? 4) * 2 + (k.depth ?? 2)];
    case 'saucer-top': { const z = SAUCER_SIZES[k.size] || SAUCER_SIZES.md; const d = ((k.r ?? z.r) + (k.rim ?? z.rim)) * 2; return [d, d]; }
    case 'stacked': { const r = k.r ?? 9; return [r * 2 + Math.abs(k.sdx ?? -2.6), r * 2 + Math.abs(k.sdy ?? 2.6)]; }
    case 'tick': return [k.w ?? 18, 1];
    case 'bell': return [k.w ?? 26, k.h ?? 34];
    case 'slide': return [(k.w ?? 10) + (k.t ?? 3), k.h ?? 64];
    case 'twin': return [(k.r ?? 10) * 2, (k.r ?? 10) * 2];
    case 'club': return [k.w ?? 6, k.h ?? 18];
    default: return [k.w ?? 8, k.h ?? 16];
  }
}

/** Compass directions for shapes that have a point or a stem. */
const DIR_ROT = { up: 0, 'up-right': 45, right: 90, 'down-right': 135, down: 180, 'down-left': -135, left: -90, 'up-left': -45 };

/** Draw one key. Unknown shapes fall back to a circle so a chart never breaks. */
function drawKey(k) {
  if (k.state === 'na' && k.hideWhenNA !== false) return '';
  const fn = SHAPES[k.shape] || circle;
  let out = fn(k);
  if (k.state === 'trill') {
    const top = k.r ?? (k.ry ?? (k.h ?? 9) / 2);
    out += `<path d="M ${k.x - 3.2} ${k.y - top - 3} l 3.2 -3.6 l 3.2 3.6" fill="none" stroke="${ACCENT}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  const rot = (k.rot || 0) + (DIR_ROT[k.dir] ?? 0);
  if (rot) {
    out = `<g transform="rotate(${rot} ${k.x} ${k.y})">${out}</g>`;
  }
  return out;
}


return {INK,LINE,KEY,ACCENT,INK2,HIGHLIGHT,PAPER,TEXT,FONT,STATES,DEFS,circle,oval,pill,plate,dome,pin,hook,bar,spatula,LEVER_SIZES,lever,cylinder,roller,teardrop,bean,leaf,taper,flag,crook,paddle,ell,note,saucer,SAUCER_SIZES,saucerTop,stacked,club,twin,bell,slide,tick,SHAPES,bbox,DIR_ROT,drawKey};
})();
const layouts=(()=>{
const {bbox}=keys;
/*
 * layout.js — resolves a layout's positioning shorthand into absolute
 * key geometry, once, before anything is drawn.
 *
 * Three ways to place a key, in increasing order of convenience:
 *
 *   1. absolute      x, y                       — the centre point
 *   2. cluster       cluster + dx/dy or flow    — relative to a cluster anchor
 *   3. relative      relativeTo + place + gap   — butted against another key
 *
 * Plus `align`, which changes WHICH POINT of the shape sits on the
 * coordinate, so spatulas of different sizes can share an edge.
 */


const RAD = Math.PI / 180;
const cache = new WeakMap();

/* Which point of the shape the coordinate refers to.
   "center" (default), or any combination of top/bottom/left/right. */
function alignShift(k) {
  const a = k.align || 'center';
  if (a === 'center') return [0, 0];
  const [w, h] = bbox(k);
  let sx = 0, sy = 0;
  if (a.includes('left')) sx = w / 2;
  if (a.includes('right')) sx = -w / 2;
  if (a.includes('top')) sy = h / 2;
  if (a.includes('bottom')) sy = -h / 2;
  return [sx, sy];
}

/* Auto-position for cluster members that don't give explicit dx/dy. */
function flowOffset(flow, i) {
  const f = flow || {};
  if (f.shape === 'arc') {
    const deg = (f.startAngle ?? 0) + i * (f.step ?? 18);
    const R = f.radius ?? 30;
    return {
      dx: Math.cos(deg * RAD) * R,
      dy: Math.sin(deg * RAD) * R,
      rot: f.rotateMembers ? (deg + (f.memberRotate ?? 0)) * (f.tilt ?? 1) : 0,
    };
  }
  const axis = f.axis ?? 'y';
  const pitch = f.pitch ?? 16;
  const drift = (f.drift ?? 0) * i;                       // steady lean
  const stagger = (f.stagger ?? 0) * (i % 2 ? 1 : 0);     // alternating offset
  const cross = drift + stagger;
  return axis === 'x'
    ? { dx: i * pitch, dy: cross, rot: 0 }
    : { dx: cross, dy: i * pitch, rot: 0 };
}

function placeRelative(k, ref) {
  const [w, h] = bbox(k);
  const [rw, rh] = bbox(ref);
  const gap = k.gap ?? 0;
  const [ox, oy] = k.offset || [0, 0];
  switch (k.place) {
    case 'below': return [ref.x + ox, ref.y + rh / 2 + gap + h / 2 + oy];
    case 'above': return [ref.x + ox, ref.y - rh / 2 - gap - h / 2 + oy];
    case 'right': return [ref.x + rw / 2 + gap + w / 2 + ox, ref.y + oy];
    case 'left':  return [ref.x - rw / 2 - gap - w / 2 + ox, ref.y + oy];
    default:      return [ref.x + ox, ref.y + oy];
  }
}

/**
 * Returns { keys, byId } with every key carrying absolute x, y and a final rot.
 * Result is cached per layout object.
 */
function resolveLayout(layout) {
  if (cache.has(layout)) return cache.get(layout);

  const clusters = Object.fromEntries((layout.clusters || []).map((c) => [c.id, c]));
  const counters = {};

  // merge defaults so bbox() sees real geometry
  const keys = layout.keys.map((k) => {
    const c = k.cluster ? clusters[k.cluster] : null;
    if (k.cluster && !c) throw new Error(`${layout.id}: key "${k.id}" names unknown cluster "${k.cluster}"`);
    return { ...(layout.defaults?.[k.shape || c?.defaults?.shape] || {}), ...(c?.defaults || {}), ...k };
  });
  const byId = Object.fromEntries(keys.map((k) => [k.id, k]));

  const settle = (k) => {
    const c = k.cluster ? clusters[k.cluster] : null;
    let x, y, rot = k.rot || 0;

    if (c) {
      const [ax, ay] = c.anchor || [0, 0];
      let dx, dy;
      if (k.dx != null || k.dy != null) {
        dx = k.dx || 0; dy = k.dy || 0;
      } else {
        const i = k.index ?? (counters[c.id] = (counters[c.id] ?? -1) + 1);
        const f = flowOffset(c.flow, i);
        dx = f.dx; dy = f.dy; rot += f.rot;
      }
      // per-key nudge on top of the flow position
      dx += k.ddx || 0; dy += k.ddy || 0;
      // rotate the whole cluster about its anchor
      const t = (c.rotate || 0) * RAD;
      x = ax + dx * Math.cos(t) - dy * Math.sin(t);
      y = ay + dx * Math.sin(t) + dy * Math.cos(t);
      rot += c.rotate || 0;
    } else if (k.relativeTo) {
      const ref = byId[k.relativeTo];
      if (!ref) throw new Error(`${layout.id}: key "${k.id}" references unknown key "${k.relativeTo}"`);
      if (ref.x == null) return false;                 // ref not settled yet
      [x, y] = placeRelative(k, ref);
      rot += k.inheritRotation === false ? 0 : (ref.rot || 0);
    } else {
      x = k.x ?? 0; y = k.y ?? 0;
    }

    const [sx, sy] = alignShift(k);
    k.x = x + sx; k.y = y + sy; k.rot = rot;
    return true;
  };

  // absolute + cluster keys first, then relative keys until they settle
  const pending = [];
  for (const k of keys) {
    if (k.relativeTo && !k.cluster) pending.push(k);
    else settle(k);
  }
  for (let pass = 0; pending.length && pass <= keys.length; pass++) {
    for (let i = pending.length - 1; i >= 0; i--) if (settle(pending[i])) pending.splice(i, 1);
  }
  if (pending.length) {
    throw new Error(`${layout.id}: circular relativeTo chain (${pending.map((k) => k.id).join(', ')})`);
  }

  const resolved = { ...layout, keys, byId, clusters };
  cache.set(layout, resolved);
  return resolved;
}

/** Bounding box of every key, so viewBox can be checked or auto-fitted. */
function contentBounds(layout, pad = 6) {
  const { keys } = resolveLayout(layout);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const k of keys) {
    const panel = (layout.panels || []).find((p) => p.id === (k.panel || 'front'));
    const [ox, oy] = panel?.origin || [0, 0];
    const [w, h] = bbox(k);
    const r = Math.hypot(w, h) / 2;   // rotation-safe
    x0 = Math.min(x0, k.x + ox - r); x1 = Math.max(x1, k.x + ox + r);
    y0 = Math.min(y0, k.y + oy - r); y1 = Math.max(y1, k.y + oy + r);
  }
  return [x0 - pad, y0 - pad, x1 - x0 + pad * 2, y1 - y0 + pad * 2];
}


return {resolveLayout,contentBounds};
})();
const renderer=(()=>{
const {drawKey,DEFS,LINE,KEY,TEXT,FONT}=keys;const {resolveLayout}=layouts;
/*
 * render.js — turns (instrument layout + fingering spec) into SVG.
 *
 * The layout describes WHERE every key sits and WHAT SHAPE it is.
 * The fingering only describes WHICH keys are down. That split is what
 * keeps fingering data terse enough to hand-write or generate.
 */



/* Resolve a fingering spec into a state for every key in the layout. */
function resolveStates(layout, fingering = {}) {
  const states = {};
  for (const k of layout.keys) states[k.id] = k.default ?? 'open';

  const put = (ids, state) => {
    if (!ids) return;
    for (const id of [].concat(ids)) {
      if (!(id in states)) throw new Error(`${layout.id}: unknown key "${id}"`);
      states[id] = state;
    }
  };

  put(fingering.down, 'closed');
  put(fingering.half, 'half');
  put(fingering.quarter, 'quarter');
  put(fingering.threeQuarter, 'three-q');
  put(fingering.ring, 'ring');
  put(fingering.optional, 'optional');
  put(fingering.trill, 'trill');
  put(fingering.absent, 'na');
  put(fingering.highlight, 'highlight');
  // explicit per-key override always wins
  for (const [id, st] of Object.entries(fingering.states || {})) put(id, st);
  // `showWith: [ids]` keys are guides that appear only while one of those keys
  // is in use (e.g. marks for the trombone positions the slide has passed)
  for (const k of layout.keys) {
    if (!k.showWith) continue;
    const on = k.showWith.some((id) => states[id] && states[id] !== 'open' && states[id] !== 'na');
    states[k.id] = on ? 'open' : 'na';
  }
  return states;
}

/* Two-tone modes: which keys take the second pressed colour. */
const TONES = {
  hand: (k) => (k.hand === 'R' ? 2 : 1),
};

/*
 * Layout variants — named, additive overrides kept inside the layout, e.g.
 * "variants": { "palm-bean": { "clusters": { "palm": {...} }, "keys": { "palm-d": {...} } } }
 * Unknown or missing names return the layout unchanged.
 */
const variantCache = new WeakMap();
function withVariant(layout, name) {
  // several variants stack in order: "palm-leaf side-levers" or ["palm-leaf", "side-levers"]
  const names = Array.isArray(name) ? name : String(name ?? '').split(/[\s,]+/).filter(Boolean);
  if (names.length > 1) return names.reduce((l, n) => withVariant(l, n), layout);
  name = names[0];
  const v = name && layout.variants?.[name];
  if (!v) return layout;
  let byName = variantCache.get(layout);
  if (!byName) variantCache.set(layout, (byName = {}));
  if (byName[name]) return byName[name];
  const merge = (list, patch = {}) => (list || []).map((x) => (patch[x.id]
    ? { ...x, ...patch[x.id], ...(x.defaults || patch[x.id].defaults ? { defaults: { ...x.defaults, ...patch[x.id].defaults } } : {}) }
    : x));
  return (byName[name] = {
    ...layout,
    clusters: merge(layout.clusters, v.clusters),
    keys: merge(layout.keys, v.keys),
    // a variant may add guide lines (e.g. an instrument body outline)
    ...(v.guides ? { guides: [...(layout.guides || []), ...v.guides] } : {}),
  });
}

/* Group keys by panel so the rear (thumb-side) view can be drawn separately. */
function byPanel(layout) {
  const panels = layout.panels?.length ? layout.panels : [{ id: 'front' }];
  return panels.map((p) => ({
    ...p,
    keys: layout.keys.filter((k) => (k.panel || 'front') === p.id),
  }));
}

/*
 * Key tag — a short label drawn with a key (e.g. a trombone slide position
 * number). `tag` is the text, `tagAt: [dx, dy]` its offset from the key
 * centre. Tags stay upright when the diagram is turned horizontal.
 */
function tagFor(k, o) {
  if (k.tag == null) return '';
  const [dx, dy] = k.tagAt || [0, 0];
  const x = k.x + dx, y = k.y + dy;
  const turn = o === 'horizontal' ? ` transform="rotate(90 ${x} ${y})"` : '';
  return `<text class="fc-tag" x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="${k.tagSize ?? 9}"`
    + ` font-weight="600" font-family="${FONT}" fill="${TEXT}"${turn}>${k.tag}</text>`;
}

/**
 * One fingering diagram (no title). Returns an SVG <g> fragment plus size.
 */
function diagramBody(rawLayout, fingering, opts = {}) {
  const layout = resolveLayout(withVariant(rawLayout, opts.variant));
  const tone = TONES[opts.twoTone] || (() => 1);
  const states = resolveStates(layout, fingering);
  const parts = [];

  for (const panel of byPanel(layout)) {
    const [ox, oy] = panel.origin || [0, 0];
    // each key carries its id and state so CSS (looks, apps) can target it
    const body = panel.keys
      // `hint: true` keys (visual aids) only draw with the `hints` render option
      .filter((k) => !k.hint || opts.hints)
      .map((k) => {
        const svg = drawKey({ ...k, state: states[k.id], tone: tone(k) });
        return svg && `<g class="fc-key" data-key="${k.id}" data-state="${states[k.id]}">${svg}${tagFor(k, opts.orient)}</g>`;
      })
      .join('');
    let frame = '';
    if (panel.id !== 'front' && panel.frame !== false && panel.box) {
      const [x, y, w, h] = panel.box;
      frame = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="${KEY}" fill-opacity="0.55"`
            + ` stroke="${LINE}" stroke-width="0.7" stroke-opacity="0.5"/>`
            + (panel.label
                ? `<text x="${x + w / 2}" y="${y - 3.5}" text-anchor="middle" font-size="5.5" font-weight="600"`
                + ` letter-spacing="0.6" fill="${LINE}" font-family="${FONT}">${String(panel.label).toUpperCase()}</text>`
                : '');
    }
    const guides = (panel.id === 'front' ? layout.guides || [] : [])
      .map((g) => `<line class="fc-guide" x1="${g.x1}" y1="${g.y1}" x2="${g.x2}" y2="${g.y2}" stroke="${LINE}"`
        + ` stroke-width="${g.width ?? 1.2}" stroke-linecap="round"`
        // `dash: "dotted"` (or a dasharray) for paths of travel, e.g. a trombone slide
        + (g.dash ? ` stroke-dasharray="${g.dash === 'dotted' ? '.01 2.6' : g.dash}"` : '') + `/>`).join('');
    parts.push(`<g transform="translate(${ox} ${oy})">${frame}${guides}${body}</g>`);
  }
  const out = parts.join('');
  return opts.look ? `<g class="fc-look-${opts.look}">${out}</g>` : out;
}

/*
 * Looks — whole-diagram treatments for app use (falling-tile targets,
 * backdrops). `ghost` fades everything (--fc-ghost); `dotted` draws unpressed
 * keys as dotted, unfilled outlines and leaves pressed keys solid.
 */
const LOOK_CSS = '<style>'
  + '.fc-look-ghost{opacity:var(--fc-ghost,.28)}'
  + '.fc-look-dotted .fc-key:not([data-state="closed"]):not([data-state="highlight"]) *,.fc-look-dotted .fc-guide'
  + '{stroke-dasharray:.01 2.4;stroke-linecap:round;stroke-width:1.5}'
  + '.fc-look-dotted .fc-key[data-state="open"] *{fill:none}'
  + '</style>';

/*
 * Orientation. 'horizontal' lays the instrument on its side, mouthpiece
 * left: the diagram turns a quarter anticlockwise and width/height swap.
 */
function orient(body, w, h, o) {
  if (o !== 'horizontal') return [body, w, h];
  return [`<g transform="translate(0 ${w}) rotate(-90)">${body}</g>`, h, w];
}

/**
 * A single labelled diagram as a standalone SVG.
 */
function renderFingering(layout, fingering, opts = {}) {
  const [, , vw, vh] = layout.viewBox;
  const [body, w, h] = orient(diagramBody(layout, fingering, opts), vw, vh, opts.orient);
  const titleH = opts.title === false ? 0 : 26;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h + titleH}" width="${opts.width || w}">`
    + DEFS + (opts.look ? LOOK_CSS : '')
    + (titleH
        ? `<text x="${w / 2}" y="17" text-anchor="middle" font-size="16" font-weight="600"`
        + ` font-family="${FONT}" fill="${TEXT}">${label(fingering, layout, opts)}</text>`
        : '')
    + `<g transform="translate(0 ${titleH})">${body}</g>`
    + `</svg>`;
}

/*
 * Pitch. Fingerings are always written pitch. A layout's `transpose` is the
 * semitones from written to sounding (B♭ trumpet -2, soprano recorder +12);
 * `horns` names versions of a shared layout with their own transpose, and
 * `horn` is the default one (e.g. saxophone: soprano/alto/tenor/baritone).
 */
const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function transposeFor(layout, horn) {
  const h = layout.horns?.[horn ?? layout.horn];
  return h ? h.transpose : (layout.transpose ?? 0);
}

/** Sounding note of a written fingering: { note, octave } (octave null if the fingering has none). */
function sounding(layout, f, opts = {}) {
  const semis = transposeFor(layout, opts.horn);
  if (!f.note || !semis) return { note: f.note, octave: f.octave ?? null };
  const acc = f.note.slice(1);
  const pc = LETTER[f.note[0]] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0);
  const abs = (f.octave ?? 4) * 12 + pc + semis;
  // flat-key horns (B♭, E♭, F) and flat-spelled notes read in flats
  const names = acc === 'b' || [3, 5, 10].includes(((semis % 12) + 12) % 12) ? FLATS : SHARPS;
  return { note: names[((abs % 12) + 12) % 12], octave: f.octave == null ? null : Math.floor(abs / 12) };
}

/* Title: an explicit label wins; otherwise the note, sounding if opts.pitch is "concert". */
function label(f, layout, opts = {}) {
  const note = f.label ?? (opts.pitch === 'concert' && layout ? sounding(layout, f, opts).note : f.note) ?? '';
  return note.replace(/b\b/g, '\u266d').replace(/#/g, '\u266f');
}

/**
 * A full chart sheet: many fingerings in a grid.
 * fingerings: [{ note, label?, note_text?, down: [...] }, ...]
 */
function renderChart(layout, fingerings, opts = {}) {
  const cols = opts.columns || 9;
  const [, , vw, vh] = layout.viewBox;
  const [, cw, ch] = orient('', vw, vh, opts.orient);
  const gapX = opts.gapX ?? 16;
  const gapY = opts.gapY ?? 34;
  const titleH = 30;
  const cellH = ch + titleH;
  const rows = Math.ceil(fingerings.length / cols);
  const W = cols * cw + (cols - 1) * gapX;
  const H = rows * cellH + (rows - 1) * gapY;

  const cells = fingerings.map((f, i) => {
    const cx = (i % cols) * (cw + gapX);
    const cy = Math.floor(i / cols) * (cellH + gapY);
    const note = f.note_text
      ? `<text x="${cw / 2}" y="29" text-anchor="middle" font-size="6.5" font-weight="500" fill="${LINE}"`
      + ` font-family="${FONT}">${f.note_text}</text>`
      : '';
    return `<g transform="translate(${cx} ${cy})">${note}`
      + `<text x="${cw / 2}" y="19" text-anchor="middle" font-size="17" font-weight="600"`
      + ` font-family="${FONT}" fill="${TEXT}">${label(f, layout, opts)}</text>`
      + `<g transform="translate(0 ${titleH})">${orient(diagramBody(layout, f, opts), vw, vh, opts.orient)[0]}</g></g>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -14 ${W} ${H + 14}" width="${opts.width || W}">`
    + DEFS + (opts.look ? LOOK_CSS : '') + cells + `</svg>`;
}



return {resolveStates,withVariant,diagramBody,LOOK_CSS,renderFingering,transposeFor,sounding,renderChart};
})();
const data={"fingerings_trombone":{"instrument":"trombone","pitch":"written","note":"Tenor trombone, E2 to C5, slide positions 1–7 (concert pitch, bass clef). Alternates are the other usable positions; note_text flags positions played slightly in or out.","fingerings":[{"note":"E","octave":2,"down":["pos7"]},{"note":"F","octave":2,"down":["pos6"]},{"note":"F#","octave":2,"down":["pos5"]},{"note":"G","octave":2,"down":["pos4"]},{"note":"G#","octave":2,"down":["pos3"]},{"note":"A","octave":2,"down":["pos2"]},{"note":"A#","octave":2,"down":["pos1"]},{"note":"B","octave":2,"down":["pos7"]},{"note":"C","octave":3,"down":["pos6"]},{"note":"C#","octave":3,"down":["pos5"]},{"note":"D","octave":3,"down":["pos4"]},{"note":"D#","octave":3,"down":["pos3"]},{"note":"E","octave":3,"down":["pos2"]},{"note":"F","octave":3,"down":["pos1"],"alternates":[{"down":["pos6"]}]},{"note":"F#","octave":3,"down":["pos5"]},{"note":"G","octave":3,"down":["pos4"]},{"note":"G#","octave":3,"down":["pos3"]},{"note":"A","octave":3,"down":["pos2"],"alternates":[{"down":["pos6"]}]},{"note":"A#","octave":3,"down":["pos1"],"alternates":[{"down":["pos5"]}]},{"note":"B","octave":3,"down":["pos4"]},{"note":"C","octave":4,"down":["pos3"]},{"note":"C#","octave":4,"down":["pos2"]},{"note":"D","octave":4,"down":["pos1"],"alternates":[{"down":["pos4"]}],"note_text":"alt 4 slightly lowered"},{"note":"D#","octave":4,"down":["pos3"]},{"note":"E","octave":4,"down":["pos2"]},{"note":"F","octave":4,"down":["pos1"]},{"note":"F#","octave":4,"down":["pos3"],"note_text":"3 raised (slide in)"},{"note":"G","octave":4,"down":["pos2"],"note_text":"2 raised (slide in)"},{"note":"G#","octave":4,"down":["pos3"]},{"note":"A","octave":4,"down":["pos2"]},{"note":"A#","octave":4,"down":["pos1"],"alternates":[{"down":["pos3"]}]},{"note":"B","octave":4,"down":["pos2"],"alternates":[{"down":["pos4"]}]},{"note":"C","octave":5,"down":["pos1"],"alternates":[{"down":["pos3"]}]}]},"fingerings_recorder":{"instrument":"recorder","pitch":"written","note":"Soprano recorder, baroque fingering, written C4 to C6 (sounds an octave higher). Thumb in \"half\" is pinched (thumbnail in the hole) for the second octave from E6. Double holes: h6a/h7a are the large holes, h6b/h7b the small; covering only the large hole gives the semitone (C♯5, D♯5).","fingerings":[{"note":"C","octave":4,"down":["thumb","h1","h2","h3","h4","h5","h6a","h6b","h7a","h7b"]},{"note":"C#","octave":4,"down":["thumb","h1","h2","h3","h4","h5","h6a","h6b","h7a"]},{"note":"D","octave":4,"down":["thumb","h1","h2","h3","h4","h5","h6a","h6b"]},{"note":"D#","octave":4,"down":["thumb","h1","h2","h3","h4","h5","h6a"]},{"note":"E","octave":4,"down":["thumb","h1","h2","h3","h4","h5"]},{"note":"F","octave":4,"down":["thumb","h1","h2","h3","h4","h6a","h6b","h7a","h7b"]},{"note":"F#","octave":4,"down":["thumb","h1","h2","h3","h5","h6a","h6b"]},{"note":"G","octave":4,"down":["thumb","h1","h2","h3"]},{"note":"G#","octave":4,"down":["thumb","h1","h2","h4","h5","h6a","h6b"]},{"note":"A","octave":4,"down":["thumb","h1","h2"]},{"note":"A#","octave":4,"down":["thumb","h1","h3","h4"]},{"note":"B","octave":4,"down":["thumb","h1"]},{"note":"C","octave":5,"down":["thumb","h2"]},{"note":"C#","octave":5,"down":["h1","h2"]},{"note":"D","octave":5,"down":["h2"]},{"note":"D#","octave":5,"down":["h1","h2","h3","h4","h5","h6a","h6b"]},{"note":"E","octave":5,"down":["h1","h2","h3","h4","h5"],"half":["thumb"]},{"note":"F","octave":5,"down":["h1","h2","h3","h4","h6a","h6b"],"half":["thumb"]},{"note":"F#","octave":5,"down":["h1","h2","h3","h5"],"half":["thumb"]},{"note":"G","octave":5,"down":["h1","h2","h3"],"half":["thumb"]},{"note":"G#","octave":5,"down":["h1","h2","h4"],"half":["thumb"]},{"note":"A","octave":5,"down":["h1","h2"],"half":["thumb"]},{"note":"A#","octave":5,"down":["h1","h2","h3","h5","h6a","h6b"],"half":["thumb"]},{"note":"B","octave":5,"down":["h1","h2","h4","h5"],"half":["thumb"]},{"note":"C","octave":6,"down":["h1","h4","h5"],"half":["thumb"]}]},"fingerings_saxophone":{"instrument":"saxophone","pitch":"written","note":"Normal range, written B♭3 to F♯6, checked against a published chart. The lowest B♭, B and C♯ show the RH low C key as optional: the chart holds it down, most horns close it automatically. Altissimo lives in saxophone-altissimo.json.","fingerings":[{"note":"Bb","note_text":"lowest note","octave":3,"down":["lh1","lh2","lh3","rh1","rh2","rh3","lh-bb"],"optional":["rh-c"]},{"note":"B","octave":3,"down":["lh1","lh2","lh3","rh1","rh2","rh3","lh-b"],"optional":["rh-c"]},{"note":"C","octave":4,"down":["lh1","lh2","lh3","rh1","rh2","rh3","rh-c"]},{"note":"C#","octave":4,"down":["lh1","lh2","lh3","rh1","rh2","rh3","lh-cs"],"optional":["rh-c"]},{"note":"D","octave":4,"down":["lh1","lh2","lh3","rh1","rh2","rh3"]},{"note":"Eb","octave":4,"down":["lh1","lh2","lh3","rh1","rh2","rh3","rh-eb"]},{"note":"E","octave":4,"down":["lh1","lh2","lh3","rh1","rh2"]},{"note":"F","octave":4,"down":["lh1","lh2","lh3","rh1"]},{"note":"F#","octave":4,"down":["lh1","lh2","lh3","rh2"],"alternates":[{"down":["lh1","lh2","lh3","rh1","alt-fs"]}]},{"note":"G","octave":4,"down":["lh1","lh2","lh3"]},{"note":"G#","octave":4,"down":["lh1","lh2","lh3","lh-gs"]},{"note":"A","octave":4,"down":["lh1","lh2"]},{"note":"Bb","note_text":"alternate B♭ fingerings","octave":4,"down":["lh1","bis"],"alternates":[{"down":["lh1","lh2","side-bb"]},{"down":["lh1","rh2"]}]},{"note":"B","octave":4,"down":["lh1"]},{"note":"C","octave":5,"down":["lh2"],"alternates":[{"down":["lh1","side-c"]}]},{"note":"C#","octave":5,"down":[]},{"note":"D","octave":5,"down":["octave","lh1","lh2","lh3","rh1","rh2","rh3"]},{"note":"Eb","octave":5,"down":["octave","lh1","lh2","lh3","rh1","rh2","rh3","rh-eb"]},{"note":"E","octave":5,"down":["octave","lh1","lh2","lh3","rh1","rh2"]},{"note":"F","octave":5,"down":["octave","lh1","lh2","lh3","rh1"]},{"note":"F#","octave":5,"down":["octave","lh1","lh2","lh3","rh2"],"alternates":[{"down":["octave","lh1","lh2","lh3","rh1","alt-fs"]}]},{"note":"G","octave":5,"down":["octave","lh1","lh2","lh3"]},{"note":"G#","octave":5,"down":["octave","lh1","lh2","lh3","lh-gs"]},{"note":"A","octave":5,"down":["octave","lh1","lh2"]},{"note":"Bb","note_text":"alternate B♭ fingerings","octave":5,"down":["octave","lh1","bis"],"alternates":[{"down":["octave","lh1","lh2","side-bb"]},{"down":["octave","lh1","rh2"]}]},{"note":"B","octave":5,"down":["octave","lh1"]},{"note":"C","octave":6,"down":["octave","lh2"],"alternates":[{"down":["octave","lh1","side-c"]}]},{"note":"C#","octave":6,"down":["octave"]},{"note":"D","octave":6,"down":["octave","palm-d"]},{"note":"Eb","octave":6,"down":["octave","palm-d","palm-eb"]},{"note":"E","octave":6,"down":["octave","palm-d","palm-eb","side-e"],"alternates":[{"down":["octave","front-f","lh2","lh3"]}]},{"note":"F","octave":6,"down":["octave","palm-d","palm-eb","palm-f","side-e"],"alternates":[{"down":["octave","front-f","lh2"]}]},{"note":"F#","octave":6,"down":["octave","palm-d","palm-eb","palm-f","side-e","high-fs"],"alternates":[{"down":["octave","front-f","lh2","side-bb"]},{"down":["octave","front-f","lh2","high-fs"]}]}]},"fingerings_flute":{"instrument":"flute","pitch":"written","note":"Full chart, C4 to C7, standard Boehm fingerings with the chart alternates (B♭ with the thumb B♭ lever as an alternate; trill keys for B♭6, B6 and C7). Mechanism cups are not listed.","fingerings":[{"note":"C","octave":4,"down":["thumb-b","lh1","lh2","lh3","rh1","rh2","rh3","foot-c","foot-cs"]},{"note":"C#","octave":4,"down":["thumb-b","lh1","lh2","lh3","rh1","rh2","rh3","foot-cs"]},{"note":"D","octave":4,"down":["thumb-b","lh1","lh2","lh3","rh1","rh2","rh3"]},{"note":"D#","octave":4,"down":["thumb-b","lh1","lh2","lh3","rh1","rh2","rh3","rh-eb"]},{"note":"E","octave":4,"down":["thumb-b","lh1","lh2","lh3","rh1","rh2","rh-eb"]},{"note":"F","octave":4,"down":["thumb-b","lh1","lh2","lh3","rh1","rh-eb"]},{"note":"F#","octave":4,"down":["thumb-b","lh1","lh2","lh3","rh3","rh-eb"],"alternates":[{"down":["thumb-b","lh1","lh2","lh3","rh2","rh-eb"]}]},{"note":"G","octave":4,"down":["thumb-b","lh1","lh2","lh3","rh-eb"]},{"note":"G#","octave":4,"down":["thumb-b","lh1","lh2","lh3","lh-gs","rh-eb"]},{"note":"A","octave":4,"down":["thumb-b","lh1","lh2","rh-eb"],"alternates":[{"down":["thumb-b","lh1","lh2","lh-gs","rh1","rh3","rh-eb"]}]},{"note":"A#","octave":4,"down":["thumb-b","lh1","rh1","rh-eb"],"alternates":[{"down":["thumb-bb","lh1","rh-eb"]}]},{"note":"B","octave":4,"down":["thumb-b","lh1","rh-eb"]},{"note":"C","octave":5,"down":["lh1","rh-eb"],"alternates":[{"down":["lh1","lh2","lh3","rh1","rh2","rh3","foot-c","foot-cs"]}]},{"note":"C#","octave":5,"down":["rh-eb"],"alternates":[{"down":["lh2","lh3","rh1","rh2","rh3","foot-cs"]}]},{"note":"D","octave":5,"down":["thumb-b","lh2","lh3","rh1","rh2","rh3"]},{"note":"D#","octave":5,"down":["thumb-b","lh2","lh3","rh1","rh2","rh3","rh-eb"]},{"note":"E","octave":5,"down":["thumb-b","lh1","lh2","lh3","rh1","rh2","rh-eb"]},{"note":"F","octave":5,"down":["thumb-b","lh1","lh2","lh3","rh1","rh-eb"]},{"note":"F#","octave":5,"down":["thumb-b","lh1","lh2","lh3","rh3","rh-eb"],"alternates":[{"down":["thumb-b","lh1","lh2","lh3","rh2","rh-eb"]}]},{"note":"G","octave":5,"down":["thumb-b","lh1","lh2","lh3","rh-eb"]},{"note":"G#","octave":5,"down":["thumb-b","lh1","lh2","lh3","lh-gs","rh-eb"]},{"note":"A","octave":5,"down":["thumb-b","lh1","lh2","rh-eb"],"alternates":[{"down":["thumb-b","lh1","lh2","lh-gs","rh1","rh3","rh-eb"]}]},{"note":"A#","octave":5,"down":["thumb-b","lh1","rh1","rh-eb"],"alternates":[{"down":["thumb-bb","lh1","rh-eb"]}]},{"note":"B","octave":5,"down":["thumb-b","lh1","rh-eb"]},{"note":"C","octave":6,"down":["lh1","rh-eb"],"alternates":[{"down":["lh1","lh2","lh3","rh1","rh2","rh3","foot-c","foot-cs"]}]},{"note":"C#","octave":6,"down":["rh-eb"],"alternates":[{"down":["lh2","lh3","rh1","rh2","rh3","foot-cs"]}]},{"note":"D","octave":6,"down":["thumb-b","lh2","lh3","rh-eb"]},{"note":"D#","octave":6,"down":["thumb-b","lh1","lh2","lh3","lh-gs","rh1","rh2","rh3","rh-eb"]},{"note":"E","octave":6,"down":["thumb-b","lh1","lh2","rh1","rh2","rh-eb"]},{"note":"F","octave":6,"down":["thumb-b","lh1","lh3","rh1","rh-eb"]},{"note":"F#","octave":6,"down":["thumb-b","lh1","lh3","rh3","rh-eb"],"alternates":[{"down":["thumb-b","lh1","lh3","rh3","foot-cs"]}]},{"note":"G","octave":6,"down":["lh1","lh2","lh3","rh-eb"]},{"note":"G#","octave":6,"down":["lh2","lh3","lh-gs","rh-eb"],"alternates":[{"down":["lh2","lh3","lh-gs","rh2","rh3","rh-eb"]}]},{"note":"A","octave":6,"down":["thumb-b","lh2","rh1","rh-eb"],"alternates":[{"down":["thumb-b","lh2","rh1","foot-cs"]}]},{"note":"A#","octave":6,"down":["thumb-b","rh1","trill-d"],"alternates":[{"down":["thumb-bb","lh1","lh3","trill-d","rh3"]}]},{"note":"B","octave":6,"down":["thumb-b","lh1","lh3","trill-ds"],"alternates":[{"down":["thumb-b","lh1","lh3","trill-d","trill-ds","rh3","rh-eb"]}]},{"note":"C","octave":7,"down":["lh1","lh2","lh3","lh-gs","rh1"],"alternates":[{"down":["lh1","lh2","lh3","lh-gs","rh1","rh2","trill-ds"]}]}]},"fingerings_trumpet":{"instrument":"trumpet","pitch":"written","note":"B♭ trumpet, written F♯3 to C6, standard valve combinations. Sounds a major second lower.","fingerings":[{"note":"F#","octave":3,"down":["v1","v2","v3"]},{"note":"G","octave":3,"down":["v1","v3"]},{"note":"G#","octave":3,"down":["v2","v3"]},{"note":"A","octave":3,"down":["v1","v2"]},{"note":"A#","octave":3,"down":["v1"]},{"note":"B","octave":3,"down":["v2"]},{"note":"C","octave":4,"down":[]},{"note":"C#","octave":4,"down":["v1","v2","v3"]},{"note":"D","octave":4,"down":["v1","v3"]},{"note":"D#","octave":4,"down":["v2","v3"]},{"note":"E","octave":4,"down":["v1","v2"]},{"note":"F","octave":4,"down":["v1"]},{"note":"F#","octave":4,"down":["v2"]},{"note":"G","octave":4,"down":[]},{"note":"G#","octave":4,"down":["v2","v3"]},{"note":"A","octave":4,"down":["v1","v2"]},{"note":"A#","octave":4,"down":["v1"]},{"note":"B","octave":4,"down":["v2"]},{"note":"C","octave":5,"down":[]},{"note":"C#","octave":5,"down":["v1","v2"]},{"note":"D","octave":5,"down":["v1"]},{"note":"D#","octave":5,"down":["v2"]},{"note":"E","octave":5,"down":[]},{"note":"F","octave":5,"down":["v1"]},{"note":"F#","octave":5,"down":["v2"]},{"note":"G","octave":5,"down":[]},{"note":"G#","octave":5,"down":["v2","v3"]},{"note":"A","octave":5,"down":["v1","v2"]},{"note":"A#","octave":5,"down":["v1"]},{"note":"B","octave":5,"down":["v2"]},{"note":"C","octave":6,"down":[]}]},"fingerings_clarinet":{"instrument":"clarinet","pitch":"written","note":"B♭ clarinet (17-key Boehm), written E3 to A6, read off a standard maker's chart: chalumeau, throat, clarion and altissimo up to A6, with the chart's alternates. Key names follow the layout ids by function (RH pinky: F/C front, E/B, F♯/C♯, A♭/E♭). The throat trill keys use trill-3/trill-4 (lowest two). No key on the chart went unmapped.","fingerings":[{"note":"E","octave":3,"down":["thumb-hole","lh1","lh2","lh3","rh1","rh2","rh3","lh-e-b","rh-f-c"],"alternates":[{"down":["thumb-hole","lh1","lh2","lh3","rh1","rh2","rh3","rh-e-b"]}]},{"note":"F","octave":3,"down":["thumb-hole","lh1","lh2","lh3","rh1","rh2","rh3","rh-f-c"],"alternates":[{"down":["thumb-hole","lh1","lh2","lh3","rh1","rh2","rh3","lh-f-c"]}]},{"note":"F#","octave":3,"down":["thumb-hole","lh1","lh2","lh3","rh1","rh2","rh3","lh-fs-cs","rh-f-c"],"alternates":[{"down":["thumb-hole","lh1","lh2","lh3","rh1","rh2","rh3","rh-fs-cs"]}]},{"note":"G","octave":3,"down":["thumb-hole","lh1","lh2","lh3","rh1","rh2","rh3"]},{"note":"G#","octave":3,"down":["thumb-hole","lh1","lh2","lh3","rh1","rh2","rh3","rh-ab-eb"]},{"note":"A","octave":3,"down":["thumb-hole","lh1","lh2","lh3","rh1","rh2"]},{"note":"A#","octave":3,"down":["thumb-hole","lh1","lh2","lh3","rh1"]},{"note":"B","octave":3,"down":["thumb-hole","lh1","lh2","lh3","rh2"],"alternates":[{"down":["thumb-hole","lh1","lh2","lh3","rh1","rh-side-eb"]}]},{"note":"C","octave":4,"down":["thumb-hole","lh1","lh2","lh3"]},{"note":"C#","octave":4,"down":["thumb-hole","lh1","lh2","lh3","lh-cs-gs"]},{"note":"D","octave":4,"down":["thumb-hole","lh1","lh2"]},{"note":"D#","octave":4,"down":["thumb-hole","lh1","lh2","trill-4"],"alternates":[{"down":["thumb-hole","lh1","lh2","lh1-eb"]}]},{"note":"E","octave":4,"down":["thumb-hole","lh1"]},{"note":"F","octave":4,"down":["thumb-hole"]},{"note":"F#","octave":4,"down":["lh1"],"alternates":[{"down":["thumb-hole","trill-3","trill-4"]}]},{"note":"G","octave":4,"down":[]},{"note":"G#","octave":4,"down":["throat-gs"]},{"note":"A","octave":4,"down":["throat-a"]},{"note":"A#","octave":4,"down":["throat-a","register"],"alternates":[{"down":["throat-a","trill-4"]}]},{"note":"B","octave":4,"down":["register","thumb-hole","lh1","lh2","lh3","rh1","rh2","rh3","lh-e-b","rh-f-c"],"alternates":[{"down":["register","thumb-hole","lh1","lh2","lh3","rh1","rh2","rh3","rh-e-b"]}]},{"note":"C","octave":5,"down":["register","thumb-hole","lh1","lh2","lh3","rh1","rh2","rh3","rh-f-c"],"alternates":[{"down":["register","thumb-hole","lh1","lh2","lh3","rh1","rh2","rh3","lh-f-c"]}]},{"note":"C#","octave":5,"down":["register","thumb-hole","lh1","lh2","lh3","rh1","rh2","rh3","lh-fs-cs","rh-f-c"],"alternates":[{"down":["register","thumb-hole","lh1","lh2","lh3","rh1","rh2","rh3","rh-fs-cs"]}]},{"note":"D","octave":5,"down":["register","thumb-hole","lh1","lh2","lh3","rh1","rh2","rh3"]},{"note":"D#","octave":5,"down":["register","thumb-hole","lh1","lh2","lh3","rh1","rh2","rh3","rh-ab-eb"]},{"note":"E","octave":5,"down":["register","thumb-hole","lh1","lh2","lh3","rh1","rh2"]},{"note":"F","octave":5,"down":["register","thumb-hole","lh1","lh2","lh3","rh1"]},{"note":"F#","octave":5,"down":["register","thumb-hole","lh1","lh2","lh3","rh2"],"alternates":[{"down":["register","thumb-hole","lh1","lh2","lh3","rh1","rh-side-eb"]}]},{"note":"G","octave":5,"down":["register","thumb-hole","lh1","lh2","lh3"]},{"note":"G#","octave":5,"down":["register","thumb-hole","lh1","lh2","lh3","lh-cs-gs"]},{"note":"A","octave":5,"down":["register","thumb-hole","lh1","lh2"]},{"note":"A#","octave":5,"down":["register","thumb-hole","lh1","lh2","trill-4"],"alternates":[{"down":["register","thumb-hole","lh1","lh2","lh1-eb"]}]},{"note":"B","octave":5,"down":["register","thumb-hole","lh1"]},{"note":"C","octave":6,"down":["register","thumb-hole"]},{"note":"C#","octave":6,"down":["register","thumb-hole","lh2","lh3","rh1","rh2"],"alternates":[{"down":["register","thumb-hole","trill-3","trill-4"]}]},{"note":"D","octave":6,"down":["register","thumb-hole","lh2","lh3","rh1","rh-ab-eb"],"alternates":[{"down":["register","thumb-hole","trill-4"]}]},{"note":"D#","octave":6,"down":["register","thumb-hole","lh2","lh3","rh1","rh-side-eb","rh-ab-eb"],"alternates":[{"down":["register","thumb-hole","lh2","lh3","rh2","rh-ab-eb"]}]},{"note":"E","octave":6,"down":["register","thumb-hole","lh2","lh3","rh-ab-eb"]},{"note":"F","octave":6,"down":["register","thumb-hole","lh2","lh3","lh-cs-gs","rh-ab-eb"],"alternates":[{"down":["register","thumb-hole","lh1","lh2","lh3","lh-cs-gs","rh1","rh2","rh3"]}]},{"note":"F#","octave":6,"down":["register","thumb-hole","lh2","rh-ab-eb"],"alternates":[{"down":["register","thumb-hole","lh1","lh2","lh3","rh1","rh2","rh3","rh-ab-eb"]}]},{"note":"G","octave":6,"down":["register","thumb-hole","lh2","rh1","rh2","rh-ab-eb"],"alternates":[{"down":["register","lh2","lh3","rh1","rh-ab-eb"]}]},{"note":"G#","octave":6,"down":["register","thumb-hole","lh2","lh3","rh1","rh-side-eb","rh-ab-eb"],"alternates":[{"down":["register","thumb-hole","lh2","lh3","rh1","rh2","rh3","lh-fs-cs","rh-f-c"]}]},{"note":"A","octave":6,"down":["register","thumb-hole","lh2","lh3","lh-fs-cs","rh-ab-eb"]}]},"instruments_trombone":{"id":"trombone","name":"Trombone (tenor)","family":"brass","transpose":0,"ranges":{"beginner":{"low":"F2","high":"G3"},"intermediate":{"low":"E2","high":"D4"},"pro":{"low":"E2","high":"C5"}},"registers":[{"from":"E2","name":"Lowest"},{"from":"C3","name":"Low"},{"from":"C4","name":"Middle"},{"from":"C5","name":"High"}],"note":"Mouthpiece at the top, slide travelling down (orient: \"horizontal\" gives the usual side view, slide to the right). The body (mouthpiece, bell section and bell) is always drawn; dotted rails mark where the slide travels. Spacing follows the real instrument: the slide hand is level with the bell rim at 3rd position. Seven slide keys, pos1 to pos7, are hidden until a fingering presses one: a fingering lists exactly one position. Each position carries its number as a tag. With the hints render option, light dotted marks show the hand positions the slide has passed (keys with showWith appear only while one of those positions is in use).","viewBox":[0,0,64,154],"panels":[{"id":"front"}],"guides":[{"id":"inner-left","x1":22,"y1":14,"x2":22,"y2":94,"width":1.4},{"id":"inner-right","x1":32,"y1":14,"x2":32,"y2":94,"width":1.4},{"id":"inner-brace","x1":22,"y1":22,"x2":32,"y2":22,"width":1.4},{"id":"travel-left","x1":22,"y1":94,"x2":22,"y2":148,"width":1.2,"dash":"dotted"},{"id":"travel-right","x1":32,"y1":94,"x2":32,"y2":148,"width":1.2,"dash":"dotted"},{"id":"bell-crook-up","x1":32,"y1":14,"x2":32,"y2":3,"width":2.4},{"id":"bell-crook","x1":32,"y1":3,"x2":46,"y2":3,"width":2.4},{"id":"bell-tube","x1":46,"y1":3,"x2":46,"y2":25,"width":2.4}],"keys":[{"id":"mouthpiece","label":"Mouthpiece","shape":"teardrop","w":6,"h":10,"x":22,"y":8,"dir":"down","group":"body"},{"id":"bell","label":"Bell","shape":"bell","w":22,"h":34,"t":3,"x":46,"y":42,"group":"body"},{"id":"mark1","label":"Position 1 mark","shape":"tick","w":20,"x":27,"y":43,"showWith":["pos2","pos3","pos4","pos5","pos6","pos7"],"group":"marks","hint":true},{"id":"mark2","label":"Position 2 mark","shape":"tick","w":20,"x":27,"y":51,"showWith":["pos3","pos4","pos5","pos6","pos7"],"group":"marks","hint":true},{"id":"mark3","label":"Position 3 mark","shape":"tick","w":20,"x":27,"y":59,"showWith":["pos4","pos5","pos6","pos7"],"group":"marks","hint":true},{"id":"mark4","label":"Position 4 mark","shape":"tick","w":20,"x":27,"y":67,"showWith":["pos5","pos6","pos7"],"group":"marks","hint":true},{"id":"mark5","label":"Position 5 mark","shape":"tick","w":20,"x":27,"y":75,"showWith":["pos6","pos7"],"group":"marks","hint":true},{"id":"mark6","label":"Position 6 mark","shape":"tick","w":20,"x":27,"y":83,"showWith":["pos7"],"group":"marks","hint":true},{"id":"pos1","label":"Slide position 1","shape":"slide","w":10,"h":61,"t":3,"x":27,"y":69.5,"default":"na","hand":"R","digit":"slide","group":"slide","brace":4,"tag":"1","tagAt":[-13.5,-26.5]},{"id":"pos2","label":"Slide position 2","shape":"slide","w":10,"h":61,"t":3,"x":27,"y":77.5,"default":"na","hand":"R","digit":"slide","group":"slide","brace":4,"tag":"2","tagAt":[-13.5,-26.5]},{"id":"pos3","label":"Slide position 3","shape":"slide","w":10,"h":61,"t":3,"x":27,"y":85.5,"default":"na","hand":"R","digit":"slide","group":"slide","brace":4,"tag":"3","tagAt":[-13.5,-26.5]},{"id":"pos4","label":"Slide position 4","shape":"slide","w":10,"h":61,"t":3,"x":27,"y":93.5,"default":"na","hand":"R","digit":"slide","group":"slide","brace":4,"tag":"4","tagAt":[-13.5,-26.5]},{"id":"pos5","label":"Slide position 5","shape":"slide","w":10,"h":61,"t":3,"x":27,"y":101.5,"default":"na","hand":"R","digit":"slide","group":"slide","brace":4,"tag":"5","tagAt":[-13.5,-26.5]},{"id":"pos6","label":"Slide position 6","shape":"slide","w":10,"h":61,"t":3,"x":27,"y":109.5,"default":"na","hand":"R","digit":"slide","group":"slide","brace":4,"tag":"6","tagAt":[-13.5,-26.5]},{"id":"pos7","label":"Slide position 7","shape":"slide","w":10,"h":61,"t":3,"x":27,"y":117.5,"default":"na","hand":"R","digit":"slide","group":"slide","brace":4,"tag":"7","tagAt":[-13.5,-26.5]}]},"instruments_recorder":{"id":"recorder","name":"Recorder (baroque fingering)","family":"recorder","transpose":12,"ranges":{"beginner":{"low":"C4","high":"C6"},"intermediate":{"low":"C4","high":"C6"},"pro":{"low":"C4","high":"C6"}},"registers":[{"from":"C4","name":"Low"},{"from":"C5","name":"Middle"},{"from":"C6","name":"High"}],"note":"Thumb takes half/quarter states for pinching. Holes 6 and 7 are double on most baroque instruments, drawn as a twin: one ring with a large (a) and a small (b) hole; treat h6a/h6b and h7a/h7b as one hole on a German-fingering or single-hole instrument.","viewBox":[0,0,64,208],"defaults":{"circle":{"r":9},"pill":{"w":8,"h":14}},"panels":[{"id":"front"}],"variants":{"split-holes":{"note":"Double holes drawn as two separate circles side by side.","keys":{"h6a":{"shape":"circle","r":6,"x":31},"h6b":{"shape":"circle","r":6,"x":49},"h7a":{"shape":"circle","r":6,"x":31},"h7b":{"shape":"circle","r":6,"x":49}}}},"keys":[{"id":"thumb","label":"Thumb hole","shape":"circle","r":8,"x":17,"y":43.5,"hand":"L","digit":"thumb","group":"rear"},{"id":"h1","label":"Hole 1","shape":"circle","r":9,"x":40,"y":30,"hand":"L","digit":"1","group":"h1"},{"id":"h2","label":"Hole 2","shape":"circle","r":9,"x":40,"y":57,"hand":"L","digit":"2","group":"h2"},{"id":"h3","label":"Hole 3","shape":"circle","r":9,"x":40,"y":84,"hand":"L","digit":"3","group":"h3"},{"id":"h4","label":"Hole 4","shape":"circle","r":9,"x":40,"y":111,"hand":"R","digit":"1","group":"h4"},{"id":"h5","label":"Hole 5","shape":"circle","r":9,"x":40,"y":138,"hand":"R","digit":"2","group":"h5"},{"id":"h6a","label":"Hole 6 (large)","shape":"twin","r":11,"x":40,"y":165,"hand":"R","digit":"3","group":"h6","part":"a"},{"id":"h6b","label":"Hole 6 (small)","shape":"twin","r":11,"x":40,"y":165,"hand":"R","digit":"3","group":"h6","part":"b"},{"id":"h7a","label":"Hole 7 (large)","shape":"twin","r":11,"x":40,"y":192,"hand":"R","digit":"1","group":"h7","part":"a"},{"id":"h7b","label":"Hole 7 (small)","shape":"twin","r":11,"x":40,"y":192,"hand":"R","digit":"1","group":"h7","part":"b"}]},"instruments_saxophone":{"id":"saxophone","name":"Saxophone","family":"single-reed","transpose":-9,"ranges":{"beginner":{"low":"Bb3","high":"C6"},"intermediate":{"low":"Bb3","high":"F6"},"pro":{"low":"Bb3","high":"F7"}},"registers":[{"from":"Bb3","name":"Lowest"},{"from":"C4","name":"Low"},{"from":"C5","name":"Middle"},{"from":"C6","name":"High"},{"from":"G6","name":"Altissimo"}],"horn":"alto","horns":{"soprano":{"name":"B♭ soprano","transpose":-2},"alto":{"name":"E♭ alto","transpose":-9},"tenor":{"name":"B♭ tenor","transpose":-14},"baritone":{"name":"E♭ baritone","transpose":-21}},"note":"Layout is written-pitch and identical for soprano/alto/tenor/baritone. Sounding pitch is a property of the horn, not the chart.","viewBox":[0,0,106,236],"defaults":{"circle":{"r":9},"oval":{"rx":6.5,"ry":3.8},"pill":{"w":8,"h":15},"spatula":{"w":15,"h":13},"teardrop":{"w":11,"h":20}},"panels":[{"id":"front"}],"guides":[{"id":"hand-divider","x1":31,"y1":125,"x2":50,"y2":125}],"clusters":[{"id":"palm","label":"Palm keys","anchor":[72,30],"rotate":0,"defaults":{"shape":"leaf","w":8.5,"h":21,"end":0.45,"bend":1}},{"id":"side","label":"Side keys","note":"Top to bottom: high E (C3), side C (Tc), side B♭ (Ta), west of the right-hand stack.","anchor":[21,108],"rotate":0,"flow":{"axis":"y","pitch":17},"defaults":{"shape":"bean","w":6.5,"h":15,"bend":0,"taper":0.85}},{"id":"lh-table","label":"LH pinky table","note":"East of the stack, straddling the LH/RH divider. One table: a short, wide G♯ on top, tall B | C♯ side by side, and a curved B♭ wrapping underneath.","anchor":[67,104],"rotate":0,"defaults":{"shape":"plate","w":20,"h":16}},{"id":"rh-table","label":"RH pinky keys","note":"Default look is the split circle: D♯ (low E♭) and low C as two domes base-to-base, at seven o'clock of the right-hand stack. The cluster defaults stay `plate` so `rh-table-stacked` keeps inheriting a plate; the dome is set per key.","anchor":[20,210],"rotate":0,"defaults":{"shape":"plate","w":7.5,"h":20,"radii":[3,3,3.5,3.5]}}],"variants":{"palm-teardrop":{"clusters":{"palm":{"anchor":[68,33],"rotate":-4,"flow":{"axis":"x","pitch":10,"stagger":-8},"defaults":{"shape":"teardrop","w":10,"h":19,"dir":"up","tipRound":2,"end":null,"bend":null}}},"keys":{"palm-f":{"dx":null,"dy":null,"rot":null},"palm-eb":{"dx":null,"dy":null,"rot":null},"palm-d":{"dx":null,"dy":null,"rot":null}}},"rh-table-stacked":{"note":"`shape`/`dir`/`default` are restated here because the base rh-table keys are now domes with the rollers off; without them this variant would silently inherit the dome look.","clusters":{"rh-table":{"anchor":[13,206],"rotate":-6}},"keys":{"rh-eb":{"shape":"plate","dx":0,"dy":-9,"w":9,"h":12,"radii":[3,3,2,2]},"rh-c":{"shape":"plate","dir":null,"dx":0,"dy":10,"w":10,"h":16,"radii":[2,2,4,4]},"rh-roller-top":{"dy":-17,"h":8,"default":"open"},"rh-roller-bottom":{"dy":-0.5,"h":9,"default":"open"}}},"lh-table-domes":{"keys":{"lh-gs":{"shape":"dome","h":7,"w":17,"dy":1.5,"radii":null},"lh-cs":{"h":10,"w":8,"dx":4.25,"dy":11,"radii":[1.5,1.5,1.5,1.5]},"lh-b":{"h":10,"w":8,"dx":-4.25,"dy":11,"radii":[1.5,1.5,1.5,1.5]},"lh-bb":{"shape":"dome","dir":"down","w":17,"h":7,"bend":null,"dy":20.5},"lh-roller-top":{"default":"na"},"lh-roller-bottom":{"default":"na"}}},"rh-table-domes":{"note":"Now a no-op: this geometry is the base rh-table. Kept so saved boards that name the variant still validate and render identically.","clusters":{"rh-table":{"anchor":[20,210],"rotate":0}},"keys":{"rh-eb":{"shape":"dome","w":17,"h":8,"dx":0,"dy":-4.8,"radii":null},"rh-c":{"shape":"dome","dir":"down","w":17,"h":8,"dx":0,"dy":4.8,"radii":null},"rh-roller-top":{"default":"na"},"rh-roller-bottom":{"default":"na"}}},"side-levers":{"clusters":{"side":{"anchor":[14,108],"defaults":{"shape":"lever","size":"lg","stemDir":"right","w":null,"h":null,"bend":null,"taper":null}}}},"side-pills":{"clusters":{"side":{"anchor":[18,113],"flow":{"axis":"y","pitch":12},"defaults":{"shape":"pill","w":15,"h":6.5,"rad":3.2,"bend":null,"taper":null}}}},"high-fs-single":{"keys":{"high-fs":{"y":180},"high-g":{"default":"na"}}},"rh-table-spatulas":{"note":"`shape`/`dir` are restated here because the base rh-table keys are now domes; without them this variant would silently inherit the dome look.","clusters":{"rh-table":{"anchor":[24,224],"rotate":9,"flow":{"axis":"x","pitch":18},"defaults":{"shape":"spatula","w":16,"h":14,"rad":5,"radii":null}}},"keys":{"rh-eb":{"shape":"spatula","dx":null,"dy":null,"w":null,"h":null},"rh-c":{"shape":"spatula","dir":null,"dx":null,"dy":null,"w":null,"h":null},"rh-roller-top":{"default":"na"},"rh-roller-bottom":{"default":"na"}}},"lh-table-spatulas":{"clusters":{"lh-table":{"anchor":[66,100],"flow":{"axis":"y","pitch":15,"drift":1},"defaults":{"shape":"spatula","w":14,"h":12,"rad":4.5}}},"keys":{"lh-gs":{"dx":null,"dy":null,"h":null,"radii":null},"lh-cs":{"dx":null,"dy":null,"w":null,"h":null,"radii":null},"lh-b":{"dx":null,"dy":null,"w":null,"h":null,"radii":null,"ddx":-1.5},"lh-bb":{"shape":"spatula","dx":null,"dy":null,"w":null,"h":null,"bend":null,"dir":null,"ddx":-3},"lh-roller-top":{"default":"na"},"lh-roller-bottom":{"default":"na"}}},"palm-bean":{"clusters":{"palm":{"flow":{"axis":"x","pitch":12,"stagger":-6},"defaults":{"shape":"bean","w":8.5,"h":18,"bend":1.3,"taper":0.72,"tipRound":null}}},"keys":{"palm-f":{"dx":null,"dy":null,"rot":-8},"palm-eb":{"dx":null,"dy":null,"rot":6},"palm-d":{"dx":null,"dy":null,"rot":20}}},"plain-circles":{"note":"Main stack and front F as plain circles instead of top-down saucers.","keys":{"lh1":{"shape":"circle","size":null},"lh2":{"shape":"circle","size":null},"lh3":{"shape":"circle","size":null},"rh1":{"shape":"circle","size":null},"rh2":{"shape":"circle","size":null},"rh3":{"shape":"circle","size":null},"front-f":{"shape":"circle","size":null,"r":5}}},"palm-taper":{"clusters":{"palm":{"anchor":[66,30],"flow":{"axis":"x","pitch":11,"stagger":-7},"defaults":{"shape":"taper","w":7.5,"h":24,"tip":0.8,"bend":1.4,"curve":1.7,"tipRound":null}}},"keys":{"palm-f":{"dx":null,"dy":null,"rot":-10},"palm-eb":{"dx":null,"dy":null,"rot":2},"palm-d":{"dx":null,"dy":null,"rot":14}}}},"keys":[{"id":"thumb-rest","label":"Left thumb rest","shape":"circle","r":6.5,"x":15,"y":33,"hand":"L","digit":"thumb","group":"octave"},{"id":"octave","label":"Octave key (thumb)","shape":"bean","w":6,"h":14,"bend":-0.6,"dir":"right","x":15,"y":20.5,"hand":"L","digit":"thumb","group":"octave"},{"id":"front-f","label":"Front F","shape":"saucer-top","size":"sm","relativeTo":"lh1","place":"above","gap":8,"hand":"L","digit":"1","group":"lh-aux"},{"id":"lh1","label":"Left 1 (B)","shape":"saucer-top","size":"md","x":41,"y":44,"hand":"L","digit":"1","group":"lh-stack"},{"id":"lh2","label":"Left 2 (A)","shape":"saucer-top","size":"md","relativeTo":"lh1","place":"below","gap":10,"hand":"L","digit":"2","group":"lh-stack"},{"id":"lh3","label":"Left 3 (G)","shape":"saucer-top","size":"md","relativeTo":"lh2","place":"below","gap":10,"hand":"L","digit":"3","group":"lh-stack"},{"id":"bis","label":"Bis B♭","shape":"oval","relativeTo":"lh1","place":"below","gap":0,"offset":[16,0],"hand":"L","digit":"1","group":"lh-aux"},{"id":"palm-d","label":"Palm D (C1)","cluster":"palm","index":2,"dx":10.5,"dy":0,"rot":12,"hand":"L","digit":"palm","group":"palm"},{"id":"palm-eb","label":"Palm E♭ (C2)","cluster":"palm","index":1,"dx":-1,"dy":-12.5,"rot":12,"hand":"L","digit":"palm","group":"palm"},{"id":"palm-f","label":"Palm F (C4)","cluster":"palm","index":0,"dx":0,"dy":13.5,"rot":12,"hand":"L","digit":"palm","group":"palm"},{"id":"side-bb","label":"Side B♭ (Ta)","cluster":"side","index":2,"hand":"R","digit":"1","group":"side"},{"id":"side-c","label":"Side C (Tc)","cluster":"side","index":1,"hand":"R","digit":"1","group":"side"},{"id":"side-e","label":"Side E (high E, C3)","cluster":"side","index":0,"hand":"R","digit":"1","group":"side"},{"id":"high-fs","label":"High F♯ (C5)","shape":"bean","w":5.5,"h":10,"bend":0,"x":22,"y":175,"hand":"R","digit":"1","group":"side"},{"id":"high-g","label":"High G (pro horns)","shape":"bean","w":5.5,"h":10,"bend":0,"x":22,"y":186.5,"hand":"R","digit":"1","group":"side"},{"id":"lh-gs","label":"G♯","cluster":"lh-table","dx":0,"dy":0,"h":9.5,"radii":[4.75,4.75,3,3],"hand":"L","digit":"4","group":"lh-table"},{"id":"lh-cs","label":"Low C♯","cluster":"lh-table","dx":5.9,"dy":12.8,"w":8.2,"h":12.6,"radii":[2,2,3.5,3.5],"hand":"L","digit":"4","group":"lh-table"},{"id":"lh-b","label":"Low B","cluster":"lh-table","dx":-5.9,"dy":12.8,"w":8.2,"h":12.6,"radii":[2,2,3.5,3.5],"hand":"L","digit":"4","group":"lh-table"},{"id":"lh-roller-top","label":"LH roller (upper, B | C♯)","cluster":"lh-table","shape":"cylinder","dx":0,"dy":7.9,"w":3.4,"h":7,"rot":90,"radii":null,"hand":"L","digit":"4","group":"rollers"},{"id":"lh-roller-bottom","label":"LH roller (lower, B | C♯)","cluster":"lh-table","shape":"cylinder","dx":0,"dy":17.7,"w":3.4,"h":7,"rot":90,"radii":null,"hand":"L","digit":"4","group":"rollers"},{"id":"lh-bb","label":"Low B♭","cluster":"lh-table","shape":"bean","dx":0,"dy":26,"w":8.5,"h":23,"bend":1.6,"dir":"right","hand":"L","digit":"4","group":"lh-table"},{"id":"rh1","label":"Right 1 (F)","shape":"saucer-top","size":"md","x":41,"y":150,"hand":"R","digit":"1","group":"rh-stack"},{"id":"rh2","label":"Right 2 (E)","shape":"saucer-top","size":"md","relativeTo":"rh1","place":"below","gap":10,"hand":"R","digit":"2","group":"rh-stack"},{"id":"rh3","label":"Right 3 (D)","shape":"saucer-top","size":"md","relativeTo":"rh2","place":"below","gap":10,"hand":"R","digit":"3","group":"rh-stack"},{"id":"alt-fs","label":"Alternate F♯","shape":"oval","x":25,"y":164,"hand":"R","digit":"3","group":"rh-aux"},{"id":"rh-eb","label":"Low E♭ (D♯)","cluster":"rh-table","shape":"dome","dx":0,"dy":-4.8,"w":17,"h":8,"radii":null,"hand":"R","digit":"4","group":"rh-table"},{"id":"rh-c","label":"Low C","cluster":"rh-table","shape":"dome","dir":"down","dx":0,"dy":4.8,"w":17,"h":8,"radii":null,"hand":"R","digit":"4","group":"rh-table"},{"id":"rh-roller-top","label":"RH roller (D♯ | C, one end)","cluster":"rh-table","shape":"cylinder","dx":0,"dy":-5.63,"w":3.91,"h":8.05,"rot":90,"radii":null,"default":"na","hand":"R","digit":"4","group":"rollers"},{"id":"rh-roller-bottom","label":"RH roller (D♯ | C, other end)","cluster":"rh-table","shape":"cylinder","dx":0,"dy":5.63,"w":3.91,"h":8.05,"rot":90,"radii":null,"default":"na","hand":"R","digit":"4","group":"rollers"}]},"instruments_flute":{"id":"flute","name":"Flute (Boehm, C foot)","family":"flute","transpose":0,"ranges":{"beginner":{"low":"C4","high":"C6"},"intermediate":{"low":"C4","high":"E6"},"pro":{"low":"C4","high":"C7"}},"registers":[{"from":"C4","name":"Low"},{"from":"C5","name":"Middle"},{"from":"C6","name":"High"},{"from":"C7","name":"Altissimo"}],"note":"Front view, head joint at the top (turn with orient: \"horizontal\" for the usual sideways chart, head joint left). Thumb keys hang left of the stack, the G♯ key stands right of LH3, trill keys sit between the RH cups, and the foot joint carries the D♯ key and the nested C♯ / C levers. Cups in group \"mech\" are moved by the mechanism, not a finger: they draw as faint tone holes (state na) unless a fingering sets them. Variants: \"body\" adds the tube and rod outline, \"mech-cups\" draws the mechanism cups as full keys.","viewBox":[0,0,62,309.92],"panels":[{"id":"front"}],"variants":{"body":{"note":"Draws the tube and key rods behind the keys.","guides":[{"id":"tube-top","x1":38.19,"y1":-21,"x2":38.19,"y2":302.08,"width":1.2},{"id":"tube-bottom","x1":23.38,"y1":-21,"x2":23.38,"y2":302.08,"width":1.2},{"id":"rod","x1":16.65,"y1":32.85,"x2":16.65,"y2":200.15,"width":1},{"id":"foot-rod","x1":29.15,"y1":208.81,"x2":29.15,"y2":280.92,"width":1}]},"mech-cups":{"note":"Mechanism cups drawn as keys (inner-ring cups, stacked G cup, foot saucers) instead of faint tone holes.","keys":{"cup-cs":{"shape":"circle","r":5.38,"inner":0.5,"default":"open","hole":false},"cup-bb":{"shape":"circle","r":7.69,"inner":0.5,"default":"open","hole":false},"cup-gs":{"shape":"circle","r":7.69,"inner":0.5,"default":"open","hole":false},"cup-g":{"shape":"stacked","r":7.69,"inner":0.5,"sdx":-2.2,"sdy":2.2,"rot":90,"default":"open","hole":false},"cup-eb":{"shape":"saucer","rx":7.69,"ry":3.65,"depth":1.6,"rot":90,"default":"open","hole":false},"cup-cs-foot":{"shape":"saucer","rx":8.08,"ry":3.65,"depth":1.6,"rot":90,"default":"open","hole":false},"cup-c-foot":{"shape":"saucer","rx":8.08,"ry":3.65,"depth":1.6,"rot":90,"default":"open","hole":false}}}},"keys":[{"id":"cup-cs","label":"C♯ key cup (mechanism)","group":"mech","x":30.12,"y":20.35,"shape":"circle","r":5.38,"hole":true,"default":"na","hideWhenNA":false,"naStyle":"dotted"},{"id":"thumb-bb","label":"Thumb B♭ lever","shape":"crook","w":28.85,"h":10,"t":2.4,"hand":"L","digit":"thumb","group":"thumb","x":6.65,"y":44.38,"rot":90},{"id":"thumb-b","label":"Thumb B♮ key","shape":"paddle","w":36.54,"h":5.77,"t":2.6,"hand":"L","digit":"thumb","group":"thumb","x":5.69,"y":59.38,"rot":90},{"id":"lh1","label":"Left 1","shape":"circle","r":6.15,"inner":0.5,"hand":"L","digit":"1","group":"lh-stack","x":30.69,"y":44.38},{"id":"cup-bb","label":"B♭ cup (mechanism)","group":"mech","x":30.69,"y":59.77,"shape":"circle","r":7.69,"hole":true,"default":"na","hideWhenNA":false,"naStyle":"dotted"},{"id":"lh2","label":"Left 2","shape":"circle","r":7.69,"inner":0.5,"hand":"L","digit":"2","group":"lh-stack","x":30.69,"y":76.12},{"id":"lh-gs","label":"G♯ key","shape":"flag","w":9.81,"h":21.64,"t":1.88,"hand":"L","digit":"4","group":"lh-lever","x":44.54,"y":98.69,"rot":90},{"id":"lh3","label":"Left 3","shape":"circle","r":8.08,"inner":0.5,"hand":"L","digit":"3","group":"lh-stack","x":34.54,"y":93.42},{"id":"cup-gs","label":"G♯ cup (mechanism)","group":"mech","x":34.92,"y":112.65,"shape":"circle","r":7.69,"hole":true,"default":"na","hideWhenNA":false,"naStyle":"dotted"},{"id":"cup-g","label":"G cup (mechanism)","group":"mech","x":30.5,"y":131.31,"shape":"circle","r":7.69,"hole":true,"default":"na","hideWhenNA":false,"naStyle":"dotted"},{"id":"rh1","label":"Right 1","shape":"circle","r":7.69,"inner":0.5,"hand":"R","digit":"1","group":"rh-stack","x":30.69,"y":152.08},{"id":"trill-d","label":"D trill","shape":"club","w":4.62,"h":13.85,"t":2.2,"hand":"R","digit":"1","group":"trill","x":23.77,"y":162.65,"rot":90},{"id":"rh2","label":"Right 2","shape":"circle","r":7.69,"inner":0.5,"hand":"R","digit":"2","group":"rh-stack","x":30.69,"y":173.23},{"id":"trill-ds","label":"D♯ trill","shape":"club","w":4.62,"h":13.85,"t":2.2,"hand":"R","digit":"1","group":"trill","x":23.77,"y":184.77,"rot":90},{"id":"rh3","label":"Right 3","shape":"circle","r":7.69,"inner":0.5,"hand":"R","digit":"3","group":"rh-stack","x":30.69,"y":196.31},{"id":"cup-eb","label":"D♯ cup (mechanism)","group":"mech","x":40.31,"y":220.35,"shape":"circle","r":7.69,"hole":true,"default":"na","hideWhenNA":false,"naStyle":"dotted"},{"id":"rh-eb","label":"D♯ (E♭) key","shape":"note","w":9.23,"h":16.92,"t":2.3,"hand":"R","digit":"4","group":"foot","x":23,"y":210.92,"rot":90},{"id":"foot-cs","label":"Foot C♯","shape":"ell","w":20.19,"h":17.31,"t":2.8,"base":5.77,"hand":"R","digit":"4","group":"foot","x":23.38,"y":225.54,"rot":90},{"id":"foot-c","label":"Foot C","shape":"ell","w":15.38,"h":10.77,"t":2.2,"base":2.2,"hand":"R","digit":"4","group":"foot","x":28,"y":223.23,"rot":90},{"id":"cup-cs-foot","label":"Foot C♯ cup (mechanism)","group":"mech","x":19.54,"y":246.31,"shape":"circle","r":8.08,"hole":true,"default":"na","hideWhenNA":false,"naStyle":"dotted"},{"id":"cup-c-foot","label":"Foot C cup (mechanism)","group":"mech","x":19.54,"y":272.27,"shape":"circle","r":8.08,"hole":true,"default":"na","hideWhenNA":false,"naStyle":"dotted"}]},"instruments_trumpet":{"id":"trumpet","name":"Trumpet (B♭)","family":"brass","transpose":-2,"ranges":{"beginner":{"low":"C4","high":"A4"},"intermediate":{"low":"F#3","high":"G5"},"pro":{"low":"F#3","high":"C6"}},"registers":[{"from":"F#3","name":"Lowest"},{"from":"C4","name":"Low"},{"from":"C5","name":"Middle"},{"from":"C6","name":"High"}],"note":"Three piston valves, valve 1 (nearest the mouthpiece) at the top; orient: \"horizontal\" lays them in a row, valve 1 on the left. Each valve is a stacked cup: the piston cap over its casing.","viewBox":[0,0,60,98],"panels":[{"id":"front"}],"keys":[{"id":"v1","label":"Valve 1","shape":"stacked","r":9,"sdx":-2.2,"sdy":2.2,"x":30,"y":22,"hand":"R","digit":"1","group":"valves"},{"id":"v2","label":"Valve 2","shape":"stacked","r":9,"sdx":-2.2,"sdy":2.2,"x":30,"y":48,"hand":"R","digit":"2","group":"valves"},{"id":"v3","label":"Valve 3","shape":"stacked","r":9,"sdx":-2.2,"sdy":2.2,"x":30,"y":74,"hand":"R","digit":"3","group":"valves"}]},"instruments_clarinet":{"id":"clarinet","name":"Clarinet (B♭ Boehm, 17-key)","family":"single-reed","transpose":-2,"ranges":{"beginner":{"low":"E3","high":"Bb4"},"intermediate":{"low":"E3","high":"C6"},"pro":{"low":"E3","high":"A6"}},"registers":[{"from":"E3","name":"Lowest"},{"from":"C4","name":"Low"},{"from":"C5","name":"Middle"},{"from":"C6","name":"High"}],"note":"Front view, facing the instrument (same as the saxophone): left-hand pinky keys on the right at the joint, right-hand pinky keys 2x2 below-right of the stack, trill keys on the left. Thumb hole and register key sit in their own column on the far left.","viewBox":[0,0,92,240],"defaults":{"circle":{"r":9},"oval":{"rx":6.5,"ry":3.8},"pill":{"w":12,"h":5.5,"rad":2.75},"plate":{"w":8,"h":9}},"panels":[{"id":"front"}],"guides":[{"id":"hand-divider","x1":34,"y1":121,"x2":54,"y2":121}],"clusters":[{"id":"trill","label":"Trill keys","note":"Four lh-hooks stacked on the left, centred between LH2 and LH3; pressed by the side of the right first finger.","anchor":[26,70.85],"defaults":{"shape":"lh-hook","w":9.45,"h":5.4,"stemW":2.03}},{"id":"lh-table","label":"LH pinky keys","note":"Right of the stack at the joint: F/C as an rh-hook (lobe right, rod left) on top, E/B and F♯/C♯ below as mirrored paddles (heads up, bellies outward), the inside one a little higher. A♭/E♭ (full Boehm only) is hidden by default.","anchor":[61,128]},{"id":"rh-table","label":"RH pinky keys","note":"Two-by-two below-right of the right-hand stack, each key a lobe with its rod on the right. A♭/E♭ and F♯/C♯ on top (rods run down past the lower keys), F/C and E/B below. Confirm positions against your instrument.","anchor":[43,212],"defaults":{"shape":"lh-hook","h":8,"stemW":3},"rotate":12}],"variants":{"throat-pills":{"keys":{"throat-a":{"shape":"pill","w":13,"h":6,"x":30,"y":20,"rot":-6},"throat-gs":{"shape":"pill","w":13,"h":6,"x":31,"y":32,"rot":-6}}},"ring-keys":{"keys":{"thumb-hole":{"ringed":true},"lh1":{"ringed":true},"lh2":{"ringed":true},"lh3":{"ringed":true},"rh1":{"ringed":true},"rh2":{"ringed":true},"rh3":{"ringed":true}}},"pins":{"note":"Register key, throat A and throat G♯ as pin keys hung from pivot knobs; G♯ on an arm that crosses from a knob beside throat A.","keys":{"register":{"shape":"pin","w":7,"h":14,"x":17,"y":33,"knob":2.6,"armLen":4},"throat-a":{"shape":"pin","w":7,"h":13,"x":44,"y":24,"knob":2.6,"armLen":4},"throat-gs":{"shape":"pin","w":5.5,"h":20,"x":57,"y":46,"knob":2.6,"kdx":-19,"armLen":15}}}},"keys":[{"id":"register","label":"Register key (thumb)","shape":"taper","w":8.62,"h":22.08,"x":17,"y":28.96,"hand":"L","digit":"thumb","group":"rear","bend":0,"tip":1.03,"curve":1.5},{"id":"thumb-hole","label":"Thumb hole","shape":"circle","r":5.6,"x":17,"y":52,"hand":"L","digit":"thumb","group":"rear","hole":true,"ringed":true,"ringGap":1.92},{"id":"throat-a","label":"Throat A","shape":"teardrop","w":8,"h":17,"x":44,"y":22,"hand":"L","digit":"1","group":"throat"},{"id":"throat-gs","label":"Throat G♯","shape":"leaf","w":7,"h":18,"x":58,"y":46,"hand":"L","digit":"1","group":"throat","end":0.45,"bend":0.8},{"id":"lh1","label":"Left 1","shape":"circle","x":44,"y":44,"hand":"L","digit":"1","group":"lh-stack","hole":true,"ringed":true,"r":7.2,"ringGap":1.92},{"id":"lh2","label":"Left 2","shape":"circle","x":44,"y":70,"hand":"L","digit":"2","group":"lh-stack","hole":true,"ringed":true,"r":7.2,"ringGap":1.92},{"id":"lh3","label":"Left 3","shape":"circle","x":44,"y":96,"hand":"L","digit":"3","group":"lh-stack","hole":true,"ringed":true,"r":7.2,"ringGap":1.92},{"id":"lh1-eb","label":"Chromatic D♯/A♯ (side E♭/B♭)","shape":"pill","w":11.7,"h":3.6,"x":49,"y":83,"hand":"L","digit":"1","group":"lh-aux","rad":1.8},{"id":"lh-cs-gs","label":"C♯/G♯ key","shape":"pin","w":7.8,"h":16.8,"x":61.28,"y":112,"hand":"L","digit":"3","group":"lh-aux","dir":"left","knob":2.88,"armLen":6},{"id":"trill-1","label":"Trill 1 (A/B♭)","cluster":"trill","hand":"R","digit":"1","group":"trill","dx":0,"dy":0,"stem":25.65},{"id":"trill-2","label":"Trill 2","cluster":"trill","hand":"R","digit":"1","group":"trill","dx":0,"dy":8.1,"stem":17.55},{"id":"trill-3","label":"Trill 3","cluster":"trill","hand":"R","digit":"1","group":"trill","dx":0,"dy":16.2,"stem":9.45},{"id":"trill-4","label":"Trill 4","cluster":"trill","hand":"R","digit":"1","group":"trill","dx":0,"dy":24.3,"stem":1.35},{"id":"lh-f-c","label":"LH F/C","cluster":"lh-table","shape":"rh-hook","dx":13.64,"dy":0,"hand":"L","digit":"4","group":"lh-table","w":15.4,"h":7.7,"stem":28.6,"stemW":3.08},{"id":"lh-e-b","label":"LH E/B","cluster":"lh-table","shape":"paddle","dx":3.7,"dy":21,"hand":"L","digit":"4","group":"lh-table","w":30,"h":9,"t":3.6,"rot":90},{"id":"lh-fs-cs","label":"LH F♯/C♯","cluster":"lh-table","shape":"paddle","dx":13.7,"dy":24.5,"hand":"L","digit":"4","group":"lh-table","w":30,"h":9,"t":3.6,"rot":90,"flip":true},{"id":"lh-ab-eb","label":"LH A♭/E♭ (full Boehm)","cluster":"lh-table","shape":"plate","w":5.5,"h":11,"radii":[2.5,2.5,1,1],"dx":11,"dy":15.4,"default":"na","hand":"L","digit":"4","group":"lh-table"},{"id":"rh1","label":"Right 1","shape":"circle","x":44,"y":141,"hand":"R","digit":"1","group":"rh-stack","hole":true,"ringed":true,"r":7.2,"ringGap":1.92},{"id":"rh2","label":"Right 2","shape":"circle","x":44,"y":167,"hand":"R","digit":"2","group":"rh-stack","hole":true,"ringed":true,"r":7.2,"ringGap":1.92},{"id":"rh3","label":"Right 3","shape":"circle","x":44,"y":193,"hand":"R","digit":"3","group":"rh-stack","hole":true,"ringed":true,"r":7.2,"ringGap":1.92},{"id":"rh-side-eb","label":"Side E♭/B♭ (sliver key)","shape":"pill","w":11.7,"h":3.6,"rad":1.8,"x":39,"y":180,"hand":"R","digit":"1","group":"rh-aux"},{"id":"rh-ab-eb","label":"RH A♭/E♭","cluster":"rh-table","dx":-6.7,"dy":0,"hand":"R","digit":"4","group":"rh-table","w":15.4,"stem":12.5},{"id":"rh-f-c","label":"RH F/C","cluster":"rh-table","dx":-6.7,"dy":11,"hand":"R","digit":"4","group":"rh-table","w":15.4,"stem":1.5},{"id":"rh-fs-cs","label":"RH F♯/C♯","cluster":"rh-table","dx":6.7,"dy":0,"hand":"R","digit":"4","group":"rh-table","w":15.4,"stem":12.5},{"id":"rh-e-b","label":"RH E/B","cluster":"rh-table","dx":6.7,"dy":11,"hand":"R","digit":"4","group":"rh-table","w":15.4,"stem":1.5}]}};
const {renderFingering}=renderer;


const $=id=>document.getElementById(id);
const letters={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
const pitch=f=>12*(Number(f.octave)+1)+letters[f.note[0]]+(f.note.includes('#')?1:f.note.includes('b')?-1:0);
const names=['Do','Do♯','Re','Mi♭','Mi','Fa','Fa♯','Sol','La♭','La','Si♭','Si'];
const label=n=>n.writtenLabel||names[n.midi%12];
const windMap={'alto-sax':'saxophone','tenor-sax':'saxophone',flute:'flute',clarinet:'clarinet',recorder:'recorder',trumpet:'trumpet',trombone:'trombone',oboe:'oboe',ocarina:'ocarina','french-horn':'french-horn',tuba:'tuba'};
const key=(id,x,y,hand,txt=id)=>({id,label:txt,x,y,hand,shape:'circle',r:6});
const oboeKeys=[...['lh1','lh2','lh3','rh1','rh2','rh3'].map((id,i)=>key(id,35,32+i*21,i<3?'L':'R',id.slice(2))),key('oct1',10,16,'L','Oct 1'),key('oct2',59,16,'L','Oct 2'),...['lh-bb','lh-b','lh-eb','lh-f','lh-gs'].map((id,i)=>key(id,12,56+i*21,'L',id.slice(3))),...['rh-c','rh-cs','rh-eb','rh-f'].map((id,i)=>key(id,59,94+i*21,'R',id.slice(3)))];
const oboeLayout={id:'oboe',name:'Oboe',viewBox:[0,0,72,178],panels:[{id:'front'}],keys:oboeKeys};
const all='lh1 lh2 lh3 rh1 rh2 rh3',left='lh1 lh2 lh3';
const oboeNotes=['Bb3:'+all+' lh-bb rh-c','B3:'+all+' lh-b rh-c','C4:'+all+' rh-c','C#4:'+all+' rh-cs','D4:'+all,'Eb4:'+all+' rh-eb','E4:'+left+' rh1 rh2','F4:'+left+' rh1 rh2 rh-f','F#4:'+left+' rh1','G4:'+left,'G#4:'+left+' lh-gs','A4:lh1 lh2','Bb4:lh1 lh2 rh1','B4:lh1','C5:lh1 rh1','C#5:lh2 lh3 rh1 rh2 rh3 rh-cs|lh1','D5:lh2 lh3 rh1 rh2 rh3|lh1','Eb5:lh2 lh3 rh1 rh2 rh3 rh-eb|lh1','E5:'+left+' rh1 rh2 oct1','F5:'+left+' rh1 rh2 rh-f oct1','F#5:'+left+' rh1 oct1','G5:'+left+' oct1','G#5:'+left+' lh-gs oct1','A5:lh1 lh2 oct2','Bb5:lh1 lh2 rh1 oct2','B5:lh1 oct2','C6:lh1 rh1 oct2','C#6:lh2 lh3 rh1 rh-c','D6:lh2 lh3 rh-c|lh1','Eb6:lh2 lh3 lh-b rh2 rh3|lh1','E6:oct1 lh2 lh3 lh-gs lh-eb rh2 rh3|lh1','F6:oct1 lh2 lh-gs lh-eb rh2 rh3|lh1'].map(s=>{const [n,body]=s.split(':'),[down,half]=body.split('|');return {note:n.slice(0,-1),octave:Number(n.slice(-1)),down:down.split(' '),half:half?[half]:[]}});
// Ocarina alto en Do de 12 agujeros (también llamada tenor por STL).
// Digitaciones verificadas individualmente con la tabla oficial de STL:
// https://cdn.shopify.com/s/files/1/0103/7756/0119/files/12tenorC.pdf?6821=
// Gráfico propio en vista del intérprete; alturas escritas una octava por debajo.
const ocKey=(id,x,y,hand,label,panel='front',r=6.7)=>({id,x,y,hand,label,panel,r,shape:'circle',hole:true});
const ocarinaLayout={id:'ocarina',name:'Ocarina alto en Do (12 agujeros)',family:'flute',transpose:12,viewBox:[0,0,126,109],
 panels:[{id:'front'},{id:'rear',label:'Pulgares',box:[19,76,88,31]}],
 keys:[ocKey('l4',12,53,'L','Izquierda · meñique'),ocKey('l3',28,48,'L','Izquierda · anular'),ocKey('l2',38,35,'L','Izquierda · medio'),ocKey('l1',47,20,'L','Izquierda · índice'),
 ocKey('ls',43,62,'L','Izquierda · orificio auxiliar','front',4.6),
 ocKey('r1',78,50,'R','Derecha · índice'),ocKey('r2',89,35,'R','Derecha · medio'),ocKey('r3',101,23,'R','Derecha · anular'),ocKey('r4',114,12,'R','Derecha · meñique'),
 ocKey('rs',75,18,'R','Derecha · orificio auxiliar','front',4.6),ocKey('lt',41,92,'L','Pulgar izquierdo','rear'),ocKey('rt',85,92,'R','Pulgar derecho','rear')]};
const ocLeft='l1 l2 l3 l4',ocRight='r1 r2 r3 r4',ocThumbs='lt rt';
const ocMain=ocLeft+' '+ocRight+' '+ocThumbs;
const ocarinaNotes=[
 ['A3',ocMain+' ls rs'],
 ['Bb3',ocMain+' ls'],
 ['B3',ocMain+' rs'],
 ['C4',ocMain],
 ['C#4',ocLeft+' r1 r2 r3 rs '+ocThumbs],
 ['D4',ocLeft+' r1 r2 r3 '+ocThumbs],
 ['Eb4',ocLeft+' r1 r2 rs '+ocThumbs],
 ['E4',ocLeft+' r1 r2 '+ocThumbs],
 ['F4',ocLeft+' r1 '+ocThumbs],
 ['F#4',ocLeft+' r3 '+ocThumbs],
 ['G4',ocLeft+' '+ocThumbs],
 ['Ab4','l1 l3 l4 r3 '+ocThumbs],
 ['A4','l1 l3 l4 '+ocThumbs],
 ['Bb4','l1 l4 r3 '+ocThumbs],
 ['B4','l1 l4 '+ocThumbs],
 ['C5','l1 '+ocThumbs],
 ['C#5','l1 r3 rt'],
 ['D5','l1 rt'],
 ['Eb5','l1 r3'],
 ['E5','l1'],
 ['F5','']
].map(([n,holes])=>({note:n.slice(0,-1),octave:Number(n.slice(-1)),down:holes?holes.split(' '):[]}));

// Original valve diagrams; data transcribed from Yamaha's official charts.
// Horn: three-valve F single, written pitch. Tuba: four-valve BBb (non-compensating), concert bass clef.
const brassLayout=(id,name,count,hand)=>({id,name,viewBox:[0,0,count*26+16,50],panels:[{id:'front'}],
 keys:Array.from({length:count},(_,i)=>({...key('v'+(i+1),21+i*26,25,hand,'Válvula '+(i+1)),r:10,tag:String(i+1),tagAt:[0,17],tagSize:8}))});
const hornLayout=brassLayout('french-horn','Trompa simple en Fa · 3 cilindros',3,'L');
const tubaLayout=brassLayout('tuba','Tuba en Si♭ · 4 válvulas · no compensada',4,'R');
const valveNotes=(start,rows)=>rows.map((entry,i)=>{if(entry==null)return null;const m=start+i,n=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'][m%12],alts=entry.split('/'),down=x=>[...x].filter(c=>c!=='0').map(c=>'v'+c);return {note:n,octave:Math.floor(m/12)-1,down:down(alts[0]),alternates:alts.slice(1).map(a=>({down:down(a)}))}}).filter(Boolean);
const hornNotes=valveNotes(36,[
 // C2–G2: Yamaha leaves C♯2–F2 without standard F-single fingerings.
 '0',null,null,null,null,null,'123','13',
 // A♭2–E♭3
 '23','12/3','1','2','0','123','13','23',
 // E3–B3
 '12/3','1','2','0','23','12/3','1','2',
 // C4–F♯4
 '0','12','1','2','0','1','2',
 // G4–D5
 '0','23','12/3','1','2','0','2/12','0/1',
 // E♭5–B♭5 then B5–C6
 '2','0/12','1','2','0','23/1','12/2','1/0','2','0'
]);
const tubaNotes=valveNotes(22,[
 // B♭0–A1: Yamaha notes variation in this low register; first two sections use 8vb.
 '0','1234','1234','134','234','14/124','24','4','23','12/3','1','2',
 // B♭1–A2
 '0','24/123','4/13','23','12/3','1','2','0','23','12/3','1','2',
 // B♭2–B♭3
 '0','12/3','1','2/23','0/12/3','1','2','0','23','12/3','1','2','0'
]);
const canonicalWindPitch=(inst,midi,transpose)=>inst==='ocarina'?midi+(Number.isInteger(transpose)?transpose:12)-12:inst==='french-horn'?midi+(Number.isInteger(transpose)?transpose:-7)+7:inst==='tuba'?midi+(Number.isInteger(transpose)?transpose:0):midi;
function windPosition(inst,midi,transpose){
 const id=windMap[inst];if(!id)return null;
 const layout=id==='oboe'?oboeLayout:id==='ocarina'?ocarinaLayout:id==='french-horn'?hornLayout:id==='tuba'?tubaLayout:data['instruments_'+id],chart=id==='oboe'?oboeNotes:id==='ocarina'?ocarinaNotes:id==='french-horn'?hornNotes:id==='tuba'?tubaNotes:data['fingerings_'+id].fingerings;
 const f=chart.find(f=>pitch(f)===canonicalWindPitch(inst,midi,transpose));
 return {layout,f,alternates:f?[f,...(f.alternates||[]).map(a=>({...f,...a,alternates:undefined}))]:[]};
}
const strings={guitar:[64,59,55,50,45,40],violin:[76,69,62,55],cello:[57,50,43,36]};
function stringPositions(inst,midi,transpose=0,n={}){
 const tuning=strings[inst];if(!tuning)return [];
 const sounding=midi+transpose;
 let out=tuning.map((p,i)=>({string:i+1,fret:sounding-p})).filter(x=>x.fret>=0&&x.fret<=(inst==='guitar'?19:inst==='violin'?7:5));
 if(inst==='cello')out=out.filter(x=>[0,2,3,4,5].includes(x.fret));
 out.sort((a,b)=>a.fret-b.fret||a.string-b.string);
 if(Number.isInteger(n.string)&&Number.isInteger(n.fret)&&n.string>=1&&n.string<=tuning.length&&n.fret>=0&&n.fret<=24&&tuning[n.string-1]+n.fret===sounding){out=[{string:n.string,fret:n.fret},...out.filter(x=>x.string!==n.string||x.fret!==n.fret)]}
 return out;
}
const finger=(inst,f)=>inst==='guitar'?f:inst==='cello'?({0:0,2:1,3:2,4:3,5:4})[f]:f===0?0:Math.min(4,Math.ceil(f/2));
function stringsSvg(inst,pos){
 const count=strings[inst].length, w=160,h=126, fret=pos.fret, start=inst==='guitar'?Math.max(0,fret-3):0, num=inst==='guitar'?5:8;
 let inner='<rect x="17" y="12" width="126" height="102" rx="8" fill="#e9e3da"/>';
 for(let i=0;i<=num;i++){const y=12+i*102/num;inner+='<path d="M17 '+y+'H143" stroke="#998d7c" stroke-width="'+(i===0?2:1)+'"/>'}
 for(let i=0;i<count;i++){const x=23+i*114/(count-1);inner+='<path d="M'+x+' 12V114" stroke="#596578" stroke-width="'+(1+i*.25)+'"/>'}
 const x=23+(pos.string-1)*114/(count-1),y=fret===0?9:12+(fret-start-.5)*102/num;
 inner+='<circle cx="'+x+'" cy="'+y+'" r="7" fill="#286ab0" stroke="white" stroke-width="1.5"/><text x="'+x+'" y="'+(y+3)+'" font-size="8" text-anchor="middle" fill="white">'+(finger(inst,fret)??'')+'</text>';
 return '<svg viewBox="0 0 '+w+' '+h+'" xmlns="http://www.w3.org/2000/svg">'+inner+'</svg>';
}
function malletSvg(midi){
 const base=Math.floor(midi/12)*12,white=[0,2,4,5,7,9,11,12],black=[1,3,6,8,10];
 return '<svg viewBox="0 0 168 80">'+white.map((p,i)=>'<rect x="'+(i*21+1)+'" y="31" width="19" height="47" rx="3" fill="'+(base+p===midi?'#24875c':'#d9b887')+'" stroke="#8c7049"/>').join('')+black.map((p,i)=>'<rect x="'+([0,1,3,4,5][i]*21+13)+'" y="2" width="16" height="39" rx="3" fill="'+(base+p===midi?'#24875c':'#91765b')+'" stroke="#66513d"/>').join('')+'</svg>';
}
const storageKey=s=>'practica.positions.v1:'+encodeURIComponent(s.profileId||'local')+':'+s.instrument;
function read(s){try{const v=JSON.parse(localStorage.getItem(storageKey(s))||'{}');return v&&typeof v==='object'&&!Array.isArray(v)?v:{}}catch{return {}}}
function write(s,obj){try{localStorage.setItem(storageKey(s),JSON.stringify(obj));return true}catch{return false}}
const noteKey=(s,n)=>[s.pieceId,s.part,Math.round((n.beat+s.offset)*10000),n.midi].join(':');
const supportsDefaults=inst=>Object.hasOwn(windMap,inst)||Object.hasOwn(strings,inst);
const windStates=new Set(['open','closed','half','quarter','three-q','ring','optional','alt','trill','na','highlight']);
function generalRead(s){try{return window.PracticaFingeringBridge?.readGeneral?.(s.instrument,s.profileId)||{}}catch{return {}}}
function generalWrite(s,value){try{return window.PracticaFingeringBridge?.writeGeneral?.(s.instrument,s.profileId,value)===true}catch{return false}}
function generalNotes(s){
 return Array.from({length:128},(_,midi)=>({midi,beat:0})).filter(n=>windPosition(s.instrument,n.midi,s.transpose)?.f||stringPositions(s.instrument,n.midi,s.transpose||0).length);
}
function editGeneralPosition(saved,n,value,reset=false){const next={...saved};if(reset)delete next[n.midi];else next[n.midi]=value;return next}
function cleanWindPosition(layout,value){
 if(!Array.isArray(value?.down))return null;
 const keys=new Set(layout.keys.map(k=>k.id)),copy={};
 for(const field of stateFields){if(value[field]==null)continue;if(!Array.isArray(value[field])||!value[field].every(id=>keys.has(id)))return null;copy[field]=[...new Set(value[field])];}
 copy.down??=[];copy.states={};
 if(value.states!=null){if(typeof value.states!=='object'||Array.isArray(value.states))return null;for(const [id,state] of Object.entries(value.states)){if(!keys.has(id)||!windStates.has(state))return null;copy.states[id]=state;}}
 return copy;
}
function position(s,n,stored,general=generalRead(s)){
 const w=windPosition(s.instrument,n.midi,s.transpose),local=s.general?null:stored[noteKey(s,n)],habitual=general[canonicalWindPitch(s.instrument,n.midi,s.transpose)];
 if(w){
  const custom=cleanWindPosition(w.layout,local);if(custom)return {kind:'wind',...w,f:custom,custom:true,source:'piece'};
  const pref=cleanWindPosition(w.layout,habitual);if(pref)return {kind:'wind',...w,f:pref,custom:true,source:'general'};
  return {kind:'wind',...w,source:'standard'};
 }
 const a=stringPositions(s.instrument,n.midi,s.transpose,n),from=value=>a.find(x=>x.string===value?.string&&x.fret===value?.fret);
 if(strings[s.instrument]){
  const own=from(local),written=from(n),pref=from(habitual),p=own||written||pref||a[0];
  return {kind:'strings',a,p,source:own||written?'piece':pref?'general':'standard'};
 }
 return {kind:'mallet'};
}
let current=null,last='',visible=false;
function refresh(s){
 if(!s)return;current=s;
 const active=s.page==='practice'&&s.instrument!=='piano'&&s.view==='staff';
 const saved=read(s);visible=!!saved.visible&&active;
 $('instrumentPositionsToggle').hidden=!active;$('instrumentPositionsToggle').setAttribute('aria-pressed',String(visible));
 $('instrumentGuide').hidden=!visible;
 document.body.classList.toggle('instrument-guide-visible',visible);
 document.body.classList.toggle('instrument-guide-editable',visible&&!s.editingLocked&&!['xylophone','marimba','piano'].includes(s.instrument));
 const stamp=[visible,s.editingLocked,s.instrument,s.profileId,s.pieceId,s.part,s.offset,s.notes.map(n=>n.beat+':'+n.midi).join(','),s.transpose].join('|');
 if(stamp===last)return;last=stamp;
 if(!visible)return;
 const target=s.notes[0];$('guideEdit').disabled=!(s.allNotes||[]).length||s.editingLocked||['xylophone','marimba'].includes(s.instrument);
 $('guidePitch').textContent=target?label(target)+' '+(globalThis.PracticaPitchLabels?.octave(target.midi)??Math.floor(target.midi/12)-2):'Silencio';
 const diagram=$('guideDiagram');diagram.replaceChildren();$('guideHint').textContent='';
 if(!target)return;
 try{
 const p=position(s,target,saved);
 if(p.kind==='wind'){
  if(!p.f){$('guideHint').textContent='Sin posición confirmada para esta nota.';return}
  diagram.innerHTML=renderFingering(p.layout,p.f,{title:false,twoTone:'hand',hints:true});
  $('guideHint').textContent=p.source==='general'?'Digitación habitual':p.custom?'Posición de esta partitura':s.instrument==='recorder'?'Flauta dulce soprano · barroca':s.instrument==='oboe'?'Oboe · sistema conservatorio':s.instrument==='ocarina'?'Ocarina alto Do · 12 agujeros · referencia STL':s.instrument==='french-horn'?'Trompa simple en Fa · Yamaha':s.instrument==='tuba'?'Tuba Si♭ · cuatro válvulas no compensada · Yamaha':'Digitación de referencia';
 }else if(p.kind==='strings'){
  if(!p.p){$('guideHint').textContent='Fuera de las posiciones básicas.';return}
  diagram.innerHTML=stringsSvg(s.instrument,p.p);
  $('guideHint').textContent='Cuerda '+p.p.string+' · '+(s.instrument==='guitar'?'traste '+p.p.fret:'dedo '+finger(s.instrument,p.p.fret))+(p.source==='general'?' · Habitual':'');
 }else{diagram.innerHTML=malletSvg(target.midi);$('guideHint').textContent='Lámina de referencia'}
 }catch(e){$('guideHint').textContent='Posición no disponible';console.warn(e)}
}
// Work with the written notes of the selected part (including notes outside
// a practice segment). Keep the established storage keys so earlier edits
// remain available and no score bytes or assessment data are changed.
function editorNotes(s){
 const notes=typeof s.editorNotes==='function'?s.editorNotes():s.editorNotes||s.allNotes||[],seen=new Set();
 return notes.filter(n=>Number.isFinite(n.beat)&&Number.isInteger(n.midi)&&n.midi>=0&&n.midi<128)
  .sort((a,b)=>a.beat-b.beat||a.midi-b.midi).filter(n=>{const k=noteKey(s,n);if(seen.has(k))return false;seen.add(k);return true});
}
function scopedPositions(s,n,saved,value,all=false,reset=false){
 const next={...saved};
 for(const note of all?editorNotes(s).filter(q=>q.midi===n.midi):[n]){
  const k=noteKey(s,note);if(reset)delete next[k];else next[k]=value;
 }
 return next;
}
const stateFields=['down','half','quarter','threeQuarter','ring','optional','trill','absent','highlight'];
function copyFingering(f){
 const copy={...(f||{})};for(const field of stateFields)copy[field]=Array.isArray(f?.[field])?[...f[field]]:[];
 copy.states=f?.states&&typeof f.states==='object'?{...f.states}:{};delete copy.alternates;return copy;
}
function toggleWindKey(layout,f,id,{slide=false}={}){
 const key=layout.keys.find(k=>k.id===id);if(!key||key.hint||key.group==='body'||key.group==='mech')return copyFingering(f);
 const next=copyFingering(f);
 const ids=slide?layout.keys.filter(k=>/^pos\d+$/.test(k.id)).map(k=>k.id):[id];
 const old=next.states[id]||([...stateFields].reverse().find(field=>next[field].includes(id))==='down'?'closed':'open');
 for(const k of ids){for(const field of stateFields)next[field]=next[field].filter(x=>x!==k);delete next.states[k]}
 if(slide||old!=='closed'){next.down.push(id);next.states[id]='closed'}
 else next.states[id]='open';
 return next;
}
function control(tag,text,cls=''){
 const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;
 if(tag==='button')e.type='button';return e;
}
const keyLabel=k=>(k.label||k.id).replace(/Register key/g,'Llave de registro').replace(/Thumb hole/g,'Orificio del pulgar').replace(/thumb/g,'pulgar').replace(/Left/g,'Izquierda').replace(/Right/g,'Derecha').replace(/LH/g,'MI').replace(/RH/g,'MD').replace(/Trill/g,'Trino').replace(/Valve/g,'Pistón').replace(/key/g,'llave').replace(/Slide position/g,'Posición de vara');
let editSession=null;
function initialGuideZoom(instrument){
 // Preserve a whole-diagram view on tablets and for string instruments.
 // In the short phone layout the drawing starts larger, with separate pan.
 if(!windMap[instrument]||instrument==='trombone')return 100;
 return matchMedia('(orientation:landscape) and (max-height:540px)').matches?150:100;
}
function centerGuideZoom(diagram){
 // Positive overflow is scrollable on both sides of the initial centre.
 // When one axis fits, auto margins in CSS keep that axis centered.
 diagram.scrollLeft=Math.max(0,(diagram.scrollWidth-diagram.clientWidth)/2);
 diagram.scrollTop=Math.max(0,(diagram.scrollHeight-diagram.clientHeight)/2);
}
function guideZoomControls(diagram){
 const row=control('div','','guide-editor-zoom'), caption=control('span','Zoom'),minus=control('button','−','button plain'),plus=control('button','+','button plain'),slider=control('input'),fit=control('button','Ajustar','button plain'),out=control('output');
 minus.setAttribute('aria-label','Reducir diagrama');plus.setAttribute('aria-label','Ampliar diagrama');fit.setAttribute('aria-label','Restablecer zoom del diagrama');slider.type='range';slider.min='100';slider.max='300';slider.step='10';slider.setAttribute('aria-label','Zoom del diagrama');
 function set(value){const v=Math.round(Math.max(100,Math.min(300,Number(value)||100))/10)*10;editSession.zoom=v;slider.value=String(v);out.textContent=v+'%';diagram.style.setProperty('--guide-zoom',v+'%');diagram.classList.toggle('guide-zoomed',v>100);minus.disabled=v===100;plus.disabled=v===300;centerGuideZoom(diagram);if(!diagram.isConnected||!diagram.querySelector('svg'))requestAnimationFrame(()=>{if(diagram.isConnected)centerGuideZoom(diagram)});}
 row.append(caption,minus,slider,plus,out,fit);minus.onclick=()=>set(editSession.zoom-20);plus.onclick=()=>set(editSession.zoom+20);slider.oninput=()=>set(slider.value);fit.onclick=()=>set(100);set(editSession.zoom||100);
 let pinch=null;const distance=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
 diagram.addEventListener('touchstart',e=>{if(e.touches.length!==2)return;pinch={d:distance(e.touches),zoom:editSession.zoom};if(e.cancelable)e.preventDefault()},{passive:false});
 diagram.addEventListener('touchmove',e=>{if(!pinch||e.touches.length!==2)return;if(e.cancelable)e.preventDefault();set(pinch.zoom*distance(e.touches)/Math.max(1,pinch.d));},{passive:false});
 for(const type of ['touchend','touchcancel'])diagram.addEventListener(type,()=>{pinch=null});
 return row;
}
function noteDescription(s,n){
 const abs=n.beat+s.offset,starts=s.measureStarts||[];
 let measure=null;for(let i=0;i<starts.length;i++){if(starts[i]<=abs+1e-5)measure=i+1;else break}
 if(measure===null&&s.measureLength>0)measure=Math.floor(Math.max(0,abs)/s.measureLength)+1;
 const pitch=label(n)+' '+(globalThis.PracticaPitchLabels?.octave(n.midi)??Math.floor(n.midi/12)-2);
 return {pitch,measure,text:measure?pitch+' · Compás '+measure:pitch+' · Pulso '+(abs+1).toFixed(2)};
}
function isolatedNoteSvg(instrument,midi){
 // Represent an isolated written pitch, not a composed musical example.
 const pc=midi%12,steps=[0,0,1,2,2,3,3,4,5,5,6,6],octave=Math.floor(midi/12)-1,step=octave*7+steps[pc],bass=['cello','trombone','tuba'].includes(instrument),bottom=bass?2*7+4:4*7+2;
 const delta=step-bottom,space=7,top=40,bottomY=top+4*space*2,y=bottomY-delta*space,lo=Math.min(0,y-18),hi=Math.max(120,y+18),accidental=[1,6].includes(pc)?'♯':[3,8,10].includes(pc)?'♭':'';
 let inner='';for(let i=0;i<5;i++){const sy=top+i*space*2;inner+='<path d="M16 '+sy+'H164" stroke="#344357" stroke-width="1"/>'}
 for(let led=delta<0?-2:10;delta<0?led>=delta:led<=delta;led+=delta<0?-2:2){const ly=bottomY-led*space;inner+='<path d="M99 '+ly+'H127" stroke="#344357" stroke-width="1.3"/>'}
 inner+='<text x="24" y="'+(bass?top+33:bottomY-5)+'" font-family="Noto Music,Apple Symbols,serif" font-size="42" fill="#344357">'+(bass?'𝄢':'𝄞')+'</text>'+(accidental?'<text x="87" y="'+(y+6)+'" font-size="20" fill="#344357">'+accidental+'</text>':'')+'<ellipse cx="113" cy="'+y+'" rx="8" ry="5" transform="rotate(-20 113 '+y+')" fill="#286ab0"/>';
 const stemUp=delta<4;inner+='<path d="M'+(stemUp?120:106)+' '+y+'V'+(y+(stemUp?-25:25))+'" stroke="#286ab0" stroke-width="1.5"/>';
 return '<svg viewBox="0 '+lo+' 180 '+(hi-lo)+'" role="img" aria-label="'+label({midi})+' '+(globalThis.PracticaPitchLabels?.written(octave)??octave-1)+', '+(bass?'clave de fa':'clave de sol')+'">'+inner+'</svg>';
}
function editPreview(){
 if(!editSession)return;
 const {s,notes,index}=editSession,n=notes[index],host=$('guideEditScore'),info=noteDescription(s,n);
 host.replaceChildren();
 if(s.general){host.innerHTML=isolatedNoteSvg(s.instrument,n.midi);$('guideEditNoteInfo').textContent=info.pitch+' · '+(Object.hasOwn(editSession.general,n.midi)?'Habitual personalizada':'Referencia');return}
 const result=window.PracticaFingeringBridge?.fragment?.(host,n.beat+s.offset,n.midi,notes.map((q,i)=>({beat:q.beat+s.offset,midi:q.midi,index:i})),i=>selectEditorNote(i));
 $('guideEditNoteInfo').textContent=info.pitch+' · '+(result?.measure?'Compás '+result.measure:info.measure?'Compás '+info.measure:'Pulso '+(n.beat+s.offset+1).toFixed(2));
 if(!result?.rendered)host.textContent='Vista de partitura no disponible para esta nota. Usa las flechas o el selector.';
}
function selectEditorNote(index){
 if(!editSession||!Number.isInteger(index)||index<0||index>=editSession.notes.length)return;
 if(editSession.dirty&&index!==editSession.index){$('guideEditMessage').textContent='Guarda o descarta los cambios antes de seleccionar otra nota.';return}
 editSession.index=index;editSession.saved=read(editSession.s);editSession.general=generalRead(editSession.s);editSession.draft=null;editSession.dirty=false;renderEditor();
}
function renderEditor(){
 const {s,notes,index,saved,general}=editSession,n=notes[index],p=position(s,n,saved,general),field=$('guideEditFields');field.replaceChildren();
 const dialog=$('guideEditDialog');dialog.classList.toggle('guide-default-editor',!!s.general);
 $('guideEditTitle').textContent=s.general?'Digitaciones del instrumento':'Editar digitación';
 $('guideEditOverline').textContent=s.general?(s.instrumentName||'INSTRUMENTO')+' · POSICIÓN HABITUAL':'POSICIONES · PARTITURA';
 $('guideEditScope').hidden=!!s.general;$('guideEditNote').textContent=s.general?'Esta posición se usa en todas las partituras de tu instrumento. Las excepciones de cada partitura conservan prioridad.':'Afecta únicamente a las posiciones de esta partitura, sin cambiar sus notas ni el archivo original.';
 $('guideEditReset').textContent=s.general?'Restaurar posición estándar':Object.hasOwn(general,canonicalWindPitch(s.instrument,n.midi,s.transpose))?'Usar posición habitual':'Restablecer referencia';
 $('guideEditSave').textContent=s.general?'Guardar posición habitual':'Guardar digitación';
 $('guideEditMessage').textContent='';
 $('guideEditPrev').disabled=index===0;$('guideEditNext').disabled=index===notes.length-1;
 const occurrence=$('guideEditOccurrence');occurrence.replaceChildren();
 occurrence.setAttribute('aria-label',s.general?'Nota del instrumento':'Nota de la partitura');
 notes.forEach((v,i)=>occurrence.add(new Option(s.general?noteDescription(s,v).pitch+(Object.hasOwn(general,v.midi)?' · Personalizada':''):(i+1)+' · '+noteDescription(s,v).text,String(i),false,i===index)));
 occurrence.onchange=()=>{const wanted=Number(occurrence.value);selectEditorNote(wanted);occurrence.value=String(editSession.index)};
 $('guideEditPrev').onclick=()=>selectEditorNote(index-1);$('guideEditNext').onclick=()=>selectEditorNote(index+1);
 $('guideEditCount').textContent=(index+1)+' de '+notes.length;
 const same=notes.filter(v=>v.midi===n.midi).length;
 $('guideEditAllLabel').textContent='Todas las notas iguales de esta partitura ('+same+')';
 $('guideEditAll').disabled=same===1;if(same===1)$('guideEditOne').checked=true;
 $('guideEditReset').disabled=!!s.general&&!Object.hasOwn(general,canonicalWindPitch(s.instrument,n.midi,s.transpose))&&!editSession.dirty;
 editPreview();
 const diagram=control('div','','guide-editor-diagram');diagram.setAttribute('aria-label','Gráfico interactivo de digitación');
 const zoom=guideZoomControls(diagram);
 const message=$('guideEditMessage'),variant=control('select');variant.setAttribute('aria-label','Digitación de referencia o alternativa');
 const updateDirty=()=>{editSession.dirty=true;$('guideEditDiscard').hidden=false;if(s.general)$('guideEditReset').disabled=false;message.textContent='Cambios sin guardar.'};
 $('guideEditDiscard').hidden=true;$('guideEditDiscard').onclick=()=>{editSession.dirty=false;editSession.draft=null;renderEditor()};
 function finish(value,reset){
  if(s.general){
   const context=window.PracticaFingeringBridge?.generalContext?.();
   if(!context||context.profileId!==s.profileId||context.instrument!==s.instrument||context.editingLocked){message.textContent='El usuario o instrumento ya no está disponible.';return}
   const clean=reset?null:p.kind==='wind'?cleanWindPosition(p.layout,value):p.a.find(x=>x.string===value?.string&&x.fret===value?.fret);
   if(!reset&&!clean){message.textContent='No se pudo validar la posición.';return}
   const next=editGeneralPosition(generalRead(s),{...n,midi:canonicalWindPitch(s.instrument,n.midi,s.transpose)},clean,reset);
   if(!generalWrite(s,next)){message.textContent='No se pudo guardar en el dispositivo.';return}
   editSession.general=next;editSession.dirty=false;editSession.draft=null;last='';refresh(current);renderEditor();
   message.textContent=reset?'Posición estándar restaurada.':'Posición habitual guardada.';return;
  }
  if(current?.editingLocked||current?.pieceId!==s.pieceId||current?.part!==s.part){message.textContent='Detén la práctica antes de guardar.';return}
  // Read again to avoid overwriting visibility or edits from another session.
  const next=scopedPositions(s,n,read(s),value,$('guideEditAll').checked,reset);
  if(!write(s,next)){message.textContent='No se pudo guardar en el dispositivo.';return}
  editSession.saved=next;editSession.general=generalRead(s);editSession.dirty=false;editSession.draft=null;last='';refresh(current);renderEditor();
  message.textContent=reset?'Se vuelve a usar la digitación habitual o de referencia.':'Digitación guardada.';
 }
 $('guideEditReset').onclick=()=>finish(null,true);$('guideEditSave').disabled=false;
 if(p.kind==='wind'){
  const variants=p.alternates||[];
  variants.forEach((v,i)=>variant.add(new Option(i?'Alternativa '+i:'Referencia',String(i))));
  const customOption=new Option('Personalizada','custom');variant.add(customOption);
  variant.value=p.custom||!variants.length?'custom':'0';
  if(!editSession.draft)editSession.draft=copyFingering(p.f);
  const hint=control('p',s.instrument==='trombone'?'Toca una posición de la vara.':!variants.length?'Sin referencia confirmada. Puedes elegir una digitación propia.':'Toca las llaves o agujeros para marcar y desmarcar.', 'guide-editor-instruction');
  const legend=control('p','Azul: mano izquierda · Verde: mano derecha','guide-editor-legend');
  field.append(variant,hint,zoom,diagram);if(s.instrument!=='trombone')field.append(legend);
  const slides=control('div','','guide-editor-slides');if(s.instrument==='trombone')field.append(slides);
  const keyList=control('details','','guide-key-list'), keyListGrid=control('div','','guide-key-list-grid');
  keyList.append(control('summary','Llaves y agujeros · botones grandes'),keyListGrid);
  keyList.open=!!editSession.listOpen;keyList.ontoggle=()=>{if(editSession)editSession.listOpen=keyList.open};
  if(s.instrument!=='trombone')field.append(keyList);
  function paintWind(focusId){
   const f=editSession.draft,slide=s.instrument==='trombone';
   keyListGrid.replaceChildren();
   // Show all slide positions while editing, even if the original renderer
   // draws absent positions only faintly. A single slide position is active.
   const layout=p.layout;
   diagram.innerHTML=renderFingering(layout,f,{title:false,twoTone:'hand',hints:true});
   const svg=diagram.querySelector('svg');svg.setAttribute('role','group');svg.setAttribute('aria-label','Llaves y agujeros');
   // The vendor's data-key is the source of truth; no hard-coded geometry.
   for(const g of svg.querySelectorAll('.fc-key[data-key]')){
    const k=layout.keys.find(k=>k.id===g.dataset.key);if(!k||k.hint||k.group==='body'||k.group==='mech'||g.dataset.state==='na'||slide)continue;
    g.classList.add('guide-editable-key');g.setAttribute('role','button');g.setAttribute('tabindex','0');
    // Safari doesn't implement SVG pointer-events:bounding-box reliably.
    // A transparent rect lets the user tap the centre of uncovered holes.
    try{const b=g.getBBox();if(b.width>0&&b.height>0){const box=document.createElementNS('http://www.w3.org/2000/svg','rect');box.setAttribute('x',String(b.x));box.setAttribute('y',String(b.y));box.setAttribute('width',String(b.width));box.setAttribute('height',String(b.height));box.setAttribute('fill','transparent');box.setAttribute('pointer-events','all');box.setAttribute('aria-hidden','true');g.append(box)}}catch{}
    g.setAttribute('aria-label',keyLabel(k));g.setAttribute('aria-pressed',String(g.dataset.state==='closed'||g.dataset.state==='highlight'));
    const touch=()=>{editSession.draft=toggleWindKey(layout,f,k.id,{slide});variant.value='custom';updateDirty();paintWind(k.id)};
    g.addEventListener('click',touch);
    const listButton=control('button',keyLabel(k),'button plain');listButton.dataset.key=k.id;
    listButton.setAttribute('aria-pressed',g.getAttribute('aria-pressed'));
    listButton.onclick=()=>{editSession.draft=toggleWindKey(layout,f,k.id,{slide});variant.value='custom';updateDirty();paintWind();[...keyListGrid.querySelectorAll('button')].find(x=>x.dataset.key===k.id)?.focus({preventScroll:true})};
    keyListGrid.append(listButton);
    g.addEventListener('keydown',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();touch();diagram.querySelectorAll('.guide-editable-key').forEach(x=>{if(x.dataset.key===k.id)x.focus({preventScroll:true})})}});
   }
   if(slide){
    slides.replaceChildren();for(const k of layout.keys.filter(k=>/^pos\d+$/.test(k.id))){
     const btn=control('button',String(k.id.slice(3)),'button');btn.setAttribute('aria-label',keyLabel(k));
     const on=editSession.draft.down.includes(k.id);btn.classList.toggle('primary',on);btn.classList.toggle('plain',!on);btn.setAttribute('aria-pressed',String(on));
     btn.onclick=()=>{editSession.draft=toggleWindKey(layout,f,k.id,{slide:true});variant.value='custom';updateDirty();paintWind();slides.querySelectorAll('button')[Number(k.id.slice(3))-1]?.focus({preventScroll:true})};
     slides.append(btn);
    }
   }
   if(focusId&&document.activeElement?.closest?.('#guideEditDialog')&&document.activeElement!==variant)svg.querySelectorAll('.guide-editable-key').forEach(e=>{if(e.dataset.key===focusId)e.focus({preventScroll:true})});
  }
  variant.onchange=()=>{if(variant.value==='custom')return;editSession.draft=copyFingering(variants[Number(variant.value)]);updateDirty();paintWind()};
  paintWind();
  $('guideEditSave').onclick=()=>finish(editSession.draft,false);
 }else if(p.kind==='strings'){
  const options=p.a;
  const select=control('select');select.setAttribute('aria-label','Cuerda y posición');
  if(!editSession.draft)editSession.draft=p.p;
  options.forEach((v,i)=>select.add(new Option('Cuerda '+v.string+' · '+(s.instrument==='guitar'?'traste '+v.fret:'dedo '+finger(s.instrument,v.fret))+' · '+(v.fret===0?'al aire':'posición '+v.fret),String(i),false,v.string===p.p?.string&&v.fret===p.p?.fret)));
  field.append(control('p','Selecciona una de las posiciones posibles para esta altura.','guide-editor-instruction'),select,zoom,diagram);
  function paintStrings(){
   const selected=editSession.draft;
   if(!selected){diagram.textContent='No hay posiciones de referencia para esta nota.';$('guideEditSave').disabled=true;return}
   // All available string/fret alternatives are clickable. The SVG uses a
   // fixed register covering every option and avoids drawing impossible notes.
   diagram.classList.add('guide-editor-strings');diagram.innerHTML=interactiveStringsSvg(s.instrument,options,selected);
   requestAnimationFrame(()=>{const active=diagram.querySelector('[aria-pressed="true"]');if(active?.isConnected){const r=active.getBoundingClientRect(),host=diagram.getBoundingClientRect();diagram.scrollTop+=r.top+r.height/2-host.top-host.height/2}});
   for(const g of diagram.querySelectorAll('[data-position]')){
    const i=Number(g.dataset.position);const choose=()=>{editSession.draft=options[i];select.value=String(i);updateDirty();paintStrings()};
    g.addEventListener('click',choose);g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose()}});
   }
  }
  select.onchange=()=>{editSession.draft=options[Number(select.value)];updateDirty();paintStrings()};paintStrings();
  $('guideEditSave').onclick=()=>{if(editSession.draft)finish(editSession.draft,false)};
 }else{return}
}
function interactiveStringsSvg(inst,options,chosen){
 const count=strings[inst].length,w=250,max=Math.max(5,...options.map(v=>v.fret)),row=26,h=36+row*max;
 let inner='<rect x="22" y="24" width="206" height="'+(row*max)+'" rx="8" fill="#e9e3da"/>';
 for(let i=0;i<=max;i++){const y=24+i*row;inner+='<path d="M22 '+y+'H228" stroke="#998d7c" stroke-width="'+(i===0?2.5:1)+'"/>';if(i>0)inner+='<text x="12" y="'+(y-row/2+4)+'" font-size="9" text-anchor="middle" fill="#46546a">'+i+'</text>'}
 for(let i=0;i<count;i++){const x=28+i*194/(count-1);inner+='<path d="M'+x+' 24V'+(24+row*max)+'" stroke="#596578" stroke-width="'+(1+i*.25)+'"/><text x="'+x+'" y="8" text-anchor="middle" fill="#46546a" font-size="10">'+(i+1)+'</text>'}
 for(const [i,p] of options.entries()){
  const x=28+(p.string-1)*194/(count-1),y=p.fret===0?17:24+(p.fret-.5)*row,on=chosen.string===p.string&&chosen.fret===p.fret;
  inner+='<g class="guide-editable-key" data-position="'+i+'" role="button" tabindex="0" aria-label="Cuerda '+p.string+', '+(inst==='guitar'?'traste ':'posición ')+p.fret+'" aria-pressed="'+on+'"><circle cx="'+x+'" cy="'+y+'" r="11" fill="'+(on?'#286ab0':'white')+'" stroke="#286ab0" stroke-width="1.5"/><text x="'+x+'" y="'+(y+3.4)+'" font-size="10" text-anchor="middle" fill="'+(on?'white':'#286ab0')+'">'+(inst==='guitar'?p.fret:finger(inst,p.fret)??'')+'</text></g>';
 }
 return '<svg viewBox="0 0 '+w+' '+h+'" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="Cuerdas y posiciones">'+inner+'</svg>';
}
function edit(choice){
 const s=current;if(!s||s.editingLocked||!s.pieceId||['xylophone','marimba','piano'].includes(s.instrument))return;
 const notes=editorNotes(s),n=choice?.midi!=null?choice:s.notes[0]||notes[0];if(!n||!notes.length)return;
 const index=notes.findIndex(v=>Math.abs(v.beat-n.beat)<1e-5&&v.midi===n.midi);
 editSession={s,notes,index:Math.max(0,index),saved:read(s),general:generalRead(s),draft:null,dirty:false,zoom:initialGuideZoom(s.instrument)};
 $('guideEditOne').checked=true;
 renderEditor();if(!$('guideEditDialog').open)$('guideEditDialog').showModal();
 requestAnimationFrame(editPreview);
}
function openDefaults(){
 const context=window.PracticaFingeringBridge?.generalContext?.();if(!context||!context.profileId||context.editingLocked||!supportsDefaults(context.instrument))return;
 const s={...context,general:true,offset:0},notes=generalNotes(s);if(!notes.length)return;
 const target=notes.findIndex(n=>n.midi===60);
 editSession={s,notes,index:Math.max(0,target),saved:{},general:generalRead(s),draft:null,dirty:false,zoom:initialGuideZoom(s.instrument)};
 renderEditor();if(!$('guideEditDialog').open)$('guideEditDialog').showModal();
}
function syncGeneralSettings(){const s=window.PracticaFingeringBridge?.generalContext?.();$('settingsGeneralPositions').hidden=!s?.profileId||!supportsDefaults(s.instrument);}
function mount(){
 $('settingsGeneralPositionsOpen').onclick=openDefaults;
 $('micSettingsOpen').addEventListener('click',syncGeneralSettings);syncGeneralSettings();
 $('instrumentPositionsToggle').onclick=()=>{if(!current)return;const s=read(current);s.visible=!visible;write(current,s);last='';refresh(current);requestAnimationFrame(()=>dispatchEvent(new Event('resize')))};
 $('guideEdit').onclick=edit;
 const dialog=$('guideEditDialog');
 dialog.addEventListener('close',()=>{editSession=null});
 dialog.addEventListener('cancel',e=>{if(editSession?.dirty){e.preventDefault();$('guideEditMessage').textContent='Guarda o descarta los cambios antes de cerrar.'}});
 $('guideEditCancel').onclick=()=>{if(editSession?.dirty){$('guideEditMessage').textContent='Guarda o descarta los cambios antes de cerrar.';return}dialog.close()};
 // An actual notehead may also be selected directly from the stopped score.
 for(const id of ['engravedImage','engravedVertical'])$(id).addEventListener('click',e=>{
  if(!visible||!current||current.editingLocked||e.defaultPrevented)return;
  const hit=window.PracticaFingeringBridge?.hit?.(e.target);
  if(!hit)return;const n=editorNotes(current).find(n=>Math.abs(n.beat+current.offset-hit.beat)<1e-5&&n.midi===hit.midi);
  if(n)edit(n);
 });
 $('guideClose').onclick=()=>$('instrumentPositionsToggle').click();
 refresh(window.PracticaFingeringBridge?.state());
}
window.PracticaFingeringGuide={update:refresh,position,stringPositions,refreshPreview:editPreview,openDefaults,syncGeneralSettings};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
let tabSignature='';
function drawTab(s){
 const el=$('guitarTab'),on=s?.page==='practice'&&s.instrument==='guitar'&&s.tab;
 el.hidden=!on;document.body.classList.toggle('guitar-tab-visible',!!on);
 if(!on)return;
 const w=el.clientWidth||320,h=el.clientHeight||156,head=Math.min(66,w*.19),spacing=Math.max(16,Math.min(25,(h-18)/6)),top=(h-spacing*5)/2,scale=Math.max(45,Math.min(105,w/5));
 const cursor=head,beat=s.beat,stored=read(s),general=generalRead(s);
 const noteMarkup=[];
 for(const n of s.allNotes){
  if(n.beat<beat-.30||n.beat>beat+(w-head)/scale+1)continue;
  const p=position(s,n,stored,general).p;if(!p)continue;
  const x=cursor+(n.beat-beat)*scale,y=top+(p.string-1)*spacing;
  if(x<30||x>w-12)continue;const assessment=s.assessmentAt?.(n.beat),color=({hit:'#077b55',miss:'#bb2c42',corrected:'#b6500a',timing:'#965500'})[assessment]||(Math.abs(n.beat-beat)<.035?'#2369b2':'#172435');
  noteMarkup.push('<rect x="'+(x-10)+'" y="'+(y-10)+'" width="20" height="20" rx="4" fill="white"/><text x="'+x+'" y="'+(y+5)+'" text-anchor="middle" fill="'+color+'" font-size="16" font-weight="650">'+p.fret+'</text>');
 }
 const svg='<svg viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'" role="img" aria-label="Tablatura de guitarra">'+['Mi','Si','Sol','Re','La','Mi'].map((name,i)=>'<path d="M22 '+(top+i*spacing)+'H'+w+'" stroke="#8e98a3"/><text x="3" y="'+(top+i*spacing+4)+'" fill="#4a586d" font-size="10">'+name+'</text>').join('')+'<path d="M'+cursor+' '+(top-12)+'V'+(top+5*spacing+12)+'" stroke="#286ab0" stroke-width="2"/>'+noteMarkup.join('')+'</svg>';
 if(svg!==tabSignature){tabSignature=svg;el.innerHTML=svg}
}
const oldRefresh=window.PracticaFingeringGuide.update;
window.PracticaFingeringGuide.update=s=>{oldRefresh(s);drawTab(s)};

if(typeof ResizeObserver==='function'){const observer=new ResizeObserver(()=>window.PracticaFingeringGuide.update(window.PracticaFingeringBridge?.state()));observer.observe($('guitarTab'));}

})();
