export function imageValidationError(file: File): string | null {
  if (!['image/jpeg', 'image/png'].includes(file.type)) return 'Wybierz zdjęcie JPG lub PNG.';
  if (!file.size) return 'Wybrane zdjęcie jest puste.';
  if (file.size > 10 * 1024 * 1024) return 'Zdjęcie może mieć maksymalnie 10 MB.';
  return null;
}
