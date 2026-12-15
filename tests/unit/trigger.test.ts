import { describe, expect, it } from 'vitest';
import { findTrigger } from '../../lib/trigger';

describe('findTrigger', () => {
  it('finds ":query" at the start and after a space', () => {
    expect(findTrigger(':jo')).toEqual({ query: 'jo', length: 3 });
    expect(findTrigger('haha :joy')).toEqual({ query: 'joy', length: 4 });
    expect(findTrigger('line\n:fire')).toEqual({ query: 'fire', length: 5 });
    expect(findTrigger('(:+1')).toEqual({ query: '+1', length: 3 });
  });

  it('needs two characters after the colon', () => {
    expect(findTrigger(':')).toBeNull();
    expect(findTrigger('hi :j')).toBeNull();
  });

  it('ignores URLs, times and words with colons', () => {
    expect(findTrigger('see http://ex')).toBeNull();
    expect(findTrigger('at 10:30')).toBeNull();
    expect(findTrigger('note:todo')).toBeNull();
  });

  it('stops at a closing colon or a space', () => {
    expect(findTrigger(':joy:')).toBeNull();
    expect(findTrigger(':joy ')).toBeNull();
    expect(findTrigger(':thumbs up')).toBeNull();
  });

  it('caps the query length', () => {
    expect(findTrigger(':' + 'a'.repeat(33))).toBeNull();
  });
});
