import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { createSchoolTraining, isolatedUrl, registerAndSignIn } from './support/isolated-session';

test('a single training can be retried and sends one notification to a subscriber', async ({
  browser,
  page,
}) => {
  test.skip(
    process.env['BARKLY_E2E_URL'] !== isolatedUrl,
    'Requires the isolated database on 14200',
  );

  const suffix = randomUUID().slice(0, 8);
  const title = `Spacer zapoznawczy ${suffix}`;
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 2);
  const start = `${date.toISOString().slice(0, 10)}T15:00`;
  await registerAndSignIn(
    page,
    `trainer-${suffix}@example.invalid`,
    'Testowy trener',
    'SCHOOL_ADMIN',
  );
  const { school } = await createSchoolTraining(page.context(), suffix, 'Pierwsze zajęcia');

  const subscriber = await browser.newPage({ baseURL: isolatedUrl });
  try {
    await registerAndSignIn(
      subscriber,
      `subscriber-${suffix}@example.invalid`,
      'Opiekun psa',
      'USER',
    );
    await subscriber.goto(`/schools/${school.slug}`);
    const subscription = subscriber.waitForResponse(
      (response) =>
        response.url().endsWith(`/api/my/school-subscriptions/${school.id}`) &&
        response.request().method() === 'PUT',
    );
    await subscriber.getByRole('button', { name: 'Subskrybuj szkołę' }).click();
    expect((await subscription).ok()).toBe(true);

    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('/school-dashboard');
    await page
      .getByRole('navigation', { name: 'Skróty szkoły' })
      .getByRole('link', { name: 'Dodaj zajęcia' })
      .click();
    const editor = page.getByRole('dialog', { name: 'Dodaj trening' });
    const name = editor.getByLabel('Nazwa treningu');
    const submit = editor.getByRole('button', { name: 'Dodaj trening', exact: true });
    const confirm = page.getByRole('dialog', { name: 'Powiadomić subskrybentów?' });
    await name.fill(title);
    await editor.getByLabel('Termin', { exact: true }).fill(start);
    await editor.getByLabel('Cena za udział jednego psa').selectOption('FREE');

    await page.route(/\/api\/trainings$/, (route) =>
      route.request().method() === 'POST' ? route.fulfill({ status: 503 }) : route.fallback(),
    );
    await submit.press('Enter');
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: 'Dodaj i powiadom' }).press('Enter');
    await expect(editor.getByRole('alert')).toHaveText('Nie udało się zapisać treningu.');
    await expect(name).toHaveValue(title);
    await expect(editor.getByLabel('Termin', { exact: true })).toHaveValue(start);
    await expect(submit).toBeFocused();
    await page.unroute(/\/api\/trainings$/);

    await submit.press('Enter');
    await confirm.getByRole('button', { name: 'Dodaj i powiadom' }).press('Enter');
    await expect(editor).toBeHidden();
    await expect(page.getByText('Dodano trening.', { exact: true })).toBeVisible();

    await subscriber.goto('/me/notifications');
    const announcement = subscriber
      .locator('.notification-card')
      .filter({ hasText: `Nowy trening: „${title}”` });
    await expect(announcement).toHaveCount(1);
    await subscriber.reload();
    await expect(announcement).toHaveCount(1);
    await announcement.getByRole('link', { name: 'Zobacz trening' }).click();
    await expect(subscriber.getByRole('heading', { name: title, exact: true })).toBeVisible();

    await subscriber.goto(`/trainings?q=${encodeURIComponent(title)}`);
    await expect(subscriber.getByRole('heading', { name: title, exact: true })).toHaveCount(1);
  } finally {
    await subscriber.close();
  }
});
