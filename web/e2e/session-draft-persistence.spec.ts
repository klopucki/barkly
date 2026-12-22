import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import {
  createSchoolTraining,
  isolatedUrl,
  registerAndSignIn,
  submitLogin,
} from './support/isolated-session';

test.skip(process.env['BARKLY_E2E_URL'] !== isolatedUrl, 'Requires the isolated database on 14200');

test('an expired school session restores the article and waits for publication', async ({
  page,
}) => {
  const suffix = randomUUID().slice(0, 8);
  const email = `editor-${suffix}@example.invalid`;
  const password = await registerAndSignIn(page, email, 'Trener testowy', 'SCHOOL_ADMIN');
  const { school } = await createSchoolTraining(page.context(), suffix, 'Spacer szkolny');
  const title = `Spokojny spacer ${suffix}`;
  const body = `Wybierz spokojną trasę i daj psu czas na węszenie. https://example.invalid/${'poradnik'.repeat(35)}`;

  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto(`/schools/${school.slug}?tab=news`);
  const schoolUrl = page.url();
  await page.getByRole('button', { name: 'Napisz artykuł' }).click();
  const editor = page.getByRole('dialog', { name: 'Napisz artykuł' });
  await editor.getByRole('textbox', { name: 'Tytuł artykułu' }).fill(title);
  await editor.getByRole('textbox', { name: 'Treść artykułu' }).fill(body);
  await editor.getByRole('button', { name: 'Podgląd', exact: true }).click();
  await expect(editor.locator('.article-body:not([contenteditable])')).toHaveText(body);
  await page.context().clearCookies({ name: 'JSESSIONID' });
  await editor.getByRole('button', { name: 'Opublikuj artykuł' }).click();
  await expect(page.getByRole('status')).toContainText('Twoja sesja wygasła');
  await submitLogin(page, email, password);
  await expect(page).toHaveURL(schoolUrl);
  await expect(editor.getByRole('status')).toHaveText('Przywrócono szkic artykułu.');
  await expect(editor.getByRole('textbox', { name: 'Tytuł artykułu' })).toHaveValue(title);
  await expect(editor.getByRole('textbox', { name: 'Treść artykułu' })).toHaveText(body);
  expect(
    await editor.evaluate((element) => element.scrollWidth <= element.clientWidth),
    'The restored draft fits its dialog at 360 px',
  ).toBe(true);
  await expect(page.getByRole('link', { name: title, exact: true })).toHaveCount(0);
  await editor.getByRole('button', { name: 'Opublikuj artykuł' }).click();
  await expect(page.getByRole('link', { name: title, exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('link', { name: title, exact: true })).toBeVisible();
});

test('an expired booking session restores entered details and waits for confirmation', async ({
  browser,
  page,
}) => {
  const suffix = randomUUID().slice(0, 8);
  const email = `booking-owner-${suffix}@example.invalid`;
  const trainer = await browser.newContext({ baseURL: isolatedUrl });
  try {
    await registerAndSignIn(
      await trainer.newPage(),
      `booking-trainer-${suffix}@example.invalid`,
      'Trener testowy',
      'SCHOOL_ADMIN',
    );
    const { training } = await createSchoolTraining(trainer, suffix, 'Spacer szkolny');
    const password = await registerAndSignIn(page, email, 'Opiekun testowy', 'USER');
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto(`/trainings/${training.id}`);
    const trainingUrl = page.url();
    const openForm = page.getByRole('button', { name: 'Wypełnij formularz' });
    await expect(openForm).toBeInViewport({ ratio: 1 });
    await openForm.click();
    const dialog = page.getByRole('dialog', { name: 'Rezerwacja przez formularz' });
    const guestEmail = `guest-${suffix}@example.invalid`;
    const dogName = `Figa ${suffix}`;
    const notes = 'Potrzebujemy trochę miejsca obok innych psów.';
    await dialog.getByRole('button', { name: 'Potwierdź zapis' }).focus();
    await page.keyboard.press('Enter');
    await expect(dialog.getByLabel('Imię psa')).toBeFocused();
    await expect(dialog.getByLabel('Imię psa')).toHaveAccessibleDescription(/Podaj imię psa/);
    await dialog.getByLabel('Imię i nazwisko opiekuna').fill('Drugi opiekun');
    await dialog.getByLabel('Adres e-mail').fill(guestEmail);
    await dialog.getByLabel('Imię psa').fill(dogName);
    await dialog.getByLabel('Dodatkowe informacje (opcjonalnie)').fill(notes);

    await page.context().clearCookies({ name: 'JSESSIONID' });
    await dialog.getByRole('button', { name: 'Potwierdź zapis' }).click();
    await expect(page.getByRole('status')).toContainText('Twoja sesja wygasła');
    await submitLogin(page, email, password);
    await expect(page).toHaveURL(trainingUrl);
    await expect(dialog.getByRole('status')).toHaveText('Przywrócono dane rezerwacji.');
    await expect(dialog.getByLabel('Imię i nazwisko opiekuna')).toHaveValue('Drugi opiekun');
    await expect(dialog.getByLabel('Adres e-mail')).toHaveValue(guestEmail);
    await expect(dialog.getByLabel('Imię psa')).toHaveValue(dogName);
    await expect(dialog.getByLabel('Dodatkowe informacje (opcjonalnie)')).toHaveValue(notes);
    await expect(page.getByRole('link', { name: 'Pokaż termin w kalendarzu' })).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Potwierdź zapis' }).click();
    await page.getByRole('link', { name: 'Pokaż termin w kalendarzu' }).click();
    await expect(page).toHaveURL(/\/me\/calendar\?/);
    await page.reload();
    await expect(page.locator('.agenda-item').filter({ hasText: dogName })).toBeVisible();
  } finally {
    await trainer.close();
  }
});
