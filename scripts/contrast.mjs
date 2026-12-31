// Contrast check of the design tokens (WCAG 2.x) against the least favourable background.
//
// axe/Lighthouse only see the background colour of <html> (--sky-1, the darkest spot);
// the sky gradient is a fixed layer below and gets skipped. At the bottom of the screen,
// however, text lies over --sky-3. So this check computes every text colour over every
// gradient stop and every glass stack as it occurs on the page.
//
//   node scripts/contrast.mjs          table of all themes, exit 1 on a violation
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const MIN = 4.5; // WCAG AA, normal text
const TOKENS = fileURLToPath(new URL('../frontend/src/styles/tokens.css', import.meta.url));

// Surfaces (glass stacks over the sky) and the text colours that occur on them
const ALL = ['--text', '--text-muted', '--text-faint', '--hi', '--lo'];
export const STACKS = {
  'Sky': { layers: [], texts: ['--text', '--text-muted'] },                          // headings, footer
  'Card': { layers: ['--glass-bg'], texts: ALL },                                  // tiles, tables
  'Hero/navigation': { layers: ['--glass-bg-strong'], texts: ALL },
  'Active tab in card': { layers: ['--glass-bg', '--glass-active'], texts: ['--text'] },
  'Active menu item': { layers: ['--glass-bg-strong', '--glass-active'], texts: ['--text'] },
};
// Fixed pairs (text on an opaque surface)
export const PAIRS = [
  ['#3b2a00', '--warn', 'Warning badge'],
  ['--sky-1', '--text', 'Accept button'],
];
const SKY = ['--sky-1', '--sky-2', '--sky-3'];

export function parseThemes(css = readFileSync(TOKENS, 'utf8')) {
  const block = (sel) => {
    const m = css.match(new RegExp(`${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`));
    return Object.fromEntries([...(m?.[1] ?? '').matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((x) => [x[1], x[2].trim()]));
  };
  const root = block(':root');
  const themes = { day: root };
  for (const [, name] of css.matchAll(/\[data-sky='(\w+)'\]/g)) themes[name] = { ...root, ...block(`[data-sky='${name}']`) };
  return themes;
}

export function parseColor(v) {
  let m = v.match(/^#([0-9a-f]{6})$/i);
  if (m) return [...[0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)), 1];
  m = v.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*(?:[/,]\s*([\d.]+))?\s*\)$/);
  if (m) return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
  throw new Error(`Farbe nicht lesbar: ${v}`);
}

const over = ([r, g, b, a], [R, G, B]) => [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a), 1];
const lum = ([r, g, b]) => {
  const c = [r, g, b].map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
export const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

/** Liefert je Thema/Textfarbe den kleinsten Kontrast samt Ort. */
export function check(themes = parseThemes()) {
  const rows = [];
  const col = (t, v) => parseColor(v.startsWith('--') ? t[v] : v);
  for (const [theme, t] of Object.entries(themes)) {
    const worst = {};
    for (const sky of SKY) for (const [stack, { layers, texts }] of Object.entries(STACKS)) {
      const bg = layers.reduce((acc, l) => over(col(t, l), acc), col(t, sky));
      for (const text of texts) {
        const r = ratio(over(col(t, text), bg), bg);
        if (!(r >= worst[text]?.ratio)) worst[text] = { ratio: r, where: `${stack} over ${sky}` };
      }
    }
    for (const [text, w] of Object.entries(worst)) rows.push({ theme, text, ...w });
    for (const [fg, bg, where] of PAIRS) rows.push({ theme, text: fg, ratio: ratio(col(t, fg), col(t, bg)), where });
  }
  return rows;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const rows = check();
  let bad = 0;
  for (const r of rows) {
    const ok = r.ratio >= MIN;
    if (!ok) bad++;
    console.log(`${ok ? '✓' : '✘'} ${r.theme.padEnd(6)} ${r.text.padEnd(13)} ${r.ratio.toFixed(2).padStart(5)}  ${r.where}`);
  }
  console.log(bad ? `\n${bad} combinations below ${MIN}:1` : `\nAll combinations ≥ ${MIN}:1`);
  process.exit(bad ? 1 : 0);
}
