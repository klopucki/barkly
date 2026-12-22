import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { createSchoolTraining, isolatedUrl, registerAndSignIn } from './support/isolated-session';

test('bookings and both trainer decisions persist across reloads', async ({ browser, page }) => {
  test.skip(
    process.env['BARKLY_E2E_URL'] !== isolatedUrl,
    'Requires the isolated database on 14200',
  );

  const suffix = randomUUID().slice(0, 8);
  const trainingTitle = `Trening testowy ${suffix}`;
  const guardianName = `Opiekun ${suffix}`;
  const dogName = `Luna ${suffix}`;
  const secondDogName = `Milo ${suffix}`;
  const trainer = await browser.newContext({ baseURL: isolatedUrl });
  try {
    const trainerPage = await trainer.newPage();
    await registerAndSignIn(
      trainerPage,
      `trainer-${suffix}@example.invalid`,
      'Trener testowy',
      'SCHOOL_ADMIN',
    );
    const { training } = await createSchoolTraining(trainer, suffix, trainingTitle);

    await registerAndSignIn(page, `guardian-${suffix}@example.invalid`, guardianName, 'USER');
    for (const name of [dogName, secondDogName]) {
      await page.goto(`/trainings/${training.id}`);
      await page.getByRole('button', { name: 'Wypełnij formularz' }).click();
      const dialog = page.getByRole('dialog', { name: 'Rezerwacja przez formularz' });
      await dialog.getByLabel('Imię psa').fill(name);
      await dialog.getByRole('button', { name: 'Potwierdź zapis' }).click();
      await expect(page.getByRole('link', { name: 'Pokaż termin w kalendarzu' })).toBeVisible();
    }
    await page.getByRole('link', { name: 'Pokaż termin w kalendarzu' }).click();
    const booking = page.locator('.agenda-item').filter({ hasText: dogName });
    const secondBooking = page.locator('.agenda-item').filter({ hasText: secondDogName });
    await expect(booking.getByText('Oczekuje na potwierdzenie')).toBeVisible();
    await page.reload();
    await expect(booking.getByText('Oczekuje na potwierdzenie')).toBeVisible();
    await expect(secondBooking.getByText('Oczekuje na potwierdzenie')).toBeVisible();

    await trainerPage.goto(`/trainings/${training.id}`);
    const request = trainerPage.locator('.training-booking').filter({ hasText: dogName });
    await expect(request.getByText('Oczekuje na decyzję')).toBeVisible();
    await request.getByRole('button', { name: 'Potwierdź udział' }).click();
    await expect(request.getByText('Udział potwierdzony')).toBeVisible();
    const secondRequest = trainerPage
      .locator('.training-booking')
      .filter({ hasText: secondDogName });
    await secondRequest.getByRole('button', { name: 'Odrzuć', exact: true }).click();
    await expect(secondRequest.getByText('Zgłoszenie odrzucone')).toBeVisible();
    await trainerPage.reload();
    await expect(request.getByText('Udział potwierdzony')).toBeVisible();
    await expect(secondRequest.getByText('Zgłoszenie odrzucone')).toBeVisible();

    await page.reload();
    await expect(booking.getByText('Udział potwierdzony')).toBeVisible();
    await expect(secondBooking).toHaveCount(0);
    await page.goto('/me/notifications');
    await expect(
      page.getByText(`Trener potwierdził udział psa ${dogName}`, { exact: false }),
    ).toBeVisible();
    await expect(
      page.getByText(`Trener nie może przyjąć psa ${secondDogName}`, { exact: false }),
    ).toBeVisible();
  } finally {
    await trainer.close();
  }
});
