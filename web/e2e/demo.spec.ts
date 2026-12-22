import { expect, test } from '@playwright/test';

const password = 'BarklyDemo2026!';

test('keyboard users can skip navigation to the main content', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Przejdź do treści' });
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main-content')).toBeFocused();
});

test('unknown links show a helpful not found page with a way back', async ({ page }) => {
  await page.goto('/this-page-does-not-exist');
  await expect(page.getByRole('heading', { name: 'Tej strony tu nie ma.' })).toBeVisible();
  await page.getByRole('link', { name: 'Wróć na stronę główną' }).click();
  await expect(page).toHaveURL('/');
});

async function login(page: import('@playwright/test').Page, email: string) {
  await page.goto('/account');
  await page.locator('#loginEmail').fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: 'Zaloguj się', exact: true }).first().click();
  await expect(page).not.toHaveURL(/\/account/);
}

test('public catalog presents the demo schools and upcoming activities', async ({ page }) => {
  await page.goto('/schools');
  await expect(page.getByRole('heading', { name: 'Demo · Psia Przystań' })).toBeVisible();
  const schoolSearch = page.getByRole('searchbox', { name: 'Szukaj szkoły, trenera lub zajęć' });
  await schoolSearch.fill('Psia Przystań');
  await schoolSearch.press('Enter');
  await expect(page.getByRole('heading', { name: 'Demo · Psia Przystań' })).toBeVisible();
  await page.goto('/trainings');
  await expect(page.getByRole('heading', { name: 'Demo · Spokojny spacer' }).first()).toBeVisible();
  await expect(page.locator('.training-entry-past')).toHaveCount(0);
  await expect(page.locator('.training-location').first()).not.toBeEmpty();
  await page.setViewportSize({ width: 360, height: 780 });
  const upcoming = page.locator('.training-results-heading');
  await expect(upcoming.getByRole('heading', { name: 'Nadchodzące zajęcia' })).toBeVisible();
  await upcoming.getByRole('link', { name: 'Otwórz kalendarz' }).click();
  await expect(page).toHaveURL(/\/account\?returnUrl=/);
});

test('catalog searches survive detail navigation on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/schools');
  const schoolQuery = page.getByRole('searchbox', { name: 'Szukaj szkoły, trenera lub zajęć' });
  const city = page
    .getByRole('region', { name: 'Wyniki szkół' })
    .getByRole('searchbox', { name: 'Miasto lub okolica' });
  await schoolQuery.fill('Psia Przystań');
  await city.fill('Warszawa');
  await city.press('Enter');
  await expect(page).toHaveURL(/miasto=Warszawa/);
  await page.getByRole('link', { name: 'Demo · Psia Przystań', exact: true }).click();
  await page.getByRole('link', { name: /Wróć do szkół/ }).click();
  await expect(schoolQuery).toHaveValue('Psia Przystań');
  await expect(city).toHaveValue('Warszawa');
  await expect(page.getByRole('heading', { name: 'Demo · Psia Przystań' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Demo · Psia Przystań', exact: true })).toBeFocused();
  const schoolCard = page.locator('.catalog-entry').filter({ hasText: 'Demo · Psia Przystań' });
  expect(
    await schoolCard.evaluate((card) => {
      const photo = card.querySelector('.catalog-visual')!.getBoundingClientRect();
      const title = card.querySelector('h2')!.getBoundingClientRect();
      return photo.right < title.left && photo.top < title.bottom;
    }),
  ).toBe(true);

  const schoolLink = schoolCard.getByRole('link', { name: 'Demo · Psia Przystań', exact: true });
  await schoolLink.press('Enter');
  await expect(page.getByRole('heading', { name: 'Demo · Psia Przystań', level: 1 })).toBeVisible();
  await page.goBack();
  await expect(schoolLink).toBeFocused();

  await page.goto('/trainings');
  const trainingQuery = page.getByRole('searchbox', {
    name: 'Szukaj treningu, prowadzącego lub miejsca',
  });
  const allDates = page.getByRole('button', { name: 'Wszystkie terminy', exact: true });
  const filters = page.getByRole('button', { name: 'Filtry zajęć' });
  await expect(filters).toHaveAttribute('aria-expanded', 'false');
  await filters.click();
  await trainingQuery.fill('Spokojny spacer');
  await allDates.click();
  await expect(page).toHaveURL(/terminy=wszystkie/);
  const training = page
    .getByRole('link', { name: 'Szczegóły treningu: Demo · Spokojny spacer' })
    .first();
  await training.click();
  await expect(page).toHaveURL(/\/trainings\/\d+\?from=trainings/);
  await page.goBack();
  await expect(trainingQuery).toHaveValue('Spokojny spacer');
  await filters.click();
  await expect(allDates).toHaveAttribute('aria-pressed', 'true');
  await training.click();
  await page.getByRole('link', { name: /Wróć do zajęć i szkół/ }).click();
  await expect(trainingQuery).toHaveValue('Spokojny spacer');
  await filters.click();
  await expect(allDates).toHaveAttribute('aria-pressed', 'true');
});

test('mobile start opens the registration form and shows school search on entry', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('link', { name: 'Zarejestruj się', exact: true }).press('Enter');
  await expect(page).toHaveURL('/account?mode=register');
  await expect(page.locator('#register-title')).toBeFocused();
  await expect(page.locator('#registerEmail')).toBeInViewport();
  await page.keyboard.press('Tab');
  await expect(page.locator('#registerName')).toBeFocused();
  await page.locator('header').getByRole('link', { name: 'Zaloguj', exact: true }).click();
  await expect(page.locator('#login-title')).toBeInViewport();

  await page.goto('/');
  const schools = page.getByRole('link', { name: 'Znajdź szkołę', exact: true });
  await expect(schools).toBeInViewport();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await schools.click();
  await expect(page).toHaveURL('/schools');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(
    page.getByRole('searchbox', { name: 'Szukaj szkoły, trenera lub zajęć' }),
  ).toBeInViewport();
});

test('returning from a school restores a result from a later page', async ({ page }) => {
  const firstSchool = { id: 501, slug: 'pierwsza-szkola', name: 'Pierwsza szkoła', images: [] };
  const secondSchool = { id: 502, slug: 'druga-szkola', name: 'Druga szkoła', images: [] };
  await page.route('**/api/query/schools?*', (route) => {
    const pageIndex = Number(new URL(route.request().url()).searchParams.get('page'));
    return route.fulfill({
      json: {
        items: [pageIndex === 0 ? firstSchool : secondSchool],
        page: pageIndex,
        totalPages: 2,
        totalItems: 21,
      },
    });
  });
  await page.route('**/api/schools/druga-szkola', (route) => route.fulfill({ json: secondSchool }));

  await page.goto('/schools?q=szkoła');
  await page.getByRole('button', { name: 'Pokaż więcej szkół' }).press('Enter');
  const school = page.getByRole('link', { name: secondSchool.name, exact: true });
  await school.press('Enter');
  await page.getByRole('link', { name: /Wróć do szkół/ }).press('Enter');
  await expect(
    page.getByRole('searchbox', { name: 'Szukaj szkoły, trenera lub zajęć' }),
  ).toHaveValue('szkoła');
  await expect(school).toBeFocused();
  await expect(school).toBeInViewport();
});

test('clearing a catalog search with Enter returns focus to the same field', async ({ page }) => {
  for (const width of [360, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/schools');
    const school = page.getByRole('searchbox', { name: 'Szukaj szkoły, trenera lub zajęć' });
    const city = page.getByRole('searchbox', { name: 'Miasto lub okolica' }).first();
    await school.fill('Psia Przystań');
    await city.fill('Warszawa');
    await page.getByRole('button', { name: 'Wyczyść wyszukiwanie szkół' }).press('Enter');
    await expect(school).toBeFocused();
    await expect(school).toHaveValue('');
    await expect(city).toHaveValue('Warszawa');
    await page.getByRole('button', { name: 'Wyczyść miasto' }).press('Enter');
    await expect(city).toBeFocused();
    await expect(city).toHaveValue('');

    await page.goto('/trainings');
    const training = page.getByRole('searchbox', {
      name: 'Szukaj treningu, prowadzącego lub miejsca',
    });
    await training.fill('Spacer');
    await page.getByRole('button', { name: 'Wyczyść wyszukiwanie treningów' }).press('Enter');
    await expect(training).toBeFocused();
    await expect(training).toHaveValue('');

    await page.goto('/news');
    const article = page.getByRole('searchbox', { name: 'Szukaj artykułu' });
    await article.fill('Spacer');
    await page.getByRole('button', { name: 'Wyczyść wyszukiwanie artykułów' }).press('Enter');
    await expect(article).toBeFocused();
    await expect(article).toHaveValue('');
  }
});

test('dog catalog can filter by age and clear the filters', async ({ page }) => {
  await page.goto('/dogs');
  const age = page.getByRole('combobox', { name: 'Wiek', exact: true });
  await expect(age).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Warto przeczytać' })).toBeVisible();
  await expect(page.locator('.dogs-article').first()).toBeVisible();
  await age.selectOption('eight-plus');
  await expect(page.getByText('Wyniki obejmują psy z uzupełnioną datą urodzenia.')).toBeVisible();
  await page.getByRole('button', { name: 'Wyczyść filtry' }).click();
  await expect(age).toHaveValue('all');
});

test('account shortcuts keep the return address and entered details', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const accountUrl = '/account?returnUrl=%2Fme%2Fcalendar';
  await page.goto(accountUrl);
  await expect(page.locator('html')).toHaveAttribute('lang', 'pl');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Przejdź do treści' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`${accountUrl}#main-content`);
  await expect(page.locator('#main-content')).toBeFocused();

  const loginEmail = page.locator('#loginEmail');
  await loginEmail.fill('opiekun@demo.barkly.invalid');
  await page.getByRole('link', { name: 'Załóż konto', exact: true }).press('Enter');
  await expect(page).toHaveURL(`${accountUrl}#register-title`);
  await expect(page.locator('#register-title')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('#registerName')).toBeFocused();
  await page.getByRole('link', { name: 'Zaloguj się', exact: true }).press('Enter');
  await expect(page).toHaveURL(`${accountUrl}#login-title`);
  await expect(page.locator('#login-title')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(loginEmail).toBeFocused();
  await expect(loginEmail).toHaveValue('opiekun@demo.barkly.invalid');
});

test('registration checks the repeated password and allows the user to reveal it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/account?mode=register');
  const submit = page.getByRole('button', { name: 'Załóż konto', exact: true });
  const name = page.locator('#registerName');
  await submit.press('Enter');
  await expect(name).toBeFocused();
  await expect(name).toHaveAccessibleDescription('Nazwa musi mieć co najmniej 2 znaki.');
  await page.locator('#registerName').fill('Anna');
  await page.locator('#registerEmail').fill('anna@example.invalid');
  await page.locator('#registerPassword').fill('pierwsze-haslo');
  await page.locator('#registerPasswordConfirmation').fill('inne-haslo');
  await page.locator('#registerPassword + button').click();
  await expect(page.locator('#registerPassword')).toHaveAttribute('type', 'text');
  await submit.press('Enter');
  await expect(page.getByRole('alert')).toContainText('Hasła nie są takie same');
  const confirmation = page.locator('#registerPasswordConfirmation');
  await expect(confirmation).toBeFocused();
  await expect(confirmation).toHaveAttribute('aria-invalid', 'true');
  await expect(confirmation).toHaveAccessibleDescription('Hasła nie są takie same.');
  await confirmation.fill('pierwsze-haslo');
  await expect(confirmation).toHaveAttribute('aria-invalid', 'false');
  await expect(page.getByRole('alert')).toHaveCount(0);

  await page.route('**/api/auth/register', (route) => route.fulfill({ status: 409 }));
  await submit.press('Enter');
  const email = page.locator('#registerEmail');
  await expect(email).toBeFocused();
  await expect(email).toHaveAccessibleDescription('Ten adres e-mail jest już używany.');
  await expect(email).toHaveValue('anna@example.invalid');
  await expect(confirmation).toHaveValue('pierwsze-haslo');
  await expect(page).toHaveURL(/\/account/);
});

