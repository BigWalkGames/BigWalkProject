#!/usr/bin/env node
/**
 * Adds letters to the 3D logo's font (src/features/3d-flourish/fonts/jersey10.typeface.json).
 *
 * The 3D logo (Logo3D.tsx) can only draw characters that are in that file, which is a
 * small subset of Jersey 10 in three.js "typeface" format. A missing character makes
 * the 3D logo fail, and Home falls back to the flat, still title.
 *
 * Usage (from web/):
 *   node scripts/add-3d-font-letters.mjs <Jersey10-Regular.ttf> <letters>
 *   e.g. node scripts/add-3d-font-letters.mjs ./Jersey10-Regular.ttf XYZ
 *
 * The original TTF is no longer in src; get it from git history:
 *   git show 3603bb8^:src/assets/Jersey10-Regular.ttf > Jersey10-Regular.ttf
 * (Delete that copy afterwards; it isn't used by the app.)
 *
 * No dependencies. three.js's TTFLoader would do the same, but it loads its font
 * library (opentype.js) from a CDN. This reads the TTF directly and writes the exact
 * same format: it reproduces the file's existing letters byte for byte, and the
 * script refuses to write if it doesn't. Jersey 10 is a pixel font (straight lines
 * only), so curved outlines aren't supported.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const FONT_JSON = 'src/features/3d-flourish/fonts/jersey10.typeface.json';

/** Each character's outline from a TrueType font, in three.js typeface units. */
function readGlyphs(ttfPath, chars) {
  const b = readFileSync(ttfPath);
  const u16 = (o) => b.readUInt16BE(o);
  const i16 = (o) => b.readInt16BE(o);
  const u32 = (o) => b.readUInt32BE(o);

  const tables = {};
  for (let i = 0, n = u16(4); i < n; i++) {
    const r = 12 + i * 16;
    tables[b.toString('latin1', r, r + 4)] = u32(r + 8);
  }
  const unitsPerEm = u16(tables.head + 18);
  const longLoca = i16(tables.head + 50) === 1;
  const numHMetrics = u16(tables.hhea + 34);

  // Character -> glyph number, from the cmap's format 4 subtable.
  let cmap4 = null;
  for (let i = 0, n = u16(tables.cmap + 2); i < n; i++) {
    const offset = tables.cmap + u32(tables.cmap + 4 + i * 8 + 4);
    if (u16(offset) === 4) {
      cmap4 = offset;
      break;
    }
  }
  if (cmap4 === null) throw new Error('font has no format 4 cmap');
  const glyphIndex = (code) => {
    const segX2 = u16(cmap4 + 6);
    const ends = cmap4 + 14;
    const starts = ends + segX2 + 2;
    const deltas = starts + segX2;
    const ranges = deltas + segX2;
    for (let s = 0; s < segX2 / 2; s++) {
      const end = u16(ends + s * 2);
      const start = u16(starts + s * 2);
      if (code < start || code > end) continue;
      const delta = i16(deltas + s * 2);
      const rangeOffset = u16(ranges + s * 2);
      if (rangeOffset === 0) return (code + delta) & 0xffff;
      const g = u16(ranges + s * 2 + rangeOffset + (code - start) * 2);
      return g === 0 ? 0 : (g + delta) & 0xffff;
    }
    return 0;
  };
  const loca = (g) => (longLoca ? u32(tables.loca + g * 4) : u16(tables.loca + g * 2) * 2);
  const advance = (g) => u16(tables.hmtx + Math.min(g, numHMetrics - 1) * 4);

  // Same scale as three.js TTFLoader (resolution 1000).
  const scale = 100000 / (unitsPerEm * 72);
  const px = (v) => Math.round(v * scale);

  const glyphs = {};
  for (const ch of chars) {
    const g = glyphIndex(ch.codePointAt(0));
    if (!g) throw new Error(`the font has no "${ch}"`);
    const start = tables.glyf + loca(g);
    const end = tables.glyf + loca(g + 1);
    const glyph = { ha: px(advance(g)), x_min: 0, x_max: 0, o: '' };

    if (end > start) {
      const contours = i16(start);
      if (contours < 0) throw new Error(`"${ch}" is a composite glyph (not supported)`);
      glyph.x_min = px(i16(start + 2));
      glyph.x_max = px(i16(start + 6));

      let p = start + 10;
      const endPts = [];
      for (let i = 0; i < contours; i++, p += 2) endPts.push(u16(p));
      const pointCount = endPts[contours - 1] + 1;
      p += 2 + u16(p); // skip the hinting instructions

      const flags = [];
      while (flags.length < pointCount) {
        const f = b[p++];
        flags.push(f);
        if (f & 8) for (let r = b[p++]; r > 0; r--) flags.push(f);
      }
      const coords = (short, same) => {
        const values = [];
        let v = 0;
        for (const f of flags) {
          if (f & short) {
            const d = b[p++];
            v += f & same ? d : -d;
          } else if (!(f & same)) {
            v += i16(p);
            p += 2;
          }
          values.push(v);
        }
        return values;
      };
      const xs = coords(2, 16);
      const ys = coords(4, 32);

      // Like opentype.js (which TTFLoader uses): each contour starts at its last
      // point, then a line to every point in order.
      const commands = [];
      let first = 0;
      for (const last of endPts) {
        commands.push(`m ${px(xs[last])} ${px(ys[last])}`);
        for (let i = first; i <= last; i++) {
          if (!(flags[i] & 1)) throw new Error(`"${ch}" has curves (only straight-line pixel fonts are supported)`);
          commands.push(`l ${px(xs[i])} ${px(ys[i])}`);
        }
        commands.push('z');
        first = last + 1;
      }
      glyph.o = commands.join(' ') + ' ';
    }
    glyphs[ch] = glyph;
  }
  return glyphs;
}

const [ttfPath, letters] = process.argv.slice(2);
if (!ttfPath || !letters) {
  console.error('Usage: node scripts/add-3d-font-letters.mjs <Jersey10-Regular.ttf> <letters>');
  process.exit(1);
}

const font = JSON.parse(readFileSync(FONT_JSON, 'utf8'));
const existing = Object.keys(font.glyphs).join('');

// Safety check: the letters already in the file must come out identical.
const again = readGlyphs(ttfPath, existing);
for (const ch of existing) {
  if (JSON.stringify(again[ch]) !== JSON.stringify(font.glyphs[ch])) {
    console.error(`"${ch}" doesn't match the current file. Is this the right TTF? Nothing was written.`);
    process.exit(1);
  }
}

const added = [...new Set(letters)].filter((ch) => !font.glyphs[ch]);
Object.assign(font.glyphs, readGlyphs(ttfPath, added.join('')));
writeFileSync(FONT_JSON, JSON.stringify(font));
console.log(`Added: ${added.join('') || '(nothing new)'}. The font now has: ${Object.keys(font.glyphs).join('')}`);
