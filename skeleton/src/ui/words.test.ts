import { describe, expect, it } from 'vitest';
import { omenWords } from './words.js';

describe('omenWords', () => {
  it('says omen for tell, in every form the data and the code use', () => {
    expect(omenWords('+ both tells')).toBe('+ both omens');
    expect(omenWords('Tells')).toBe('Omens');
    expect(omenWords('A tell needs 30')).toBe('An omen needs 30');
    expect(omenWords('a tell fires')).toBe('an omen fires');
    expect(omenWords('the tell’s verdict')).toBe('the omen’s verdict');
  });
  it('leaves other words alone', () => {
    expect(omenWords('Fresh wallets and Tankers')).toBe('Fresh wallets and Tankers');
    expect(omenWords('retell, tellers, Intellect')).toBe('retell, tellers, Intellect');
  });
});
