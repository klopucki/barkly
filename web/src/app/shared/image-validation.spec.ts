import { imageValidationError } from './image-validation';

it('accepts a nonempty JPEG or PNG and rejects invalid image files', () => {
  expect(imageValidationError(new File(['x'], 'dog.jpg', { type: 'image/jpeg' }))).toBeNull();
  expect(imageValidationError(new File(['x'], 'dog.gif', { type: 'image/gif' }))).toContain(
    'JPG lub PNG',
  );
  expect(imageValidationError(new File([], 'empty.png', { type: 'image/png' }))).toContain('puste');
  const tooLarge = new File(['x'], 'large.png', { type: 'image/png' });
  Object.defineProperty(tooLarge, 'size', { value: 10 * 1024 * 1024 + 1 });
  expect(imageValidationError(tooLarge)).toContain('10 MB');
});
