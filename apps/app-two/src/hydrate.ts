import type { ValOf } from '@kiroween/skeleton';

/**
 * valOf for an honestly ungraded board. No layoff tell has a score, so every
 * question reads Ungraded and every source reads Collecting. Nothing is
 * lit and there is no market price on this board yet.
 */
export function hydrateAppTwo(): ValOf {
  return (id) => {
    const isQuestion = id === 'msft' || id === 'meta';
    return {
      gap: isQuestion ? 'Ungraded' : 'Collecting',
      tells: isQuestion ? 'Collecting' : '—',
      market: '—',
      lit: false,
    };
  };
}