test('mobile login identifies invalid fields and preserves keyboard focus on retry', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  let attempts = 0;
  let failFirstAttempt!: () => void;
  const waitForFailure = new Promise<void>((resolve) => {
    failFirstAttempt = resolve;
  });
  await page.route('**/api/auth/login', async (route) => {
    if (++attempts === 1) {
      await waitForFailure;
      await route.fulfill({ status: 503 });
      return;
    }
    await route.continue();
  });
  await page.goto('/account?returnUrl=%2Fme%2Fcalendar');
  const submit = page.getByRole('button', { name: 'Zaloguj się', exact: true });
  const email = page.locator('#loginEmail');
  const passwordInput = page.locator('#password');
  await submit.press('Enter');
  await expect(email).toBeFocused();
  await expect(email).toHaveAccessibleDescription('Podaj adres e-mail.');
  await email.fill('opiekun@demo.barkly.invalid');
  await email.press('Enter');
  await expect(passwordInput).toBeFocused();
  await expect(passwordInput).toHaveAccessibleDescription('Podaj hasło.');
  await passwordInput.fill(password);
  await submit.press('Enter');
  const busy = page.getByRole('button', { name: 'Logowanie…' });
  await expect(busy).toBeFocused();
  await expect(busy).toBeDisabled();
  await page.keyboard.press('Enter');
  failFirstAttempt();
  await expect(page.getByRole('alert')).toContainText('Nie udało się zalogować');
  await expect(submit).toBeFocused();
  await expect(email).toHaveValue('opiekun@demo.barkly.invalid');
  await expect(passwordInput).toHaveValue(password);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/me/calendar');
  expect(attempts).toBe(2);
});

test('demo guardian sees dogs, stories and upcoming bookings', async ({ page }) => {
  await login(page, 'opiekun@demo.barkly.invalid');
  await page.goto('/my-dogs');
  await expect(page.getByRole('link', { name: 'Figa Demo', exact: true })).toBeVisible();
  await page.goto('/me/calendar');
  await expect(page.getByText('Figa Demo').first()).toBeVisible();
  await page.getByRole('button', { name: 'Miesiąc', exact: true }).click();
  const selectedDate = page.locator('.calendar-day.selected .calendar-date-button');
  await selectedDate.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.week-days button.selected')).toBeFocused();
  const calendarSummary = page.getByRole('complementary', { name: 'Podsumowanie kalendarza' });
  await expect(
    calendarSummary.getByRole('heading', { name: 'Nadchodzące rezerwacje' }),
  ).toBeVisible();
  const upcomingBooking = calendarSummary
    .getByRole('link', {
      name: /Spokojny spacer.*(?:Figa|Milo|Luna) Demo/,
    })
    .first();
  await expect(upcomingBooking).toBeVisible();
  const calendarUrl = page.url();
  await upcomingBooking.click();
  await page.getByRole('link', { name: /Wróć do kalendarza/ }).click();
  await expect(page).toHaveURL(calendarUrl);
  await page.goto('/community');
  await expect(page.getByText(/Demo: Figa Demo odkrywa dziś nową trasę/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Wszystkie artykuły' })).toBeVisible();
  const story = page
    .locator('article')
    .filter({ hasText: 'Demo: Figa Demo odkrywa dziś nową trasę' });
  await story.getByRole('button', { name: /komentarz/ }).click();
  await expect(story.getByText('Demo: Świetny pomysł na wspólny czas! 🐾')).toBeVisible();
});

test('a guardian can retry posting and commenting in the mobile community', async ({ page }) => {
  await login(page, 'opiekun@demo.barkly.invalid');
  await page.setViewportSize({ width: 360, height: 780 });
  let submissions = 0;
  let comments = 0;
  const post = {
    id: 7004,
    dogId: 1,
    dogName: 'Figa Demo',
    ownerDisplayName: 'Ania Demo',
    content: `Testowy spacer z Figą. https://example.invalid/${'trasa'.repeat(50)}`,
    hasImage: false,
    publishedAt: new Date().toISOString(),
    reactions: [],
    myReaction: null,
    commentCount: 0,
    mine: true,
  };
  await page.route('**/api/dog-posts', (route) => {
    expect(route.request().method()).toBe('POST');
    expect(route.request().postData()).toContain(post.content);
    return ++submissions === 1 ? route.fulfill({ status: 503 }) : route.fulfill({ json: post });
  });
  await page.route('**/api/dog-posts/7004/comments', (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: [] });
    expect(route.request().postDataJSON()).toEqual({ content: 'Świetna trasa!' });
    return ++comments === 1
      ? route.fulfill({ status: 503 })
      : route.fulfill({
          json: {
            id: 7005,
            content: 'Świetna trasa!',
            authorDisplayName: 'Ania Demo',
            publishedAt: new Date().toISOString(),
            mine: true,
          },
        });
  });
  await page.route('**/api/dog-posts/7004/reaction', (route) => {
    expect(route.request().method()).toBe('PUT');
    expect(route.request().postDataJSON()).toEqual({ reactionType: 'HEART' });
    return route.fulfill({
      json: {
        ...post,
        commentCount: 1,
        reactions: [{ reactionType: 'HEART', count: 1 }],
        myReaction: 'HEART',
      },
    });
  });

  await page.goto('/community');
  const composer = page.locator('#nowa-historia');
  await composer.locator('summary').first().click();
  await composer.getByLabel('Wybierz psa').selectOption({ label: 'Figa Demo' });
  const body = composer.getByRole('textbox', { name: 'Treść aktualności' });
  await body.fill(post.content);
  const publish = composer.getByRole('button', { name: 'Opublikuj', exact: true });
  await publish.click();
  await expect(composer.getByRole('alert')).toContainText('Nie udało się opublikować');
  await expect(body).toHaveValue(post.content);
  await publish.click();
  await expect(page.getByText('Twoja publikacja pojawiła się w społeczności.')).toBeVisible();
  await expect(body).toHaveValue('');

  const story = page.locator('#post-7004');
  const storyText = story.getByText(post.content, { exact: true });
  await expect(storyText).toBeVisible();
  expect(await storyText.evaluate((text) => text.scrollWidth <= text.clientWidth)).toBe(true);
  await story.getByRole('button', { name: /0 komentarzy/ }).click();
  const comment = story.getByRole('textbox', { name: 'Treść komentarza' });
  await comment.fill('Świetna trasa!');
  const send = story.getByRole('button', { name: 'Wyślij', exact: true });
  await send.click();
  await expect(story.getByRole('alert')).toContainText('Nie udało się dodać komentarza');
  await expect(comment).toHaveValue('Świetna trasa!');
  await send.click();
  await expect(story.getByText('Świetna trasa!', { exact: true })).toBeVisible();
  await expect(story.getByRole('alert')).toHaveCount(0);
  await expect(comment).toHaveValue('');
  const reaction = story.getByRole('button', { name: 'Zareaguj sercem' });
  await reaction.click();
  await expect(reaction).toHaveAttribute('aria-pressed', 'true');
  expect([submissions, comments]).toEqual([2, 2]);
});

