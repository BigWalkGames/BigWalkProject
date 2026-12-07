import { describe, expect, it } from 'vitest';
import { BAND_WIDTH, MAX_BAND, UNRATED_WPM, bandsAtDistance, skillBand } from './skill';

describe('skillBand', () => {
  it('groups WPM into bands of BAND_WIDTH', () => {
    expect(skillBand(0)).toBe(0);
    expect(skillBand(BAND_WIDTH - 0.1)).toBe(0);
    expect(skillBand(BAND_WIDTH)).toBe(1);
    expect(skillBand(62)).toBe(2);
  });

  it('puts very fast players in the top band', () => {
    expect(skillBand(MAX_BAND * BAND_WIDTH)).toBe(MAX_BAND);
    expect(skillBand(400)).toBe(MAX_BAND);
  });

  it('treats a missing or unusable WPM like a typical beginner', () => {
    const unrated = skillBand(UNRATED_WPM);
    for (const wpm of [null, undefined, NaN, -5, Infinity]) expect(skillBand(wpm)).toBe(unrated);
  });
});

describe('bandsAtDistance', () => {
  it('distance 0 is the band itself', () => {
    expect(bandsAtDistance(3, 0)).toEqual([3]);
  });

  it('gives the lower band first, then the higher one', () => {
    expect(bandsAtDistance(3, 1)).toEqual([2, 4]);
    expect(bandsAtDistance(3, 2)).toEqual([1, 5]);
  });

  it('leaves out bands that do not exist', () => {
    expect(bandsAtDistance(0, 1)).toEqual([1]);
    expect(bandsAtDistance(MAX_BAND, 2)).toEqual([MAX_BAND - 2]);
    expect(bandsAtDistance(0, MAX_BAND + 1)).toEqual([]);
  });

  it('reaches every band once when the distance grows from 0 to MAX_BAND', () => {
    for (let band = 0; band <= MAX_BAND; band++) {
      const seen: number[] = [];
      for (let d = 0; d <= MAX_BAND; d++) seen.push(...bandsAtDistance(band, d));
      expect(seen.sort((a, b) => a - b)).toEqual(Array.from({ length: MAX_BAND + 1 }, (_, i) => i));
    }
  });
});
