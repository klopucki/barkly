import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { csrf, isolatedUrl, registerAndSignIn } from './support/isolated-session';

test('scrolling to the end of the community feed loads the next page and retries it on error', async ({
  page,
}) => {
  test.skip(
    process.env['BARKLY_E2E_URL'] !== isolatedUrl,
    'Requires the isolated database on 14200',
  );

  const suffix = randomUUID().slice(0, 8);
  const prefix = `Spacer Figi ${suffix}`;
  const content = (number: number) => `${prefix} · ${number}`;
  await registerAndSignIn(page, `feed-${suffix}@example.invalid`, 'Opiekun Figi', 'USER');
  const headers = await csrf(page.context());
  const dog = await page.request.post('/api/dogs', {
    headers,
    data: { name: `Figa ${suffix}`, visibility: 'PUBLIC' },
  });
  await expect(dog).toBeOK();
  const { id } = (await dog.json()) as { id: number };
  for (let number = 1; number <= 21; number++) {
    const response = await page.request.post('/api/dog-posts', {
      headers,
      multipart: { dogId: id.toString(), content: content(number) },
    });
    await expect(response).toBeOK();
    await response.dispose();
  }

  const requestedPages: number[] = [];
  let failedNextPage = false;
  await page.route('**/api/dog-posts/feed?*', (route) => {
    const number = Number(new URL(route.request().url()).searchParams.get('page'));
    requestedPages.push(number);
    if (number === 1 && !failedNextPage) {
      failedNextPage = true;
      return route.fulfill({ status: 503 });
    }
    return route.fallback();
  });

  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/community');
  const posts = page.locator('.community-post').filter({ hasText: prefix });
  await expect(posts).toHaveCount(20);
  await expect(posts.first().getByText(content(21), { exact: true })).toBeVisible();
  expect(requestedPages).toEqual([0]);
  await page.locator('.community-feed-sentinel').scrollIntoViewIfNeeded();
  const retry = page
    .locator('app-retry-notice')
    .filter({ hasText: 'Nie udało się pobrać aktualności.' });
  await expect(retry.getByRole('alert')).toBeVisible();
  await expect(posts).toHaveCount(20);
  expect(requestedPages).toEqual([0, 1]);
  await retry.getByRole('button', { name: 'Spróbuj ponownie' }).press('Enter');
  await expect(posts).toHaveCount(21);
  await expect(posts.last().getByText(content(1), { exact: true })).toBeVisible();
  await expect(retry).toHaveCount(0);
  expect(requestedPages.slice(0, 3)).toEqual([0, 1, 1]);
});