test('a school subscription is listed and can be cancelled after a retry', async ({ page }) => {
  await login(page, 'opiekun@demo.barkly.invalid');
  let subscribed = false;
  let schoolId = 0;
  let listRequests = 0;
  await page.route(/\/api\/my\/school-subscriptions\/\d+$/, (route) => {
    schoolId = Number(route.request().url().split('/').pop());
    if (route.request().method() === 'GET') return route.fulfill({ json: subscribed });
    subscribed = route.request().method() === 'PUT';
    return route.fulfill({ status: 204 });
  });
  await page.route('**/api/my/school-subscriptions', (route) => {
    if (++listRequests === 1) return route.fulfill({ status: 503 });
    return route.fulfill({
      json: subscribed
        ? [
            {
              id: schoolId,
              name: 'Demo · Psia Przystań',
              slug: 'demo',
              address: 'Warszawa',
              images: [],
            },
          ]
        : [],
    });
  });
  await page.goto('/schools');
  await page.getByRole('link', { name: 'Demo · Psia Przystań', exact: true }).click();
  await page.getByRole('button', { name: 'Subskrybuj szkołę' }).click();
  await expect(page.getByRole('button', { name: 'Anuluj subskrypcję' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.goto('/me/subscriptions');
  await page.getByRole('button', { name: 'Spróbuj ponownie' }).click();
  await expect(page.getByRole('link', { name: 'Demo · Psia Przystań' })).toBeVisible();
  await page
    .getByRole('button', { name: 'Anuluj subskrypcję szkoły Demo · Psia Przystań' })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Nie subskrybujesz jeszcze żadnej szkoły' }),
  ).toBeVisible();
  await page.goto('/community');
  await expect(page.locator('.community-training-card')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Ostatnie artykuły' })).toBeVisible();
});

test('a guest can log in to read community posts from the welcome page', async ({ page }) => {
  await page.goto('/');
  const community = page.locator('header').getByRole('link', { name: 'Społeczność', exact: true });
  await expect(community).toHaveAttribute('href', '/community');
  await expect(community).not.toHaveAttribute('aria-current', 'page');
  await page.getByRole('link', { name: 'Zaloguj się, by czytać wpisy' }).click();
  await expect(page).toHaveURL('/account?returnUrl=%2Fcommunity');
  await page.locator('#loginEmail').fill('opiekun@demo.barkly.invalid');
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: 'Zaloguj się', exact: true }).first().click();
  await expect(page).toHaveURL(/\/community$/);
  await expect(page.getByRole('link', { name: 'Wszystkie artykuły' })).toBeVisible();
});

test('a guest can log in from a dog profile and return to it', async ({ page }) => {
  await page.goto('/dogs');
  await page.getByRole('link').filter({ hasText: 'Figa Demo' }).first().click();
  await expect(page).toHaveURL(/\/dogs\/\d+$/);
  await expect(page.getByRole('link', { name: '← Poznaj psy' })).toBeVisible();
  const profileUrl = page.url();
  await page.getByRole('link', { name: 'Zaloguj się', exact: false }).last().click();
  await page.locator('#loginEmail').fill('opiekun@demo.barkly.invalid');
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: 'Zaloguj się', exact: true }).first().click();
  await expect(page).toHaveURL(profileUrl);
  await expect(page.getByRole('heading', { name: 'Publikacje o Figa Demo' })).toBeVisible();
});

test('a saved story opens at the linked post inside the community layout', async ({ page }) => {
  await login(page, 'opiekun@demo.barkly.invalid');
  await page.goto('/me');
  const story = page.locator('.me-story').first();
  await expect(story).toBeVisible();
  const href = await story.getAttribute('href');
  const fragment = href?.split('#')[1];
  expect(fragment).toBeTruthy();
  await story.click();
  await expect(page).toHaveURL(/\/community#post-/);
  await expect(page.locator(`[id="${fragment}"]`)).toBeInViewport();
  await expect(page.getByRole('link', { name: 'Wszystkie artykuły' })).toBeVisible();
});

test('the guardian has a dedicated saved items page', async ({ page }) => {
  await login(page, 'opiekun@demo.barkly.invalid');
  await page.goto('/saved');
  await expect(page.getByRole('heading', { name: 'Zapisane', exact: true })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Rodzaj ulubionych' })).toBeVisible();
  await expect(
    page.getByRole('complementary', { name: 'Na skróty' }).getByRole('link', { name: 'Ulubione' }),
  ).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { name: 'Figa Demo' })).toHaveCount(0);
});

