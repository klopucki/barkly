import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import {
  createSchoolTraining,
  csrf,
  isolatedUrl,
  registerAndSignIn,
  submitLogin,
} from './support/isolated-session';

test.skip(process.env['BARKLY_E2E_URL'] !== isolatedUrl, 'Requires the isolated database on 14200');

test('a guest discovers public content and returns to an article after creating an account', async ({
  browser,
  page,
}) => {
  const suffix = randomUUID().slice(0, 8);
  const articleTitle = `Pierwszy spacer z psem ${suffix}`;
  const articleContent = 'Wybierz spokojną trasę i daj psu czas na węszenie.';
  const trainer = await browser.newContext({ baseURL: isolatedUrl });
  try {
    await registerAndSignIn(
      await trainer.newPage(),
      `writer-${suffix}@example.invalid`,
      'Trener testowy',
      'SCHOOL_ADMIN',
    );
    const { school, training } = await createSchoolTraining(trainer, suffix, `Spacer ${suffix}`);
    const article = await trainer.request.post(`/api/schools/${school.id}/news`, {
      headers: await csrf(trainer),
      data: { title: articleTitle, content: articleContent, active: true },
    });
    await expect(article).toBeOK();

    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Zaloguj się, by czytać wpisy' })).toBeVisible();
    const navigation = page.getByRole('navigation', { name: 'Nawigacja mobilna' });
    await navigation.getByRole('link', { name: 'Zajęcia' }).click();
    const trainingSearch = page.getByRole('searchbox', {
      name: 'Szukaj treningu, prowadzącego lub miejsca',
    });
    await trainingSearch.fill(training.title);
    await trainingSearch.press('Enter');
    await expect(page.getByRole('heading', { name: training.title, exact: true })).toBeVisible();
    await page
      .getByRole('navigation', { name: 'Zajęcia i szkoły' })
      .getByRole('link', { name: 'Szkoły' })
      .click();
    const schoolName = `Szkoła testowa ${suffix}`;
    const schoolSearch = page.getByRole('searchbox', { name: 'Szukaj szkoły, trenera lub zajęć' });
    await schoolSearch.fill(schoolName);
    await schoolSearch.press('Enter');
    await expect(page.getByRole('heading', { name: schoolName, exact: true })).toBeVisible();
    await navigation.getByRole('link', { name: 'Artykuły' }).click();
    const articleSearch = page.getByRole('searchbox', { name: 'Szukaj artykułu' });
    await articleSearch.fill(articleTitle);
    await page.getByRole('link', { name: articleTitle, exact: true }).click();
    await expect(page).toHaveURL(/\/news\/\d+$/);
    const articleUrl = page.url();
    await expect(page.getByRole('heading', { name: articleTitle })).toBeVisible();
    await expect(page.getByText(articleContent)).toBeVisible();

    await navigation.getByRole('link', { name: 'Konto' }).click();
    await expect(page).toHaveURL(/\/account\?returnUrl=/);
    await expect(page.getByRole('button', { name: /Kontynuuj z Google/ })).toBeDisabled();
    const password = randomUUID();
    await page.getByRole('textbox', { name: 'Nazwa wyświetlana' }).fill('Nowy opiekun');
    const email = `reader-${suffix}@example.invalid`;
    await page.getByRole('textbox', { name: 'Adres e-mail do rejestracji' }).fill(email);
    await page.getByLabel('Hasło do rejestracji').fill(password);
    await page.getByLabel('Powtórz hasło').fill(password);
    await page.getByRole('button', { name: 'Załóż konto', exact: true }).click();
    await expect(page).toHaveURL(articleUrl);
    await expect(page.getByRole('button', { name: 'Zapisz', exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Zapisz', exact: true })).toBeVisible();

    const returningReader = await browser.newPage({ baseURL: isolatedUrl });
    try {
      await returningReader.goto(articleUrl);
      await returningReader.getByRole('link', { name: 'Zaloguj', exact: true }).click();
      await submitLogin(returningReader, email, password);
      await expect(returningReader).toHaveURL(articleUrl);
    } finally {
      await returningReader.close();
    }
  } finally {
    await trainer.close();
  }
});

test('a Barkly administrator can revoke access, then restore it from a filtered list', async ({
  browser,
  page,
}) => {
  const email = `managed-${randomUUID()}@example.invalid`;
  const guardian = await browser.newContext({ baseURL: isolatedUrl });
  try {
    const guardianPage = await guardian.newPage();
    const password = await registerAndSignIn(guardianPage, email, 'Testowy opiekun', 'USER');
    expect((await guardian.request.get('/api/admin/users/summary')).status()).toBe(403);
    await guardianPage.goto('/admin/users');
    await expect(guardianPage).toHaveURL('/');

    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('/account?returnUrl=%2Fadmin%2Fusers');
    // The test administrator only exists in the isolated Compose project.
    await submitLogin(page, 'admin@e2e.barkly.invalid', 'IsolatedBarklyAdminTest!');
    await expect(page).toHaveURL('/admin/users');
    await expect(page.getByRole('region', { name: 'Podsumowanie kont' })).toBeVisible();

    const filters = page.getByRole('button', { name: 'Zastosuj filtry' });
    const status = page.getByLabel('Status konta');
    const edit = page.getByRole('button', { name: `Zarządzaj kontem ${email}` });
    const dialog = page.getByRole('dialog', { name: 'Zarządzaj kontem' });
    await page.getByRole('searchbox', { name: 'Szukaj konta' }).fill(email);
    await status.selectOption('active');
    await filters.click();
    await edit.click();
    await dialog.getByLabel('Konto aktywne').uncheck();
    await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click();
    await expect(page.getByText('Nie znaleziono użytkowników.')).toBeVisible();

    expect((await guardian.request.get('/api/auth/me')).status()).toBe(401);
    await guardianPage.goto('/account');
    await submitLogin(guardianPage, email, password);
    await expect(guardianPage.getByRole('alert')).toContainText('Nie udało się zalogować.');

    await page.reload();
    await page.getByRole('searchbox', { name: 'Szukaj konta' }).fill(email);
    await status.selectOption('inactive');
    await filters.click();
    await edit.click();
    await expect(dialog.getByLabel('Konto aktywne')).not.toBeChecked();
    await dialog.getByLabel('Konto aktywne').check();
    await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click();
    await expect(page.getByText('Nie znaleziono użytkowników.')).toBeVisible();
    await submitLogin(guardianPage, email, password);
    await expect(guardianPage).toHaveURL('/');
  } finally {
    await guardian.close();
  }
});
