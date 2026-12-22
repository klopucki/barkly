import { commentCountLabel } from './comment-count';

it.each([
  [0, 'komentarzy'],
  [1, 'komentarz'],
  [2, 'komentarze'],
  [4, 'komentarze'],
  [5, 'komentarzy'],
  [12, 'komentarzy'],
  [22, 'komentarze'],
  [111, 'komentarzy'],
  [114, 'komentarzy'],
] as const)('uses Polish plural form for %i', (count, expected) =>
  expect(commentCountLabel(count)).toBe(expected),
);
