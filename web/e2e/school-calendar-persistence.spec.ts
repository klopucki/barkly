import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { createSchoolTraining, isolatedUrl, registerAndSignIn } from './support/isolated-session';

test('school calendar persists recurring dates, private blocks and cancellation messages', async ({
  browser,
  page,
}) => {
  test.skip(
    process.env['BARKLY_E2E_URL'] !== isolatedUrl,
    'Requires the isolated database on 14200',
  );
  test.setTimeout(60_000);
  const suffix = randomUUID().slice(0, 8);
  const title = 'Cykl dzienny ' + suffix;
  const note = 'Odwołanie z powodu pogody ' + suffix;
  const { school } = await (async () => {
    await registerAndSignIn(
      page,
      `schedule-${suffix}@example.invalid`,
      'Trener grafiku',
      'SCHOOL_ADMIN',
    );
    return createSchoolTraining(page.context(), suffix, 'Pierwsze zajęcia');
  })();
  const day = new Date();
  day.setDate(day.getDate() + 2);
  const date = [
    day.getFullYear(),
    String(day.getMonth() + 1).padStart(2, '0'),
    String(day.getDate()).padStart(2, '0'),
  ].join('-');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/school-dashboard?schoolId=${school.id}&calendar=1&date=${date}&view=day`);
  await page.getByRole('button', { name: /Dodaj zajęcia.*o 10:00/ }).click();
  const form = page.getByRole('dialog', { name: 'Dodaj do kalendarza' });
  await form.getByLabel('Nazwa treningu').fill(title);
  await expect(form.getByLabel('Termin', { exact: true })).toHaveValue(date + 'T10:00');
  await form.getByLabel('Czas trwania (minuty)').fill('90');
  await form.getByLabel('Powtarzanie terminu').selectOption({ label: 'Codziennie' });
  await form.getByLabel('Liczba terminów w cyklu').fill('3');
  await form.getByLabel('Powiadom subskrybentów szkoły o nowym treningu').uncheck();
  await form.getByRole('button', { name: 'Dodaj trening', exact: true }).click();
  await expect(form).toBeHidden();
  await expect(page.getByRole('link', { name: new RegExp(title + ', 10:00–11:30') })).toBeVisible();
  await page.getByRole('button', { name: 'Miesiąc', exact: true }).click();
  const response = await page.request.get('/api/query/trainings', { params: { query: title } });
  await expect(response).toBeOK();
  const { items } = await response.json();
  expect(items).toHaveLength(3);
  expect(
    items.every((item: any) => item.durationMinutes === 90 && item.seriesId === items[0].seriesId),
  ).toBeTruthy();
  await page.getByRole('button', { name: 'Dzień', exact: true }).click();
  await page.getByRole('button', { name: /Dodaj zajęcia.*o 14:00/ }).click();
  await form.getByRole('button', { name: 'Blokada czasu', exact: true }).click();
  await form.getByLabel('Nazwa', { exact: true }).fill('Prywatna konsultacja');
  await form.getByRole('button', { name: 'Zapisz blokadę' }).click();
  await expect(form).toBeHidden();
  const block = page.getByRole('button', { name: /Prywatna konsultacja.*blokada czasu/ });
  await expect(block).toBeVisible();
  await page.reload();
  await expect(block).toBeVisible();
  await page.setViewportSize({ width: 360, height: 780 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await block.click();
  const edit = page.getByRole('dialog', { name: 'Edytuj blokadę czasu' });
  await edit.getByRole('button', { name: 'Usuń blokadę' }).click();
  await edit.getByRole('button', { name: 'Potwierdź usunięcie' }).click();
  await expect(block).toHaveCount(0);

  const guardian = await browser.newContext({ baseURL: isolatedUrl });
  try {
    const client = await guardian.newPage();
    await registerAndSignIn(client, `client-${suffix}@example.invalid`, 'Opiekun', 'USER');
    expect(
      (
        await guardian.request.get(`/api/my/schools/${school.id}/schedule-blocks`, {
          params: { from: date + 'T00:00:00', to: date + 'T23:59:59' },
        })
      ).status(),
    ).toBe(403);
    const first = items.sort((a: any, b: any) => a.startAt.localeCompare(b.startAt))[0];
    await client.goto(`/trainings/${first.id}`);
    await client.getByRole('button', { name: 'Wypełnij formularz' }).click();
    const booking = client.getByRole('dialog', { name: 'Rezerwacja przez formularz' });
    await booking.getByLabel('Imię psa').fill('Luna');
    await booking.getByRole('button', { name: 'Potwierdź zapis' }).click();
    await expect(client.getByRole('link', { name: 'Pokaż termin w kalendarzu' })).toBeVisible();
    await page.goto(`/trainings/${first.id}`);
    await page.getByRole('button', { name: 'Odwołaj trening' }).click();
    const cancel = page.getByRole('dialog', { name: 'Odwołaj trening' });
    await cancel.getByLabel('Wiadomość dla zapisanych uczestników (opcjonalnie)').fill(note);
    await cancel.getByRole('button', { name: 'Odwołaj', exact: true }).click();
    await expect(cancel).toBeHidden();
    await client.goto('/me/notifications');
    await expect(client.getByText(note, { exact: false })).toBeVisible();
  } finally {
    await guardian.close();
  }
});
