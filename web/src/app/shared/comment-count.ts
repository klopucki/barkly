export function commentCountLabel(count: number): string {
  if (count === 1) return 'komentarz';
  const lastTwo = count % 100;
  const lastDigit = count % 10;
  return lastDigit >= 2 && lastDigit <= 4 && (lastTwo < 12 || lastTwo > 14)
    ? 'komentarze'
    : 'komentarzy';
}
