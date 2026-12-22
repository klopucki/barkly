import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { createSchoolTraining, isolatedUrl, registerAndSignIn } from './support/isolated-session';

test('school profile changes survive a failed save, retry and public reload', async ({
  browser,
  page,
}) => {
  test.skip(
    process.env['BARKLY_E2E_URL'] !== isolatedUrl,
    'Requires the isolated database on 14200',
  );

  const suffix = randomUUID().slice(0, 8);
  const name = `Szkoła spokoju ${suffix}`;
  const address = 'Warszawa, ul. Parkowa 8';
  const offer = 'Zajęcia w małych grupach';
  await registerAndSignIn(
    page,
    `profile-${suffix}@example.invalid`,
    'Testowy trener',
    'SCHOOL_ADMIN',
  );
  const { school } = await createSchoolTraining(page.context(), suffix, 'Pierwsze zajęcia');

  await page.setViewportSize({ width: 360, height: 780 });
  const profilePath = `/schools/${school.slug}`;
  await page.goto(profilePath);
  await page.getByRole('button', { name: 'Edytuj profil szkoły' }).click();
  const editor = page.getByRole('dialog', { name: 'Edytuj profil szkoły' });
  const schoolName = editor.getByRole('textbox', { name: 'Nazwa szkoły' });
  const save = editor.getByRole('button', { name: 'Zapisz zmiany' });
  await schoolName.fill(' A ');
  await save.press('Enter');
  await expect(schoolName).toBeFocused();
  await expect(schoolName).toHaveAccessibleDescription(/Podaj nazwę szkoły/);

  await schoolName.fill(name);
  await editor.getByRole('textbox', { name: 'Adres', exact: true }).fill(address);
  await editor.getByRole('textbox', { name: 'Oferta zajęć' }).fill(offer);
  await page.route(`**/api/schools/${school.id}`, (route) => route.fulfill({ status: 503 }), {
    times: 1,
  });
  await save.click();
  await expect(editor.getByRole('alert')).toHaveText(/Nie udało się zapisać profilu/);
  await expect(schoolName).toHaveValue(name);
  await expect(editor.getByRole('textbox', { name: 'Oferta zajęć' })).toHaveValue(offer);
  await save.press('Enter');
  await expect(editor).toBeHidden();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();

  const guest = await browser.newPage({ baseURL: isolatedUrl });
  try {
    await guest.goto(profilePath);
    await expect(guest.getByRole('heading', { name, exact: true })).toBeVisible();
    await expect(guest.getByRole('link', { name: address })).toBeVisible();
    await expect(guest.getByText(offer, { exact: true })).toBeVisible();
  } finally {
    await guest.close();
  }
});