test('saved categories and subsequent pages can retry independently on mobile', async ({
  page,
}) => {
  await login(page, 'opiekun@demo.barkly.invalid');
  await page.setViewportSize({ width: 360, height: 780 });
  await page.route('**/api/favorites', (route) =>
    route.fulfill({
      json: [
        { type: 'school', id: 401 },
        { type: 'school', id: 402 },
        { type: 'article', id: 403 },
      ],
    }),
  );
  const schoolPages: number[] = [];
  let articleRequests = 0;
  let trainingRequests = 0;
  await page.route('**/api/query/schools?*', (route) => {
    const url = new URL(route.request().url());
    const pageNumber = Number(url.searchParams.get('page'));
    expect(url.searchParams.get('favoritesOnly')).toBe('true');
    schoolPages.push(pageNumber);
    if (pageNumber === 1 && schoolPages.length === 2) return route.fulfill({ status: 503 });
    const school =
      pageNumber === 0
        ? { id: 401, name: 'Pierwsza zapisana szkoła', slug: 'pierwsza' }
        : { id: 402, name: 'Druga zapisana szkoła', slug: 'druga' };
    return route.fulfill({
      json: { items: [school], page: pageNumber, totalItems: 21 },
    });
  });
  await page.route('**/api/query/news?*', (route) => {
    if (++articleRequests === 1) return route.fulfill({ status: 503 });
    return route.fulfill({
      json: { items: [{ id: 403, title: 'Zapisany poradnik' }], page: 0, totalItems: 1 },
    });
  });
  await page.route('**/api/query/trainings?*', (route) => {
    trainingRequests++;
    return route.fulfill({ json: { items: [], page: 0, totalItems: 0 } });
  });

  await page.goto('/saved');
  const filters = page.getByRole('group', { name: 'Rodzaj ulubionych' });
  const schoolHeading = page.getByRole('heading', { name: 'Pierwsza zapisana szkoła' });
  const articleAlert = page.getByText('Nie udało się pobrać zapisanych artykułów.', {
    exact: true,
  });
  await expect(schoolHeading).toBeVisible();
  await expect(articleAlert).toBeVisible();
  await filters.getByRole('button', { name: 'Artykuły' }).click();
  await expect(page.getByText('Nie masz jeszcze ulubionych w tej kategorii.')).toHaveCount(0);
  await page.getByRole('button', { name: 'Spróbuj ponownie' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Zapisany poradnik' })).toBeVisible();
  expect(schoolPages).toEqual([0]);
  expect(trainingRequests).toBe(1);

  await filters.getByRole('button', { name: 'Wszystkie' }).click();
  await page.getByRole('button', { name: 'Więcej szkół' }).press('Enter');
  const retrySchools = page.getByRole('button', { name: 'Ponów pobieranie szkół' });
  await expect(retrySchools).toBeFocused();
  await expect(retrySchools).toHaveAccessibleDescription(
    'Nie udało się pobrać kolejnych zapisanych szkół.',
  );
  await expect(schoolHeading).toBeVisible();
  await retrySchools.press('Enter');
  await expect(page.getByRole('heading', { name: 'Druga zapisana szkoła' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Zapisany poradnik' })).toBeVisible();
  expect(schoolPages).toEqual([0, 1, 1]);
  expect(articleRequests).toBe(2);
  expect(trainingRequests).toBe(1);

  await filters.getByRole('button', { name: 'Zajęcia' }).click();
  await expect(page.getByText('Nie masz jeszcze ulubionych w tej kategorii.')).toBeVisible();

  let removeAttempts = 0;
  await page.route('**/api/favorites/school/401', (route) => {
    expect(route.request().method()).toBe('DELETE');
    return route.fulfill({ status: ++removeAttempts === 1 ? 503 : 204 });
  });
  const schoolsFilter = filters.getByRole('button', { name: 'Szkoły' });
  await schoolsFilter.press('Enter');
  const remove = page.getByRole('button', { name: 'Usuń z ulubionych: Pierwsza zapisana szkoła' });
  await remove.press('Enter');
  await expect(page.getByRole('alert')).toContainText('Nie udało się zmienić ulubionych');
  await expect(schoolHeading).toBeVisible();
  await expect(schoolsFilter).toBeFocused();
  await remove.press('Enter');
  await expect(schoolHeading).toBeHidden();
  await expect(schoolsFilter).toBeFocused();
  expect(removeAttempts).toBe(2);
});

test('a mobile web user can reach saved items from the More menu', async ({ page }) => {
  await login(page, 'opiekun@demo.barkly.invalid');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/me');
  await page.getByRole('button', { name: 'Więcej' }).click();
  await page.getByRole('link', { name: 'Zapisane', exact: true }).click();
  await expect(page).toHaveURL(/\/saved$/);
  await expect(page.getByRole('heading', { name: 'Zapisane', exact: true })).toBeVisible();
});

test('mobile navigation keeps room for the bottom bar and opens More links', async ({ page }) => {
  await login(page, 'opiekun@demo.barkly.invalid');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Nawigacja mobilna' });
  await expect(nav).toBeVisible();
  await expect(page.locator('header a.mobile-header-link').first()).toBeHidden();
  await expect(nav.getByRole('link', { name: 'Start' })).toHaveAttribute('aria-current', 'page');
  const calendar = nav.getByRole('link', { name: 'Kalendarz', exact: true });
  await expect(calendar).toBeInViewport();
  await calendar.press('Enter');
  await expect(page.getByRole('heading', { name: 'Mój kalendarz treningowy' })).toBeVisible();
  await expect(calendar).toHaveAttribute('aria-current', 'page');
  await nav.getByRole('link', { name: 'Start' }).press('Enter');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  const more = nav.getByRole('button', { name: 'Więcej' });
  const menu = nav.getByRole('group', { name: 'Więcej stron' });
  await more.click();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await expect(more).toBeFocused();
  await more.press('Enter');
  await expect(menu).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(menu.getByRole('link', { name: 'Mój profil', exact: true })).toBeFocused();
  await menu.getByRole('link', { name: 'Zapisane' }).press('Enter');
  await expect(page).toHaveURL(/\/saved$/);
  await expect(page.locator('#main-content')).toBeFocused();
  await more.press('Enter');
  await menu.getByRole('link', { name: 'Zapisane' }).press('Enter');
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await expect(more).toBeFocused();
});

test('the profile menu closes with Escape and restores keyboard focus', async ({ page }) => {
  await login(page, 'opiekun@demo.barkly.invalid');
  const trigger = page.getByRole('button', { name: 'Otwórz menu profilu: Ania Demo' });
  const profileLink = page.locator('#profile-menu').getByRole('link', { name: 'Mój profil' });
  await trigger.click();
  await expect(profileLink).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await expect(trigger).toBeFocused();
  await trigger.press('Enter');
  await expect(profileLink).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(profileLink).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/me');
  await expect(page.locator('#main-content')).toBeFocused();
  await trigger.press('Enter');
  await expect(profileLink).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(profileLink).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await expect(trigger).toBeFocused();
});

test('key signed-in pages fit mobile, tablet and desktop viewports', async ({ page }) => {
  await login(page, 'opiekun@demo.barkly.invalid');
  for (const width of [360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    for (const route of [
      '/trainings',
      '/schools',
      '/dogs',
      '/my-dogs',
      '/me',
      '/me/calendar',
      '/me/notifications',
      '/news',
      '/saved',
    ]) {
      await page.goto(route);
      await expect(page.getByRole('button', { name: /Otwórz menu profilu/ })).toBeVisible();
      await expect(page).toHaveURL(route);
      await expect(
        page.locator('#main-content').getByRole('heading', { level: 1 }).first(),
      ).toBeVisible();
      if (route === '/my-dogs' && width === 390) {
        const cardLayout = await page.locator('.my-dog-card > div:first-child').first();
        await expect(cardLayout).toHaveCSS('flex-direction', 'row');
        await expect(page.locator('.my-dog-card .my-dog-cover').first()).toHaveCSS('width', '88px');
      }
      const viewportFit = await page.evaluate(() => {
        const offenders = [...document.querySelectorAll('body *')]
          .map((element) => {
            const rect = element.getBoundingClientRect();
            return {
              tag: element.tagName.toLowerCase(),
              className: typeof element.className === 'string' ? element.className : '',
              text: element.textContent?.trim().slice(0, 60),
              left: Math.round(rect.left),
              right: Math.round(rect.right),
            };
          })
          .filter((element) => element.right > window.innerWidth + 1 || element.left < -1)
          .slice(0, 8);
        return { fits: document.documentElement.scrollWidth <= window.innerWidth, offenders };
      });
      expect(
        viewportFit.fits,
        `Horizontal overflow on ${route} at ${width}px: ${JSON.stringify(viewportFit.offenders)}`,
      ).toBe(true);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/me');
  const overviewY = await page
    .locator('.me-overview')
    .evaluate((element) => element.getBoundingClientRect().top + window.scrollY);
  const activityY = await page
    .locator('.me-stories')
    .evaluate((element) => element.getBoundingClientRect().top + window.scrollY);
  expect(overviewY).toBeLessThan(activityY);
});

test('key routes expose names for controls and links', async ({ page }) => {
  const anonymousRoutes = ['/', '/dogs', '/schools', '/trainings', '/news', '/account'];
  const authenticatedRoutes = [
    '/community',
    '/my-dogs',
    '/me',
    '/me/calendar',
    '/me/notifications',
    '/saved',
    '/my-school',
    '/school-dashboard',
  ];
  const unnamed: string[] = [];

  for (const route of anonymousRoutes) {
    await page.goto(route);
    unnamed.push(
      ...(await page.locator('body').evaluate(findUnnamedControls)).map(
        (control) => `${route}: ${control}`,
      ),
    );
  }
  await login(page, 'opiekun@demo.barkly.invalid');
  for (const route of authenticatedRoutes) {
    await page.goto(route);
    unnamed.push(
      ...(await page.locator('body').evaluate(findUnnamedControls)).map(
        (control) => `${route}: ${control}`,
      ),
    );
  }

  expect(unnamed, `Controls without an accessible name: ${unnamed.join('; ')}`).toEqual([]);
});

function findUnnamedControls(body: HTMLElement): string[] {
  const hasName = (element: HTMLElement) => {
    const labelledBy = element.getAttribute('aria-labelledby');
    const referencedText = labelledBy
      ?.split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent?.trim() ?? '')
      .join(' ');
    const imageAlt = [...element.querySelectorAll('img')]
      .map((image) => image.alt.trim())
      .join(' ');
    return !!(
      element.getAttribute('aria-label')?.trim() ||
      referencedText?.trim() ||
      element.textContent?.trim() ||
      imageAlt.trim() ||
      element.getAttribute('title')?.trim()
    );
  };

  return [...body.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea')]
    .filter((element) => {
      if (
        element instanceof HTMLInputElement &&
        ['hidden', 'submit', 'button'].includes(element.type)
      )
        return false;
      if (element.matches('input, select, textarea')) {
        const labelText = [...document.querySelectorAll('label')]
          .filter((label) => label.control === element)
          .map((label) => label.innerText.trim())
          .join(' ');
        return !(
          element.getAttribute('aria-label')?.trim() ||
          element.getAttribute('aria-labelledby')?.trim() ||
          labelText
        );
      }
      return !hasName(element);
    })
    .filter((element) => {
      for (
        let ancestor: HTMLElement | null = element;
        ancestor;
        ancestor = ancestor.parentElement
      ) {
        const style = getComputedStyle(ancestor);
        if (ancestor.hidden || style.display === 'none' || style.visibility === 'hidden')
          return false;
        if (ancestor === body) break;
      }
      return true;
    })
    .map(
      (element) =>
        `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ''} ${element.outerHTML.slice(0, 180)}`,
    );
}

test('demo school administrator sees the school dashboard', async ({ page }) => {
  await login(page, 'szkola@demo.barkly.invalid');
  await page.goto('/my-school');
  await expect(page.getByRole('link', { name: 'Demo · Psia Przystań' })).toBeVisible();
  await page
    .locator('.catalog-entry')
    .filter({ hasText: 'Demo · Psia Przystań' })
    .getByRole('link', { name: /Pulpit szkoły/ })
    .click();
  await expect(page.getByRole('heading', { name: 'Nadchodzące zajęcia' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Demo · Psia Przystań' })).toBeVisible();
  await page.getByRole('link', { name: 'Wszystkie zajęcia szkoły' }).click();
  await expect(page.getByRole('button', { name: /^Treningi/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'O szkole', exact: true }).click();
  await expect(page).not.toHaveURL(/tab=trainings/);
  await page.goBack();
  await page.getByRole('link', { name: 'Napisz artykuł' }).click();
  await expect(page.getByRole('dialog', { name: 'Napisz artykuł' })).toBeVisible();
});

test('a school administrator cannot open Barkly user administration', async ({ page }) => {
  await login(page, 'szkola@demo.barkly.invalid');
  await page.goto('/admin/users');
  await expect(page).toHaveURL('/');
  await expect(page.locator('#main-content')).toBeVisible();
});

test('a Barkly administrator can filter users and update access without mutating demo data', async ({
  page,
}) => {
  let managedUser = {
    id: 91,
    email: 'user@example.invalid',
    displayName: 'Użytkownik Testowy',
    role: 'USER',
    active: true,
  };
  let summaryRequests = 0;
  let saveRequests = 0;
  let failFirstSave!: () => void;
  const waitForSaveFailure = new Promise<void>((resolve) => {
    failFirstSave = resolve;
  });
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/api/auth/me') {
      await route.fulfill({
        json: {
          id: 90,
          email: 'admin@example.invalid',
          displayName: 'Administrator Barkly',
          role: 'SUPER_ADMIN',
        },
      });
      return;
    }
    if (url.pathname === '/api/my/notifications/unread-count') {
      await route.fulfill({ json: 0 });
      return;
    }
    if (url.pathname === '/api/favorites' || url.pathname === '/api/my/schools') {
      await route.fulfill({ json: [] });
      return;
    }
    if (!url.pathname.startsWith('/api/admin/users')) {
      await route.continue();
      return;
    }
    if (url.pathname.endsWith('/summary')) {
      if (++summaryRequests === 2) {
        await route.fulfill({ status: 503 });
        return;
      }
      await route.fulfill({
        json: {
          total: 2,
          active: managedUser.active ? 2 : 1,
          inactive: managedUser.active ? 0 : 1,
          schoolAdmins: managedUser.role === 'SCHOOL_ADMIN' ? 1 : 0,
          superAdmins: 1,
        },
      });
      return;
    }
    if (request.method() === 'PUT') {
      if (++saveRequests === 1) {
        await waitForSaveFailure;
        await route.fulfill({ status: 503 });
        return;
      }
      managedUser = { ...managedUser, ...request.postDataJSON() };
      await route.fulfill({ json: managedUser });
      return;
    }
    const matchesStatus =
      !url.searchParams.has('active') ||
      String(managedUser.active) === url.searchParams.get('active');
    await route.fulfill({
      json: {
        items: matchesStatus ? [managedUser] : [],
        page: Number(url.searchParams.get('page') ?? 0),
        size: 20,
        totalItems: matchesStatus ? 1 : 0,
        totalPages: matchesStatus ? 1 : 0,
      },
    });
  });

  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/admin/users');
  await expect(page.getByRole('heading', { name: 'Zarządzanie użytkownikami' })).toBeVisible();
  const summary = page.getByRole('region', { name: 'Podsumowanie kont' });
  const activeCount = summary.locator('.admin-stat-active strong');
  await expect(activeCount).toHaveText('2');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.getByLabel('Status konta').selectOption('active');
  await page.getByRole('button', { name: 'Zastosuj filtry' }).click();
  await expect(page.getByText('Użytkownik Testowy')).toBeVisible();
  await page.getByRole('button', { name: 'Zarządzaj kontem user@example.invalid' }).click();

  const dialog = page.getByRole('dialog', { name: 'Zarządzaj kontem' });
  expect(
    await dialog.evaluate((element) => {
      const { left, right } = element.getBoundingClientRect();
      return left >= 0 && right <= window.innerWidth;
    }),
  ).toBe(true);
  await dialog.getByLabel('Rola').selectOption('SCHOOL_ADMIN');
  await dialog.getByLabel('Konto aktywne').uncheck();
  const save = dialog.getByRole('button', { name: 'Zapisz zmiany' });
  await save.press('Enter');
  const saving = dialog.getByRole('button', { name: 'Zapisywanie…' });
  await expect(saving).toBeFocused();
  await expect(saving).toBeDisabled();
  await page.keyboard.press('Enter');
  failFirstSave();
  await expect(dialog.getByRole('alert')).toHaveText(
    'Nie udało się zapisać zmian. Spróbuj ponownie.',
  );
  await expect(save).toBeFocused();
  await expect(dialog.getByLabel('Rola')).toHaveValue('SCHOOL_ADMIN');
  await expect(dialog.getByLabel('Konto aktywne')).not.toBeChecked();
  await page.keyboard.press('Enter');

  await expect(dialog).not.toBeVisible();
  await expect(page.getByText('Zapisano zmiany konta Użytkownik Testowy.')).toBeVisible();
  await expect(page.getByText('Nie znaleziono użytkowników.')).toBeVisible();
  await expect(page.locator('.admin-count')).toHaveText('0 kont');
  await expect(summary.getByRole('alert')).toHaveText('Nie udało się pobrać podsumowania kont.');
  await expect(summary.getByText('Wyświetlane dane mogą być nieaktualne.')).toBeVisible();
  await expect(activeCount).toHaveText('2');
  await summary.getByRole('button', { name: 'Spróbuj ponownie' }).press('Enter');
  await expect(activeCount).toHaveText('1');
  await expect(summary).toBeFocused();
  await expect(summary.getByRole('alert')).toHaveCount(0);
  await expect(page.getByLabel('Status konta')).toHaveValue('active');
  expect(summaryRequests).toBe(3);
  expect(saveRequests).toBe(2);
  expect(managedUser).toMatchObject({ role: 'SCHOOL_ADMIN', active: false });
});

test('a school administrator can configure a recurring training without publishing it', async ({
  page,
}) => {
  await login(page, 'szkola@demo.barkly.invalid');
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/trainings');
  await page.getByRole('button', { name: /Dodaj trening/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Dodaj trening' });
  await expect(dialog).toBeVisible();
  const scrollY = await page.evaluate(() => window.scrollY);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight > window.scrollY + window.innerHeight + 200,
    ),
  ).toBe(true);
  await page.mouse.move(4, 500);
  await page.mouse.wheel(0, 200);
  // Wait for the default wheel action to take effect.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
  await dialog.hover();
  await page.mouse.wheel(0, 200);
  await expect.poll(() => dialog.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
  expect(
    await dialog.evaluate((element) => {
      const { left, right } = element.getBoundingClientRect();
      return left >= 0 && right <= window.innerWidth;
    }),
  ).toBe(true);
  await dialog.getByLabel('Powtarzanie terminu').selectOption({ label: 'Co 2 tygodnie' });
  const occurrenceCount = dialog.getByLabel('Liczba terminów w cyklu');
  await expect(occurrenceCount).toBeVisible();
  await expect(occurrenceCount).toHaveValue('4');
  await occurrenceCount.fill('1.5');
  await dialog.getByRole('button', { name: 'Dodaj trening', exact: true }).click();
  await expect(dialog.locator('#training-repeat-count-error')).toContainText(
    'całkowitą liczbę od 2 do 52',
  );
  await expect(occurrenceCount).toHaveAttribute('aria-invalid', 'true');
  await occurrenceCount.fill('6');
  await expect(occurrenceCount).toHaveValue('6');
  await dialog.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(dialog).toBeHidden();
  const scrollAfterClose = await page.evaluate(() => window.scrollY);
  await page.mouse.move(4, 500);
  await page.mouse.wheel(0, 200);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(scrollAfterClose);
});

test('a school administrator can choose whether a change or cancellation applies to the series', async ({
  page,
}) => {
  await login(page, 'szkola@demo.barkly.invalid');
  await page.route('**/api/trainings/*', async (route) => {
    const response = await route.fetch();
    const training = await response.json();
    await route.fulfill({
      response,
      body: JSON.stringify({ ...training, seriesId: 'e2e-series' }),
    });
  });
  await page.goto('/school-dashboard');
  const firstTraining = page.locator('.school-activity[href^="/trainings/"]').first();
  await expect(firstTraining).toBeVisible();
  await firstTraining.click();
  await page.getByRole('button', { name: 'Edytuj trening' }).click();

  const editDialog = page.getByRole('dialog', { name: 'Edytuj trening' });
  const editScope = editDialog.getByLabel(/Zakres zmian/);
  await editScope.selectOption({ label: 'Ten i kolejne terminy z cyklu' });
  await expect(editScope).toHaveValue('true');
  await editDialog.getByRole('button', { name: 'Anuluj', exact: true }).click();

  await page.getByRole('button', { name: 'Odwołaj trening' }).click();
  const deleteDialog = page.getByRole('dialog', { name: 'Odwołaj trening' });
  const deleteScope = deleteDialog.getByLabel(/Zakres odwołania/);
  await deleteScope.selectOption({ label: 'Ten i kolejne terminy z cyklu' });
  await expect(deleteScope).toHaveValue('true');
  await deleteDialog.getByRole('button', { name: 'Wróć', exact: true }).click();
});

test('a school administrator can retry confirming a pending training booking', async ({ page }) => {
  await login(page, 'szkola@demo.barkly.invalid');
  let decision: { status?: string } | undefined;
  let attempts = 0;
  const mockedBooking = {
    id: 99002,
    trainingId: 0,
    dogId: null,
    ownerName: 'Ania E2E',
    email: 'ania@example.invalid',
    dogName: 'Figa E2E',
    notes: '',
    createdAt: new Date().toISOString(),
    status: 'PENDING',
  };
  await page.route('**/api/trainings/*/bookings', async (route) => {
    if (route.request().method() !== 'GET') {
      await route.continue();
      return;
    }
    mockedBooking.trainingId = Number(
      route
        .request()
        .url()
        .match(/trainings\/(\d+)/)?.[1],
    );
    await route.fulfill({ json: [mockedBooking] });
  });
  await page.route('**/api/booking/99002/decision', async (route) => {
    decision = route.request().postDataJSON();
    if (++attempts === 1) {
      await route.fulfill({ status: 503 });
      return;
    }
    mockedBooking.status = 'CONFIRMED';
    await route.fulfill({ json: mockedBooking });
  });
  await page.goto('/school-dashboard');
  await page.locator('.school-activity[href^="/trainings/"]').first().click();
  const booking = page.locator('.training-booking').filter({ hasText: 'Ania E2E & Figa E2E' });
  await expect(booking.getByText('Oczekuje na decyzję')).toBeVisible();
  await booking.getByRole('button', { name: 'Potwierdź udział' }).click();
  await expect(page.getByRole('alert')).toContainText('Nie udało się zapisać decyzji');
  await expect(booking.getByText('Oczekuje na decyzję')).toBeVisible();
  await booking.getByRole('button', { name: 'Potwierdź udział' }).click();
  await expect(booking.getByText('Udział potwierdzony')).toBeVisible();
  expect(attempts).toBe(2);
  expect(decision).toEqual({ status: 'CONFIRMED' });
});

test('a demo co-guardian can manage an accessible dog and open shared access', async ({ page }) => {
  await login(page, 'szkola@demo.barkly.invalid');
  await page.goto('/my-dogs');
  await page.getByRole('link', { name: 'Figa Demo', exact: true }).click();
  await page.getByRole('link', { name: /Dodaj publikację/ }).click();
  await expect(page.locator('#nowa-historia')).toHaveAttribute('open', '');
  await expect(page.getByLabel('Wybierz psa')).toHaveValue(/\d+/);
  await expect(page.getByLabel('Wybierz psa').locator('option:checked')).toHaveText('Figa Demo');
  await page.goBack();
  await page.getByRole('link', { name: 'Zarządzaj profilem' }).click();
  const editor = page.getByRole('dialog', { name: 'Edytuj profil' });
  await expect(editor).toBeVisible();
  await expect(editor.getByLabel('Imię')).toHaveValue('Figa Demo');
  await page.keyboard.press('Escape');
  await page.goto('/me/access');
  await expect(page.getByRole('heading', { name: 'Wspólny dostęp', exact: true })).toBeVisible();
});

test('returning to shared access after mobile login shows the heading and focuses the main content', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 540 });
  await page.goto('/account?returnUrl=%2Fme%2Faccess');
  await page.locator('#loginEmail').fill('szkola@demo.barkly.invalid');
  await page.locator('#password').fill(password);
  const submit = page.getByRole('button', { name: 'Zaloguj się', exact: true });
  await submit.evaluate((button) => button.scrollIntoView({ block: 'center' }));
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await submit.press('Enter');

  await expect(page).toHaveURL('/me/access');
  await expect(page.locator('#main-content')).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.getByRole('heading', { name: 'Wspólny dostęp' })).toBeInViewport();
});

test('a guardian can retry accepting an invitation on a narrow screen', async ({ page }) => {
  await login(page, 'opiekun@demo.barkly.invalid');
  await page.setViewportSize({ width: 360, height: 780 });
  let attempts = 0;
  let releaseFirstAttempt!: () => void;
  const firstAttempt = new Promise<void>((resolve) => {
    releaseFirstAttempt = resolve;
  });
  await page.route('**/api/access/invitations', (route) =>
    route.fulfill({
      json: attempts < 2 ? [{ id: 7001, type: 'DOG', resourceName: 'Kora Testowa' }] : [],
    }),
  );
  await page.route('**/api/access/dog-invitations/7001/accept', async (route) => {
    expect(route.request().method()).toBe('POST');
    attempts++;
    if (attempts === 1) {
      await firstAttempt;
      await route.fulfill({ status: 503 });
      return;
    }
    await route.fulfill({ status: 204 });
  });
  await page.goto('/me/access');
  const invitation = page.locator('.shared-row').filter({ hasText: 'Kora Testowa' });
  const accept = invitation.getByRole('button', {
    name: 'Przyjmij zaproszenie do profilu „Kora Testowa”',
  });
  const reject = invitation.getByRole('button', {
    name: 'Odrzuć zaproszenie do profilu „Kora Testowa”',
  });
  for (const button of [accept, reject]) {
    await expect(button).toBeVisible();
    expect(await button.evaluate((element) => element.clientWidth)).toBeGreaterThanOrEqual(88);
  }
  await accept.press('Enter');
  await expect(accept).toBeDisabled();
  await expect(accept).toBeFocused();
  await page.keyboard.press('Enter');
  releaseFirstAttempt();
  await expect(page.getByRole('alert')).toContainText('Nie udało się przyjąć zaproszenia');
  await expect(accept).toBeEnabled();
  await expect(accept).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Zaproszenie zostało przyjęte.')).toBeVisible();
  await expect(invitation).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Twoje zaproszenia' })).toBeFocused();
  expect(attempts).toBe(2);
});

test('a guardian can retry loading members and send an invitation with Enter', async ({ page }) => {
  await login(page, 'opiekun@demo.barkly.invalid');
  await page.setViewportSize({ width: 360, height: 780 });
  let memberLoads = 0;
  let invitationAttempts = 0;
  await page.route(/\/api\/access\/dogs\/\d+$/, (route) => {
    if (route.request().method() === 'POST') {
      expect(route.request().postDataJSON()).toEqual({ email: 'ania@example.com' });
      invitationAttempts++;
      return route.fulfill({ status: invitationAttempts === 1 ? 404 : 201 });
    }
    memberLoads++;
    return memberLoads === 1
      ? route.fulfill({ status: 503 })
      : route.fulfill({
          json: [{ id: 7002, type: 'DOG', inviteeName: 'Ania Testowa', status: 'PENDING' }],
        });
  });

  await page.goto('/me/access');
  const profile = page.getByRole('combobox', { name: 'Profil', exact: true });
  await profile.selectOption({ label: 'Figa Demo' });
  const retry = page.getByRole('button', { name: 'Spróbuj ponownie' });
  await retry.press('Enter');
  await expect(page.getByRole('heading', { name: 'Osoby ze wspólnym dostępem' })).toBeFocused();
  await expect(
    page.getByRole('button', { name: 'Anuluj zaproszenie dla użytkownika Ania Testowa' }),
  ).toBeVisible();

  const email = page.getByLabel('Adres e-mail istniejącego użytkownika');
  await email.fill('ania@example.com');
  await email.press('Enter');
  await expect(email).toHaveAccessibleDescription('Nie znaleziono konta z tym adresem e-mail.');
  await expect(email).toBeFocused();
  await expect(email).toHaveValue('ania@example.com');
  await email.press('Enter');
  await expect(page.getByText('Zaproszenie zostało wysłane w aplikacji.')).toBeVisible();
  expect(invitationAttempts).toBe(2);
});

test('calendar view switches and month dates fit a narrow screen', async ({ page }) => {
  await login(page, 'opiekun@demo.barkly.invalid');
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/me/calendar?view=month');
  const views = page.getByRole('group', { name: 'Wybierz widok kalendarza' });
  const history = views.getByRole('button', { name: 'Historia' });
  await expect(history).toBeVisible();
  expect(await views.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);

  const day = page
    .locator('.calendar-day')
    .filter({ has: page.locator('.calendar-day-markers') })
    .first()
    .getByRole('button', { name: /Pokaż plan na/ });
  await expect(day).toBeVisible();
  expect((await day.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await day.click();
  await expect(page.getByRole('region', { name: 'Kalendarz tygodniowy' })).toBeVisible();
  await expect(page.locator('.week-days button.selected')).toBeFocused();
});

test('calendar errors can be retried repeatedly with the keyboard on mobile', async ({ page }) => {
  await login(page, 'opiekun@demo.barkly.invalid');
  await page.setViewportSize({ width: 360, height: 780 });
  let attempts = 0;
  const secondResponse = Promise.withResolvers<void>();
  await page.route('**/api/my/bookings', async (route) => {
    attempts++;
    if (attempts === 2) await secondResponse.promise;
    await route.fulfill(attempts < 3 ? { status: 503, json: {} } : { json: [] });
  });
  await page.goto('/me/calendar?view=week&date=2030-01-15');

  const error = page.getByRole('alert').filter({ hasText: 'Nie udało się pobrać Twoich zapisów' });
  const retry = page.getByRole('button', { name: 'Spróbuj ponownie' });
  await expect(error).toBeVisible();
  await retry.press('Enter');
  try {
    const loading = page.getByRole('status').filter({ hasText: 'Ładowanie kalendarza' });
    await expect(loading).toBeVisible();
    await expect(page.locator('.calendar-main')).toBeFocused();
    await expect(retry).toBeHidden();
  } finally {
    secondResponse.resolve();
  }
  await expect(error).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(retry).toBeFocused();
  await page.keyboard.press('Enter');

  const week = page.getByRole('region', { name: 'Kalendarz tygodniowy' });
  await expect(week.getByText('Brak zajęć w tym dniu.')).toBeVisible();
  await expect(week.getByRole('heading', { name: 'Plan na 15 stycznia' })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(week.getByRole('button', { name: 'Poprzedni tydzień' })).toBeFocused();
  expect(attempts).toBe(3);
});

test('show all bookings keeps keyboard focus when the calendar summary closes', async ({
  page,
}) => {
  await login(page, 'opiekun@demo.barkly.invalid');
  await page.setViewportSize({ width: 360, height: 780 });
  const longDogName = 'DługieImięPsa'.repeat(6);
  const longTrainingTitle = 'DługaNazwaTreningu'.repeat(6);
  await page.route('**/api/my/bookings', (route) =>
    route.fulfill({
      json: Array.from({ length: 4 }, (_, index) => ({
        bookingId: index + 1,
        trainingId: index + 1,
        dogId: null,
        dogName: longDogName,
        trainingTitle: index === 3 ? longTrainingTitle : `Trening ${index + 1}`,
        trainerName: 'Trener Demo',
        trainingType: 'Spacer',
        startAt: new Date(Date.now() + (index + 1) * 86_400_000).toISOString(),
        status: 'CONFIRMED',
      })),
    }),
  );
  await page.goto('/me/calendar?view=week');
  const summary = page.getByRole('complementary', { name: 'Podsumowanie kalendarza' });
  await summary.getByRole('button', { name: 'Zobacz wszystkie' }).press('Enter');
  await expect(summary).toBeHidden();
  const upcoming = page.getByRole('button', { name: 'Nadchodzące', exact: true });
  await expect(upcoming).toHaveAttribute('aria-pressed', 'true');
  await expect(upcoming).toBeFocused();
  await expect(page.getByRole('heading', { name: longTrainingTitle })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Historia', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  const firstBooking = page.getByRole('link', { name: /Trening 1/ });
  await expect(firstBooking).toBeFocused();
  await expect(firstBooking).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/trainings\/1\?from=calendar.*view=upcoming/);
});

test('a guest returns to the calendar after logging in', async ({ page }) => {
  await page.goto('/me/calendar');
  await expect(page).toHaveURL(/\/account\?returnUrl=/);
  await page.locator('#loginEmail').fill('opiekun@demo.barkly.invalid');
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: 'Zaloguj się', exact: true }).first().click();
  await expect(page).toHaveURL(/\/me\/calendar$/);
  await expect(page.getByRole('heading', { name: 'Mój kalendarz treningowy' })).toBeVisible();
});

test('an expired session returns the user to login with a helpful message', async ({ page }) => {
  await login(page, 'opiekun@demo.barkly.invalid');
  await page.route('**/api/my/dogs', (route) =>
    route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }),
  );
  await page.goto('/my-dogs');

  await expect(page).toHaveURL(/\/account\?sessionExpired=1/);
  await expect(page.getByRole('status')).toContainText('Twoja sesja wygasła');
  await expect(page).toHaveURL(/returnUrl=.*my-dogs/);
});

test('a guest returns to selected training after logging in', async ({ page }) => {
  await page.goto('/trainings?q=Spokojny%20spacer');
  await page
    .getByRole('link', { name: 'Szczegóły treningu: Demo · Spokojny spacer' })
    .first()
    .click();
  await expect(page).toHaveURL(/\/trainings\/\d+\?from=trainings&q=/);
  const trainingUrl = page.url();
  await page.getByRole('link', { name: 'Zaloguj się, aby zapisać psa' }).click();
  await page.locator('#loginEmail').fill('opiekun@demo.barkly.invalid');
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: 'Zaloguj się', exact: true }).first().click();
  await expect(page).toHaveURL(trainingUrl);
  await expect(page.getByRole('button', { name: 'Zapisz psa', exact: true })).toBeVisible();
  await page.getByRole('link', { name: /Wróć do zajęć i szkół/ }).click();
  await expect(
    page.getByRole('searchbox', { name: 'Szukaj treningu, prowadzącego lub miejsca' }),
  ).toHaveValue('Spokojny spacer');
});

test('the guardian can open a dog profile and browse saved schools', async ({ page }) => {
  await login(page, 'opiekun@demo.barkly.invalid');
  await page.goto('/my-dogs');
  await page.getByRole('link', { name: 'Figa Demo', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Figa Demo', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Publikacje o Figa Demo' })).toBeVisible();
  await page.getByRole('link', { name: '← Moje psy' }).click();
  await expect(page).toHaveURL('/my-dogs');
  await page.goto('/schools');
  await page.getByRole('button', { name: 'Ulubione', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Demo · Psia Przystań' })).toBeVisible();
});

test('a photo lightbox keeps keyboard focus and returns it on close', async ({ page }) => {
  await login(page, 'opiekun@demo.barkly.invalid');
  await page.goto('/my-dogs');
  const trigger = page.getByRole('button', { name: 'Powiększ zdjęcie psa Figa Demo' }).first();
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Powiększone zdjęcie' });
  const close = dialog.getByRole('button', { name: 'Zamknij zdjęcie' });
  await expect(close).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('the school article editor keeps a draft after a failed publish and can retry', async ({
  page,
}) => {
  await login(page, 'szkola@demo.barkly.invalid');
  await page.setViewportSize({ width: 360, height: 780 });
  let attempts = 0;
  await page.route(/\/api\/schools\/\d+\/news$/, (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    const draft = route.request().postDataJSON();
    attempts++;
    expect(draft.title).toBe('Testowy artykuł szkoły');
    expect(draft.content).toContain('Spokojne ćwiczenia z psem.');
    if (attempts === 1) return route.fulfill({ status: 503 });
    return route.fulfill({
      json: {
        ...draft,
        id: 7003,
        schoolName: 'Demo · Psia Przystań',
        authorDisplayName: 'Marta Demo',
        publishedAt: '2026-03-01T10:00:00',
      },
    });
  });
  await page.goto('/my-school');
  await page.getByRole('link', { name: 'Demo · Psia Przystań', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Oferta zajęć' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Cennik' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Artykuły', exact: true }).click();
  await page.getByRole('button', { name: 'Napisz artykuł', exact: true }).click();
  const editor = page.getByRole('dialog', { name: 'Napisz artykuł' });
  await editor.getByRole('textbox', { name: 'Tytuł artykułu' }).fill('Testowy artykuł szkoły');
  const body = editor.getByRole('textbox', { name: 'Treść artykułu' });
  await body.fill('Spokojne ćwiczenia z psem.');
  await editor.getByRole('button', { name: 'Podgląd', exact: true }).click();
  const preview = editor.locator('.article-body:not([contenteditable])');
  await expect(preview).toBeVisible();
  await expect(preview).toHaveText('Spokojne ćwiczenia z psem.');
  await editor.getByRole('button', { name: 'Wróć do edycji' }).click();
  const publish = editor.getByRole('button', { name: 'Opublikuj artykuł' });
  await publish.click();
  await expect(editor.getByRole('alert')).toContainText('Nie udało się zapisać artykułu');
  await expect(body).toHaveText('Spokojne ćwiczenia z psem.');
  await publish.click();
  await expect(editor).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Testowy artykuł szkoły' })).toBeVisible();
  expect(attempts).toBe(2);
});

const demoMessageHistory = Array.from({ length: 30 }, (_, index) => ({
  id: 8800 + index,
  message: `Powiadomienie testowe ${index + 1}`,
  createdAt: '2026-03-01T10:00:00',
  link: '/schools',
}));
const archivedMessage = {
  id: 8900,
  message: 'Starsze powiadomienie testowe',
  createdAt: '2026-02-01T10:00:00',
  link: '/schools',
};

test('school notifications keep the draft, retry sending and retry the failed history page', async ({
  page,
}) => {
  await login(page, 'szkola@demo.barkly.invalid');
  await page.setViewportSize({ width: 360, height: 780 });
  let sendAttempts = 0;
  let olderRequests = 0;
  let sentMessage = '';
  let failFirstSend!: () => void;
  const firstSend = new Promise<void>((resolve) => {
    failFirstSend = resolve;
  });
  await page.route(/\/api\/schools\/\d+\/messages(?:\?.*)?$/, async (route) => {
    const request = route.request();
    if (request.method() === 'POST') {
      if (++sendAttempts === 1) {
        await firstSend;
        await route.fulfill({ status: 503 });
      } else {
        sentMessage = request.postDataJSON().message;
        await route.fulfill({ status: 204 });
      }
      return;
    }
    if (new URL(request.url()).searchParams.get('page') === '1') {
      return ++olderRequests === 1
        ? route.fulfill({ status: 503 })
        : route.fulfill({ json: [archivedMessage] });
    }
    const latest = sentMessage ? [{ ...archivedMessage, id: 8999, message: sentMessage }] : [];
    return route.fulfill({ json: [...latest, ...demoMessageHistory].slice(0, 30) });
  });

  await page.goto('/my-school');
  await page.getByRole('link', { name: 'Demo · Psia Przystań', exact: true }).click();
  await page.getByRole('button', { name: 'Powiadomienia', exact: true }).press('Enter');
  const title = page.getByRole('heading', { name: 'Wysłane powiadomienia' });
  await page.getByRole('button', { name: 'Pokaż starsze', exact: true }).press('Enter');
  await expect(page.getByRole('alert')).toHaveText('Nie udało się pobrać historii powiadomień.');
  await expect(page.getByText('Powiadomienie testowe 1', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Spróbuj ponownie' }).press('Enter');
  await expect(page.getByText(archivedMessage.message)).toBeVisible();
  await expect(title).toBeFocused();
  await expect(page.getByText('Powiadomienie testowe 1', { exact: true })).toBeVisible();
  expect(olderRequests).toBe(2);

  const draft = 'Zmiana miejsca: https://example.test/' + 'dlugiadres'.repeat(30);
  const textarea = page.getByRole('textbox', { name: 'Wiadomość do subskrybentów szkoły' });
  await textarea.fill(draft);
  await page.getByRole('button', { name: 'Wyślij powiadomienie' }).press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Wysłać powiadomienie?' });
  const confirm = dialog.getByRole('button', { name: 'Tak, wyślij' });
  const preview = dialog.getByText(draft, { exact: true });
  expect(await preview.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
    true,
  );
  await confirm.press('Enter');
  const sending = dialog.getByRole('button', { name: 'Wysyłanie…' });
  await expect(sending).toBeFocused();
  await expect(sending).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(sending).toBeFocused();
  await page.keyboard.press('Enter');
  failFirstSend();
  await expect(dialog.getByRole('alert')).toContainText('Nie udało się wysłać powiadomienia');
  await expect(preview).toBeVisible();
  await expect(confirm).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(textarea).toBeFocused();
  await expect(textarea).toHaveValue('');
  await expect(page.getByText('Powiadomienie zostało wysłane.', { exact: true })).toBeVisible();
  await expect(page.getByText(draft, { exact: true })).toBeVisible();
  expect(sentMessage).toBe(draft);
  expect(sendAttempts).toBe(2);
});

test('training message history retries the older page without clearing newer messages', async ({
  page,
}) => {
  await login(page, 'szkola@demo.barkly.invalid');
  await page.setViewportSize({ width: 360, height: 780 });
  let olderRequests = 0;
  await page.route(/\/api\/trainings\/\d+\/messages\?.*$/, (route) => {
    if (new URL(route.request().url()).searchParams.get('page') === '1') {
      return ++olderRequests === 1
        ? route.fulfill({ status: 503 })
        : route.fulfill({ json: [archivedMessage] });
    }
    return route.fulfill({ json: demoMessageHistory });
  });
  await page.goto('/school-dashboard');
  await page.locator('.school-activity[href^="/trainings/"]').first().click();
  const history = page.getByRole('region', { name: 'Wiadomości od szkoły' });
  await history.getByRole('button', { name: 'Pokaż starsze wiadomości' }).press('Enter');
  await expect(history.getByRole('alert')).toHaveText('Nie udało się pobrać wiadomości treningu.');
  await expect(history.getByText('Powiadomienie testowe 1', { exact: true })).toBeVisible();
  await history.getByRole('button', { name: 'Spróbuj ponownie' }).press('Enter');
  await expect(history.getByText(archivedMessage.message)).toBeVisible();
  await expect(history.getByText('Powiadomienie testowe 1', { exact: true })).toBeVisible();
  await expect(history.getByRole('heading')).toBeFocused();
  expect(olderRequests).toBe(2);
});

test('a reader can open a demo article and reach its school', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/news');
  await page
    .getByRole('link', { name: 'Demo · Spokojny spacer krok po kroku', exact: true })
    .first()
    .click();
  await expect(
    page.getByRole('heading', { name: 'Demo · Spokojny spacer krok po kroku', level: 1 }),
  ).toBeVisible();
  await expect(page.locator('header a[href="/news"]')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText(/Około \d+ min czytania/).first()).toBeVisible();
  await expect(page.locator('.article-content img').first()).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator('.article-content img')
        .first()
        .evaluate((image) => (image as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  await page.getByRole('link', { name: 'Poznaj szkołę' }).click();
  await expect(page.getByRole('heading', { name: /Demo ·/ }).first()).toBeVisible();
});

test('article pagination can retry the failed page without removing earlier results', async ({
  page,
}) => {
  const requestedPages: number[] = [];
  await page.route('**/api/query/news?*', (route) => {
    const url = new URL(route.request().url());
    const query = url.searchParams.get('query');
    const pageNumber = Number(url.searchParams.get('page'));
    if (query === 'spacer') requestedPages.push(pageNumber);
    if (pageNumber === 1 && requestedPages.filter((number) => number === 1).length === 1)
      return route.fulfill({ status: 503 });
    const article = {
      id: pageNumber + 1,
      title: pageNumber === 0 ? 'Przed spacerem' : 'Po spacerze',
      schoolName: 'Psia Przystań',
      authorDisplayName: 'Marta',
      content: 'Porady dotyczące spaceru.',
      publishedAt: '2026-03-01T10:00:00',
    };
    return route.fulfill({
      json: {
        items: query === 'spacer' ? [article] : [],
        page: pageNumber,
        size: 20,
        totalPages: query === 'spacer' ? 2 : 0,
        totalItems: query === 'spacer' ? 21 : 0,
      },
    });
  });
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/news');
  const search = page.getByRole('searchbox', { name: 'Szukaj artykułu' });
  await search.fill('spacer');
  const first = page.getByRole('link', { name: 'Przed spacerem', exact: true });
  await expect(first).toBeVisible();
  await page.getByRole('button', { name: 'Pokaż więcej artykułów' }).press('Enter');
  await expect(page.getByRole('alert')).toHaveText('Nie udało się pobrać kolejnych artykułów.');
  await expect(first).toBeVisible();
  const retry = page.getByRole('button', { name: 'Spróbuj ponownie' });
  await expect(retry).toBeFocused();
  await retry.press('Enter');
  await expect(page.getByRole('link', { name: 'Po spacerze', exact: true })).toBeFocused();
  await expect(first).toBeVisible();
  await expect(search).toHaveValue('spacer');
  expect(requestedPages).toEqual([0, 1, 1]);
});

test('the school selector keeps its selection and focus after a failed request', async ({
  page,
}) => {
  await login(page, 'szkola@demo.barkly.invalid');
  await page.setViewportSize({ width: 360, height: 780 });
  await page.route('**/api/my/schools', (route) =>
    route.fulfill({
      json: [
        { id: 100, name: 'Pierwsza szkoła', slug: 'pierwsza' },
        { id: 200, name: 'Druga szkoła', slug: 'druga' },
      ],
    }),
  );
  const requestedSchools: (string | null)[] = [];
  await page.route(/\/api\/my\/home(?:\?|$)/, (route) => {
    const schoolId = new URL(route.request().url()).searchParams.get('schoolId');
    requestedSchools.push(schoolId);
    if (schoolId === '200' && requestedSchools.length === 2) return route.fulfill({ status: 503 });
    return route.fulfill({
      json: { managesSchools: true, schoolTrainings: [], recentRegistrations: [] },
    });
  });

  await page.goto('/school-dashboard');
  const selector = page.getByRole('combobox', { name: 'Wybierz szkołę' });
  await selector.focus();
  await selector.selectOption('200');
  await expect(page.getByRole('alert')).toHaveText('Nie udało się pobrać danych szkoły.');
  await expect(selector).toBeFocused();
  await expect(selector).toHaveValue('200');
  await expect(page).toHaveURL(/schoolId=200/);
  await page.getByRole('button', { name: 'Spróbuj ponownie' }).press('Enter');
  await expect(page.getByText('Brak nadchodzących zajęć dla wybranej szkoły.')).toBeVisible();
  await expect(selector).toBeFocused();
  await expect(selector).toHaveValue('200');
  expect(requestedSchools).toEqual([null, '200', '200']);
});

test('profile name editing restores keyboard focus after validation, retry and cancel', async ({
  page,
}) => {
  await login(page, 'opiekun@demo.barkly.invalid');
  await page.setViewportSize({ width: 360, height: 780 });
  const user = await (await page.request.get('/api/auth/me')).json();
  let attempts = 0;
  await page.route('**/api/auth/me', (route) => {
    if (route.request().method() !== 'PATCH') return route.continue();
    attempts++;
    if (attempts === 1) return route.fulfill({ status: 503 });
    return route.fulfill({ json: { ...user, ...route.request().postDataJSON() } });
  });
  await page.goto('/me');

  const edit = page.getByRole('button', { name: 'Edytuj profil' });
  const name = page.getByRole('textbox', { name: 'Nazwa wyświetlana' });
  await edit.press('Enter');
  await expect(name).toBeFocused();
  await name.fill('A');
  await name.press('Enter');
  await expect(name).toBeFocused();
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(name).toHaveAccessibleDescription('Nazwa musi mieć od 2 do 100 znaków.');
  await name.fill('Nowa nazwa testowa');
  await name.press('Enter');
  await expect(name).toBeFocused();
  await expect(name).toHaveAccessibleDescription('Nie udało się zapisać nazwy. Spróbuj ponownie.');
  await expect(name).toHaveValue('Nowa nazwa testowa');
  await name.press('Enter');
  await expect(edit).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Nowa nazwa testowa' })).toBeVisible();
  await edit.press('Enter');
  await expect(name).toBeFocused();
  await page.getByRole('button', { name: 'Anuluj', exact: true }).press('Enter');
  await expect(edit).toBeFocused();
  expect(attempts).toBe(2);
});

test('a guardian can review a booking without submitting it', async ({ page }) => {
  await login(page, 'opiekun@demo.barkly.invalid');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/trainings');
  await page
    .getByRole('link', { name: 'Szczegóły treningu: Demo · Spokojny spacer' })
    .first()
    .click();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    'Training details should fit a mobile viewport',
  ).toBe(true);
  await page.getByRole('button', { name: 'Zapisz psa', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Wybierz psa' });
  await expect(dialog).toBeVisible();
  expect(
    await dialog.evaluate((element) => {
      const { left, right } = element.getBoundingClientRect();
      return left >= 0 && right <= window.innerWidth;
    }),
    'Dog picker should stay within the mobile viewport',
  ).toBe(true);
  await expect(dialog.getByText('Figa Demo')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('a submitted booking awaits trainer approval and offers a calendar shortcut', async ({
  page,
}) => {
  await login(page, 'opiekun@demo.barkly.invalid');
  let submittedBooking: Record<string, unknown> | undefined;
  await page.route('**/api/trainings/*/bookings', async (route) => {
    if (route.request().method() !== 'POST') {
      await route.continue();
      return;
    }
    submittedBooking = route.request().postDataJSON();
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 99001,
        trainingId: Number(
          route
            .request()
            .url()
            .match(/trainings\/(\d+)/)?.[1],
        ),
        dogId: null,
        ...submittedBooking,
        createdAt: new Date().toISOString(),
        status: 'PENDING',
      }),
    });
  });
  await page.goto('/trainings');
  await page
    .getByRole('link', { name: 'Szczegóły treningu: Demo · Spokojny spacer' })
    .first()
    .click();
  await page.getByRole('button', { name: 'Wypełnij formularz' }).click();
  const dialog = page.getByRole('dialog', { name: 'Rezerwacja przez formularz' });
  await dialog.getByLabel('Imię i nazwisko opiekuna').fill('Ania Demo');
  await dialog.getByLabel('Adres e-mail').fill('opiekun@demo.barkly.invalid');
  await dialog.getByLabel('Imię psa').fill('Figa E2E');
  await dialog.getByRole('button', { name: 'Potwierdź zapis' }).click();

  await expect(page.getByRole('status')).toContainText('Trener potwierdzi jego udział');
  expect(submittedBooking).toMatchObject({
    ownerName: 'Ania Demo',
    dogName: 'Figa E2E',
    email: 'opiekun@demo.barkly.invalid',
  });
  const calendarLink = page.getByRole('link', { name: 'Pokaż termin w kalendarzu' });
  await expect(calendarLink).toHaveAttribute('href', /\/me\/calendar\?date=.*view=day/);
});

test('the guardian can inspect booking notifications and reminder settings', async ({ page }) => {
  await login(page, 'opiekun@demo.barkly.invalid');
  await page.goto('/me/notifications');
  await expect(page.getByRole('heading', { name: 'Powiadomienia', exact: true })).toBeVisible();
  await expect(page.getByLabel('Przypominaj mi o treningach')).toBeEnabled();
  await expect(page.locator('.notifications-list li').first()).toBeVisible();
});

test('notification pagination retries the failed page without losing keyboard focus', async ({
  page,
}) => {
  await login(page, 'opiekun@demo.barkly.invalid');
  await page.setViewportSize({ width: 360, height: 780 });
  const firstPage = Array.from({ length: 30 }, (_, index) => notification(index + 1, true));
  const requests: string[] = [];
  const retryResponse = Promise.withResolvers<void>();
  await page.route(/\/api\/my\/notifications\?page=/, async (route) => {
    const pageNumber = new URL(route.request().url()).searchParams.get('page') ?? '';
    requests.push(pageNumber);
    if (requests.length === 2) {
      await route.fulfill({ status: 503, json: {} });
      return;
    }
    if (requests.length === 3) await retryResponse.promise;
    await route.fulfill({ json: pageNumber === '0' ? firstPage : [notification(31, true)] });
  });
  await page.goto('/me/notifications');
  const search = page.getByRole('searchbox', { name: /Szukaj w załadowanych/ });
  await search.fill('Wiadomość');
  await page.getByRole('button', { name: 'Pokaż starsze' }).press('Enter');
  await expect(page.getByRole('alert')).toContainText('Nie udało się pobrać powiadomień');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Spróbuj ponownie' })).toBeFocused();
  await page.keyboard.press('Enter');
  try {
    await expect(
      page.getByRole('status').filter({ hasText: 'Ładowanie powiadomień' }),
    ).toBeVisible();
    await expect(page.locator('.notifications-list')).toBeFocused();
    await expect(page.getByText('Wiadomość 1', { exact: true })).toBeVisible();
  } finally {
    retryResponse.resolve();
  }
  await expect(page.getByText('Wiadomość 31', { exact: true })).toBeVisible();
  await expect(search).toHaveValue('Wiadomość');
  await expect(page.locator('.notification-card')).toHaveCount(31);
  await page.keyboard.press('Tab');
  await expect(search).toBeFocused();
  expect(requests).toEqual(['0', '1', '1']);
});

test('marking a notification read keeps focus after a failed request and retry', async ({
  page,
}) => {
  await login(page, 'opiekun@demo.barkly.invalid');
  await page.setViewportSize({ width: 360, height: 780 });
  await page.route(/\/api\/my\/notifications\?page=/, (route) =>
    route.fulfill({ json: [notification(1), notification(2)] }),
  );
  let attempts = 0;
  await page.route('**/api/my/notifications/*/read', (route) =>
    route.fulfill(++attempts === 1 ? { status: 503, json: {} } : { status: 204 }),
  );
  await page.goto('/me/notifications');
  const first = page.locator('.notification-card').filter({ hasText: 'Wiadomość 1' });
  const mark = first.getByRole('button', { name: 'Oznacz jako przeczytane' });
  await mark.press('Enter');
  await expect(page.getByRole('alert')).toContainText('Nie udało się oznaczyć powiadomienia');
  await expect(mark).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(mark).toBeHidden();
  await expect(first.getByRole('link', { name: 'Zobacz szkołę' })).toBeFocused();

  const unread = page.getByRole('button', { name: 'Nieprzeczytane' });
  await unread.press('Enter');
  await page.getByRole('button', { name: 'Oznacz jako przeczytane', exact: true }).press('Enter');
  await expect(page.getByText('Nie znaleziono pasujących powiadomień.')).toBeVisible();
  await expect(unread).toBeFocused();
  expect(attempts).toBe(3);
});

test('reminder settings can be loaded and saved again with the keyboard', async ({ page }) => {
  await login(page, 'opiekun@demo.barkly.invalid');
  await page.setViewportSize({ width: 360, height: 780 });
  let loads = 0;
  const savedValues: boolean[] = [];
  await page.route('**/api/my/notifications/preferences', (route) => {
    if (route.request().method() === 'GET') {
      return route.fulfill(++loads === 1 ? { status: 503 } : { json: { remindersEnabled: true } });
    }
    const { remindersEnabled } = route.request().postDataJSON();
    savedValues.push(remindersEnabled);
    return route.fulfill(
      savedValues.length === 1 ? { status: 503 } : { json: { remindersEnabled } },
    );
  });
  await page.goto('/me/notifications');
  const settings = page.getByRole('complementary', { name: 'Ustawienia powiadomień' });
  await page.getByRole('link', { name: 'Ustawienia', exact: true }).press('Enter');
  await expect(page).toHaveURL(/\/me\/notifications#notification-settings$/);
  await expect(settings).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(settings.getByRole('button', { name: 'Spróbuj ponownie' })).toBeFocused();
  await page.keyboard.press('Enter');
  const checkbox = settings.getByRole('checkbox', { name: 'Przypominaj mi o treningach' });
  await expect(checkbox).toBeEnabled();
  await expect(checkbox).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(checkbox).toBeFocused();
  await page.keyboard.press('Space');
  await expect(settings.getByRole('alert')).toContainText('Nie udało się zapisać');
  await expect(checkbox).toBeFocused();
  await expect(checkbox).toBeChecked();
  await page.keyboard.press('Space');
  await expect(checkbox).not.toBeChecked();
  await expect(checkbox).toBeFocused();
  expect(savedValues).toEqual([false, false]);
});

test('marking all notifications read preserves focus on failure and success', async ({ page }) => {
  await login(page, 'opiekun@demo.barkly.invalid');
  await page.setViewportSize({ width: 360, height: 780 });
  let attempts = 0;
  let read = false;
  await page.route(/\/api\/my\/notifications\?page=/, (route) =>
    route.fulfill({ json: [notification(1), notification(2)] }),
  );
  await page.route('**/api/my/notifications/unread-count', (route) =>
    route.fulfill({ json: read ? 0 : 2 }),
  );
  await page.route('**/api/my/notifications/read-all', (route) => {
    read = ++attempts > 1;
    return route.fulfill({ status: read ? 204 : 503 });
  });
  await page.goto('/me/notifications');
  const unread = page.getByRole('button', { name: 'Nieprzeczytane' });
  await unread.press('Enter');
  const markAll = page.getByRole('button', { name: 'Oznacz wszystkie jako przeczytane' });
  await expect(markAll).toBeEnabled();
  await markAll.press('Enter');
  await expect(page.getByRole('alert')).toContainText('Nie udało się oznaczyć powiadomień');
  await expect(markAll).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Nie znaleziono pasujących powiadomień.')).toBeVisible();
  await expect(markAll).toBeDisabled();
  await expect(markAll).toBeFocused();
  await page.keyboard.press('Enter');
  expect(attempts).toBe(2);
});

function notification(id: number, read = false) {
  return {
    id,
    type: 'SCHOOL_MESSAGE',
    message: `Wiadomość ${id}`,
    link: '/schools',
    createdAt: '2026-01-01T10:00:00Z',
    read,
  };
}
