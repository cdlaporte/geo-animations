// Exact lengths of the form (n / d)·√r, kept in simplest radical form:
// r is square-free, n/d is in lowest terms, and the denominator is rational.
//
// That one shape covers every special-right-triangle step: multiplying or
// dividing by √2, √3 or 2 never leaves it.

const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
const LIMIT = 1e12;   // keep every integer exact in a JS number

/** Build (n/d)·√r and simplify it. Returns null if it gets too big to stay exact. */
export function rad(n, d = 1, r = 1) {
  if (!Number.isInteger(n) || !Number.isInteger(d) || !Number.isInteger(r) || d === 0 || r <= 0) return null;
  // Pull square factors out of the radicand: √(s²·r) = s·√r
  for (let s = 2; s * s <= r; s++) {
    while (r % (s * s) === 0) { r /= s * s; n *= s; }
  }
  if (d < 0) { n = -n; d = -d; }
  const g = gcd(n, d) || 1;
  n /= g; d /= g;
  if (Math.abs(n) > LIMIT || d > LIMIT || r > LIMIT) return null;
  return { n, d, r };
}

export const ONE = rad(1);
export const mul = (a, b) => rad(a.n * b.n, a.d * b.d, a.r * b.r);
// a ÷ (p/q)√k  =  a · q√k / (p·k)   (rationalizes the denominator)
export const div = (a, b) => rad(a.n * b.d, a.d * b.n * b.r, a.r * b.r);
export const value = (a) => (a.n / a.d) * Math.sqrt(a.r);
export const equal = (a, b) => a.n === b.n && a.d === b.d && a.r === b.r;

// ---------- display ----------

const root = (r) => `<span class="rad">√<span class="radicand">${r}</span></span>`;

/** HTML for a numerator / plain part: "5", "√2", "5√2". */
function top(n, r) {
  if (r === 1) return String(n);
  return (n === 1 ? '' : String(n)) + root(r);
}

const frac = (num, den) => `<span class="frac"><span>${num}</span><span>${den}</span></span>`;

/** Simplest radical form as HTML, e.g. 5√2 or a stacked 5√2 over 2. */
export function toHTML(a) {
  const num = top(a.n, a.r);
  return a.d === 1 ? num : frac(num, a.d);
}

/** Plain text, e.g. "5√2/2", which the parser reads back. */
export function toText(a) {
  const num = a.r === 1 ? String(a.n) : (a.n === 1 ? '' : a.n) + '√' + a.r;
  return a.d === 1 ? num : `${num}/${a.d}`;
}

/**
 * The un-simplified result of one step, when simplifying actually changes it,
 * so the animation can show e.g. 5 ÷ √2 = 5/√2 = 5√2/2, or 3√2 × √2 = 3√4 = 6.
 */
export function rawHTML(src, op, k) {
  if (k.r === 1) return null;                       // ×2, ÷2: nothing to show
  if (op === 'mul') {
    const r = src.r * k.r;
    const n = src.n * k.n;
    if (isSquareFree(r) && src.d === 1) return null;
    return src.d === 1 ? top(n, r) : frac(top(n, r), src.d);
  }
  // division by a radical: show the radical sitting in the denominator
  const num = top(src.n, src.r);
  const den = (src.d === 1 ? '' : src.d) + root(k.r);
  return frac(num, den);
}

function isSquareFree(r) {
  for (let s = 2; s * s <= r; s++) if (r % (s * s) === 0) return false;
  return true;
}

// ---------- parsing what a student types ----------

/** Decimal or integer string -> [numerator, denominator]. */
function rational(str) {
  if (!/^\d*\.?\d*$/.test(str) || str === '' || str === '.') return null;
  const [whole, dec = ''] = str.split('.');
  if (dec.length > 6) return null;
  const d = 10 ** dec.length;
  return [Number((whole || '0') + dec), d];
}

/** "5", "2.5", "√3", "4√3", "4*√3" -> value, or null. */
function term(str) {
  const m = /^(\d*\.?\d*)(?:√(\d+))?$/.exec(str);
  if (!m || (m[1] === '' && m[2] === undefined)) return null;
  const c = m[1] === '' ? [1, 1] : rational(m[1]);
  if (!c) return null;
  return rad(c[0], c[1], m[2] === undefined ? 1 : Number(m[2]));
}

/**
 * Reads lengths like 6, 2.5, 3√2, 3r2, 3 sqrt 2, sqrt(3), 5√2/2, 5/√2, 7/2.
 * Returns a simplified value, or null if it can't be read or isn't positive.
 */
export function parse(input) {
  let s = String(input).toLowerCase().replace(/\s+/g, '')
    .replace(/sqrt|root|rt|r/g, '√')
    .replace(/[*×·]/g, '')
    .replace(/√\((\d+)\)/g, '√$1')
    .replace(/^\((.*)\)$/, '$1')
    .replace(/÷/g, '/');
  if (!s) return null;
  const parts = s.split('/');
  if (parts.length > 2) return null;
  const a = term(parts[0]);
  if (!a) return null;
  const result = parts.length === 2 ? (term(parts[1]) && div(a, term(parts[1]))) : a;
  if (!result || result.n <= 0) return null;
  return result;
}
