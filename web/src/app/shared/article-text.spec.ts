import { articlePlainText, articleReadingMinutes } from './article-text';

it('estimates reading time from visible text without counting markup or scripts', () => {
  expect(articlePlainText('<p>Spacer &amp; zabawa</p><script>hidden words</script>')).toBe(
    'Spacer & zabawa',
  );
  expect(articleReadingMinutes('<img src="/image.png">')).toBeNull();
  expect(articleReadingMinutes(`<p>${'pies '.repeat(201)}</p>`)).toBe(2);
});
