import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { createSchoolTraining, isolatedUrl, registerAndSignIn } from './support/isolated-session';

test('shared access, school subscriptions and publications survive reloads', async ({
  browser,
  page,
}) => {
  test.skip(
    process.env['BARKLY_E2E_URL'] !== isolatedUrl,
    'Requires the isolated database on 14200',
  );

  const suffix = randomUUID().slice(0, 8);
  const trainerEmail = `trainer-${suffix}@example.invalid`;
  const dogName = `Figa ${suffix}`;
  const articleTitle = `Artykuł szkoły ${suffix}`;
  const postText = `Spacer Figi z opiekunem ${suffix}.`;
  const trainer = await browser.newContext({ baseURL: isolatedUrl });
  try {
    const trainerPage = await trainer.newPage();
    await registerAndSignIn(trainerPage, trainerEmail, 'Trener testowy', 'SCHOOL_ADMIN');
    const { school, training } = await createSchoolTraining(
      trainer,
      suffix,
      `Spacer szkolny ${suffix}`,
    );
    await registerAndSignIn(page, `guardian-${suffix}@example.invalid`, 'Opiekun testowy', 'USER');
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('/my-dogs');
    await page.getByRole('button', { name: 'Dodaj pierwszego psa', exact: true }).click();
    const newDog = page.getByRole('dialog', { name: 'Nowy pies' });
    const nameInput = newDog.getByRole('textbox', { name: /Imię/ });
    const saveDog = newDog.getByRole('button', { name: 'Zapisz', exact: true });
    await nameInput.fill('   ');
    await saveDog.press('Enter');
    await expect(nameInput).toBeFocused();
    await expect(nameInput).toHaveAccessibleDescription('Podaj imię psa.');
    await nameInput.fill(dogName);
    const birthDate = newDog.getByLabel('Data urodzenia');
    const future = new Date();
    future.setUTCDate(future.getUTCDate() + 2);
    await birthDate.fill(future.toISOString().slice(0, 10));
    await saveDog.press('Enter');
    await expect(birthDate).toBeFocused();
    await expect(birthDate).toHaveAccessibleDescription(
      'Data urodzenia nie może przypadać w przyszłości.',
    );
    await birthDate.fill('');
    await newDog.getByLabel('Widoczność').selectOption('PUBLIC');
    await page.route(/\/api\/dogs$/, (route) =>
      route.request().method() === 'POST' ? route.fulfill({ status: 503 }) : route.fallback(),
    );
    await saveDog.press('Enter');
    await expect(newDog.getByRole('alert')).toHaveText('Nie udało się zapisać profilu.');
    await expect(nameInput).toHaveValue(dogName);
    await expect(saveDog).toBeFocused();
    await page.unroute(/\/api\/dogs$/);
    await saveDog.press('Enter');
    const dog = page.locator('.my-dog-card').filter({ hasText: dogName });
    await dog.getByRole('button', { name: 'Edytuj profil' }).click();
    const editDog = page.getByRole('dialog', { name: 'Edytuj profil' });
    const description = 'Figa uczy się spokojnych spacerów.';
    await editDog.getByRole('textbox', { name: /Opis/ }).fill(description);
    await editDog.getByRole('button', { name: 'Zapisz', exact: true }).click();
    await expect(dog.getByText(description)).toBeVisible();
    await page.reload();
    await expect(dog.getByText(description)).toBeVisible();
    await dog.getByRole('button', { name: 'Współopiekunowie' }).click();
    const access = page.getByRole('dialog', { name: `Współopiekunowie: ${dogName}` });
    await access.getByRole('textbox', { name: 'Adres e-mail' }).fill(trainerEmail);
    await access.getByRole('button', { name: 'Wyślij zaproszenie' }).click();
    await expect(access.getByText('Zaproszenie zostało wysłane.')).toBeVisible();

    await trainerPage.goto('/me/access');
    const invitation = trainerPage.locator('.shared-row').filter({ hasText: dogName });
    await invitation.getByRole('button', { name: 'Przyjmij' }).click();
    await expect(trainerPage.getByText('Zaproszenie zostało przyjęte.')).toBeVisible();
    await trainerPage.reload();
    await expect(invitation).toHaveCount(0);
    await trainerPage.goto('/my-dogs');
    const sharedDog = trainerPage.locator('.my-dog-card').filter({ hasText: dogName });
    await expect(sharedDog.getByRole('link', { name: dogName, exact: true })).toBeVisible();
    await expect(sharedDog.getByRole('button', { name: 'Edytuj profil' })).toBeVisible();
    await expect(sharedDog.getByRole('button', { name: 'Współopiekunowie' })).toHaveCount(0);
    await expect(sharedDog.getByRole('button', { name: 'Usuń', exact: true })).toHaveCount(0);

    await trainerPage.goto(`/schools/${school.slug}?tab=news`);
    await trainerPage.getByRole('button', { name: 'Napisz artykuł' }).click();
    const editor = trainerPage.getByRole('dialog', { name: 'Napisz artykuł' });
    await editor.getByRole('textbox', { name: 'Tytuł artykułu' }).fill(articleTitle);
    await editor
      .getByRole('textbox', { name: 'Treść artykułu' })
      .fill('Jak ćwiczyć spokojny spacer z psem.');
    await editor.getByRole('button', { name: 'Opublikuj artykuł' }).click();
    await expect(trainerPage.getByRole('link', { name: articleTitle })).toBeVisible();
    await trainerPage.reload();
    await expect(trainerPage.getByRole('link', { name: articleTitle })).toBeVisible();

    await page.goto(`/schools/${school.slug}`);
    await page.getByRole('button', { name: 'Subskrybuj szkołę' }).click();
    const subscribed = page.getByRole('button', { name: 'Anuluj subskrypcję' });
    await expect(subscribed).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await expect(subscribed).toHaveAttribute('aria-pressed', 'true');
    await page.goto('/me/subscriptions');
    await expect(page.getByRole('link', { name: `Szkoła testowa ${suffix}` })).toBeVisible();
    await page.goto('/community');
    const article = page
      .locator('.community-article-card')
      .getByRole('link', { name: articleTitle });
    await expect(page.locator('.community-training-card')).toHaveCount(0);
    await expect(article).toBeVisible();

    const composer = page.locator('#nowa-historia');
    await composer.locator('summary').first().click();
    await composer.getByLabel('Wybierz psa').selectOption({ label: dogName });
    await composer.getByRole('textbox', { name: 'Treść aktualności' }).fill(postText);
    await composer.getByRole('button', { name: 'Opublikuj', exact: true }).click();
    await expect(page.getByText(postText, { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText(postText, { exact: true })).toBeVisible();
    await expect(page.locator('.community-training-card')).toHaveCount(0);
    await expect(article).toBeVisible();

    await article.click();
    const saveArticle = page.getByRole('button', { name: 'Zapisz', exact: true });
    const [saved] = await Promise.all([
      page.waitForResponse(
        (response) =>
          /\/api\/favorites\/article\/\d+$/.test(response.url()) &&
          response.request().method() === 'PUT',
      ),
      saveArticle.click(),
    ]);
    expect(saved.ok(), `Saving the article returned HTTP ${saved.status()}`).toBe(true);
    await page.goto('/saved');
    await page.getByRole('group', { name: 'Rodzaj ulubionych' }).getByText('Artykuły').click();
    await expect(page.getByRole('heading', { name: articleTitle })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: articleTitle })).toBeVisible();
    const [removed] = await Promise.all([
      page.waitForResponse(
        (response) =>
          /\/api\/favorites\/article\/\d+$/.test(response.url()) &&
          response.request().method() === 'DELETE',
      ),
      page.getByRole('button', { name: `Usuń z ulubionych: ${articleTitle}` }).click(),
    ]);
    expect(removed.ok(), `Removing the article returned HTTP ${removed.status()}`).toBe(true);
    await page.reload();
    await expect(page.getByText('Nie masz jeszcze ulubionych.', { exact: true })).toBeVisible();

    await trainerPage.goto('/community');
    const story = trainerPage.locator('.community-post').filter({ hasText: postText });
    const comments = story.getByRole('button', { name: '0 komentarzy', exact: true });
    await expect(comments).toBeVisible();
    await comments.click();
    const comment = 'Dobry pomysł na wspólny spacer!';
    await story.getByRole('textbox', { name: 'Treść komentarza' }).fill(comment);
    await story.getByRole('button', { name: 'Wyślij', exact: true }).click();
    await expect(story.getByText(comment)).toBeVisible();
    const reaction = story.getByRole('button', { name: 'Zareaguj sercem' });
    await reaction.click();
    await expect(reaction).toHaveAttribute('aria-pressed', 'true');
    await trainerPage.reload();
    await expect(reaction).toHaveAttribute('aria-pressed', 'true');
    await story.getByRole('button', { name: /1 komentarz/ }).click();
    await expect(story.getByText(comment)).toBeVisible();
  } finally {
    await trainer.close();
  }
});
