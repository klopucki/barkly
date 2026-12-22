import { expect, test } from '@playwright/test';

const emptyPage = { items: [], page: 0, size: 4, totalItems: 0, totalPages: 0 };
const dog = { id: 7, name: 'Figa', images: [] };
const article = {
  id: 11,
  title: 'Pierwszy spacer',
  schoolName: 'Szkoła Barkly',
  schoolSlug: 'szkola-barkly',
  authorDisplayName: 'Ala',
  publishedAt: '2026-12-01T10:00:00Z',
  content: 'Jak zaplanować pierwszy spacer.',
};

test.use({ viewport: { width: 360, height: 800 } });

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    switch (path) {
      case '/api/auth/me':
        return route.fulfill({
          json: { id: 1, email: 'ala@example.test', displayName: 'Ala', role: 'USER' },
        });
      case '/api/my/notifications/unread-count':
        return route.fulfill({ json: 0 });
      case '/api/dog-posts/feed':
        return route.fulfill({ json: { items: [], hasMore: false } });
      case '/api/community/trainings':
      case '/api/query/trainings':
      case '/api/query/schools':
      case '/api/query/news':
        return route.fulfill({ json: emptyPage });
      default:
        return route.fulfill({ json: [] });
    }
  });
});

test('retrying sidebar events preserves the account links and keyboard focus', async ({ page }) => {
  let summaryRequests = 0;
  await page.route('**/api/my/home', (route) => {
    summaryRequests++;
    return route.fulfill({ json: { managesSchools: false, pendingInvitations: 1 } });
  });
  let eventRequests = 0;
  await page.route('**/api/query/trainings?*', (route) => {
    eventRequests++;
    return eventRequests === 1
      ? route.fulfill({ status: 503 })
      : route.fulfill({ json: emptyPage });
  });

  await page.goto('/');
  const sidebar = page.getByRole('complementary', { name: 'Odkrywaj zajęcia i szkoły' });
  const invitations = sidebar.getByRole('link', { name: /Zaproszenia do współpracy/ });
  await expect(invitations).toBeVisible();
  await expect(sidebar.getByRole('alert')).toHaveText('Nie udało się pobrać zajęć.');
  await sidebar.getByRole('button', { name: 'Spróbuj ponownie' }).press('Enter');
  await expect(sidebar.getByText('Nie ma jeszcze nadchodzących wydarzeń.')).toBeVisible();
  await expect(sidebar.getByRole('heading', { name: 'Nadchodzące wydarzenia' })).toBeFocused();
  await expect(invitations).toBeVisible();
  expect(summaryRequests).toBe(1);
  expect(eventRequests).toBe(2);
});

test('profile sections retry independently and move keyboard focus to their headings', async ({
  page,
}) => {
  let dogsRequests = 0;
  let bookingsRequests = 0;
  let storyRequests = 0;
  await page.route('**/api/my/dogs', (route) =>
    ++dogsRequests === 1 ? route.fulfill({ status: 503 }) : route.fulfill({ json: [dog] }),
  );
  await page.route('**/api/my/home', (route) =>
    ++bookingsRequests === 1
      ? route.fulfill({ status: 503 })
      : route.fulfill({ json: { managesSchools: false, personalBookings: [] } }),
  );
  await page.route('**/api/dog-posts?mine=true', (route) =>
    ++storyRequests === 1 ? route.fulfill({ status: 503 }) : route.fulfill({ json: [] }),
  );

  await page.goto('/me');
  const dogs = page.getByRole('region', { name: 'Moje psy' });
  const bookings = page.getByRole('region', { name: 'Twoje najbliższe zajęcia' });
  const stories = page.getByRole('region', { name: 'Publikacje Twoich psów' });
  await expect(dogs.getByRole('alert')).toHaveText('Nie udało się pobrać psów.');
  await dogs.getByRole('button', { name: 'Spróbuj ponownie' }).press('Enter');
  await expect(dogs.getByRole('heading')).toBeFocused();
  await expect(dogs.getByRole('link', { name: /Figa/ })).toBeVisible();
  expect(bookingsRequests).toBe(1);
  expect(storyRequests).toBe(1);

  await expect(bookings.getByRole('alert')).toHaveText('Nie udało się pobrać rezerwacji.');
  await bookings.getByRole('button', { name: 'Spróbuj ponownie' }).press('Enter');
  await expect(bookings.getByRole('heading')).toBeFocused();
  await expect(bookings.getByText('Nie masz jeszcze zaplanowanych zajęć.')).toBeVisible();

  await expect(stories.getByRole('alert')).toHaveText('Nie udało się pobrać historii.');
  await stories.getByRole('button', { name: 'Spróbuj ponownie' }).press('Enter');
  await expect(stories.getByRole('heading')).toBeFocused();
  await expect(stories.getByText('Nie masz jeszcze swoich historii.')).toBeVisible();
  await expect(dogs.getByRole('link', { name: /Figa/ })).toBeVisible();
  expect([dogsRequests, bookingsRequests, storyRequests]).toEqual([2, 2, 2]);
});

test('retrying owned dogs restores the list and keeps long descriptions inside the card', async ({
  page,
}) => {
  let requests = 0;
  const description = 'Pierwszy spacer: https://example.test/' + 'dlugiadres'.repeat(30);
  await page.route('**/api/my/dogs', (route) =>
    ++requests === 1
      ? route.fulfill({ status: 503 })
      : route.fulfill({ json: [{ ...dog, description, visibility: 'MEMBERS', owner: true }] }),
  );

  await page.goto('/my-dogs');
  await expect(page.getByRole('alert')).toHaveText('Nie udało się pobrać listy psów.');
  await page.getByRole('button', { name: 'Spróbuj ponownie' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Moje psy' })).toBeFocused();
  const paragraph = page.getByText(description, { exact: true });
  await expect(paragraph).toBeVisible();
  expect(await paragraph.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
    true,
  );
});

test('admin pagination retries the failed page with the applied filters and keeps focus', async ({
  page,
}) => {
  const user = { id: 2, email: 'ala@example.test', displayName: 'Ala', role: 'USER', active: true };
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ json: { ...user, id: 1, role: 'SUPER_ADMIN' } }),
  );
  await page.route('**/api/admin/users/summary', (route) =>
    route.fulfill({
      json: { total: 21, active: 21, inactive: 0, schoolAdmins: 0, superAdmins: 1 },
    }),
  );
  const secondPageQueries: (string | null)[][] = [];
  await page.route('**/api/admin/users?*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (params.get('page') === '1') {
      secondPageQueries.push([params.get('query'), params.get('active')]);
      return secondPageQueries.length === 1
        ? route.fulfill({ status: 503 })
        : route.fulfill({
            json: {
              items: [{ ...user, displayName: 'Ala Druga', id: 3 }],
              page: 1,
              totalPages: 2,
              totalItems: 21,
            },
          });
    }
    return route.fulfill({ json: { items: [user], page: 0, totalPages: 2, totalItems: 21 } });
  });

  await page.goto('/admin/users');
  const list = page.getByRole('region', { name: 'Wyniki wyszukiwania kont' });
  const search = page.getByRole('searchbox', { name: 'Szukaj konta' });
  await expect(list.getByText('Ala', { exact: true })).toBeVisible();
  await page.getByLabel('Status konta').selectOption('active');
  await search.fill('Ala');
  const filtered = page.waitForResponse(
    (response) =>
      response.url().includes('/api/admin/users?') && response.url().includes('active=true'),
  );
  await search.press('Enter');
  await filtered;
  await search.fill('Niewysłana fraza');

  const next = list.getByRole('button', { name: 'Następna' });
  await expect(next).toBeEnabled();
  await next.press('Enter');
  await expect(list.getByRole('alert')).toContainText('Nie udało się pobrać użytkowników');
  await expect(list.getByText('Wyświetlamy wyniki z ostatniego udanego pobrania.')).toBeVisible();
  await expect(list.getByText('Ala', { exact: true })).toBeVisible();
  await list.getByRole('button', { name: 'Zarządzaj kontem ala@example.test' }).press('Enter');
  const editor = page.getByRole('dialog', { name: 'Zarządzaj kontem' });
  await expect(editor).toBeVisible();
  await expect(editor.getByRole('alert')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(editor).toHaveCount(0);
  await list.getByRole('button', { name: 'Spróbuj ponownie' }).press('Enter');
  await expect(list.getByText('Ala Druga')).toBeVisible();
  await expect(list).toBeFocused();
  await expect(search).toHaveValue('Niewysłana fraza');
  expect(secondPageQueries).toEqual([
    ['Ala', 'true'],
    ['Ala', 'true'],
  ]);
});

test('retrying the dog catalog and profile stories keeps a keyboard focus target', async ({
  page,
}) => {
  let catalogRequests = 0;
  await page.route('**/api/dogs', (route) => {
    catalogRequests++;
    return catalogRequests === 1 ? route.fulfill({ status: 503 }) : route.fulfill({ json: [dog] });
  });
  await page.route('**/api/dogs/7', (route) => route.fulfill({ json: dog }));
  const requestedDogs: (string | null)[] = [];
  await page.route('**/api/dog-posts?*', (route) => {
    requestedDogs.push(new URL(route.request().url()).searchParams.get('dogId'));
    return requestedDogs.length === 1
      ? route.fulfill({ status: 503 })
      : route.fulfill({ json: [] });
  });

  await page.goto('/dogs');
  await expect(page.getByRole('alert')).toHaveText('Nie udało się pobrać profili psów.');
  await page.getByRole('button', { name: 'Spróbuj ponownie' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Katalog psów' })).toBeFocused();
  await page.getByRole('link', { name: /Figa/ }).press('Enter');

  const stories = page.getByRole('region', { name: 'Publikacje o Figa' });
  await expect(stories.getByRole('alert')).toHaveText('Nie udało się pobrać publikacji.');
  await stories.getByRole('button', { name: 'Spróbuj ponownie' }).press('Enter');
  await expect(stories.getByText('Nie ma jeszcze publikacji', { exact: false })).toBeVisible();
  await expect(stories.getByRole('heading')).toBeFocused();
  expect(requestedDogs).toEqual(['7', '7']);
});

test('a gallery photo can be retried with the keyboard without losing focus', async ({ page }) => {
  const photo = {
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="#655a9b"/></svg>',
  };
  await page.route('**/api/dogs/7', (route) =>
    route.fulfill({ json: { ...dog, images: [{ id: 71 }, { id: 72 }] } }),
  );
  await page.route('**/api/dog-images/71', (route) => route.fulfill(photo));
  let photoAvailable = false;
  await page.route('**/api/dog-images/72', (route) =>
    photoAvailable ? route.fulfill(photo) : route.fulfill({ status: 503 }),
  );

  await page.goto('/dogs/7');
  const gallery = page.getByRole('group', { name: 'Podgląd galerii' });
  const opener = gallery.getByRole('button', { name: /Powiększ/ });
  await expect(gallery.getByRole('button', { name: 'Pokaż zdjęcie 2 z 2' })).toContainText(
    'Brak zdjęcia',
  );
  await opener.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Galeria zdjęć' });
  const close = dialog.getByRole('button', { name: 'Zamknij galerię' });
  await expect(close).toBeFocused();
  await expect(page.locator('html')).toHaveCSS('overflow-y', 'hidden');
  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByRole('alert')).toContainText('Nie udało się wyświetlić zdjęcia.');
  await page.keyboard.press('Escape');
  await expect(gallery).toBeFocused();
  await gallery.getByRole('button', { name: 'Pokaż zdjęcie 1 z 2' }).press('Enter');
  await opener.press('Enter');
  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByRole('alert')).toContainText('Nie udało się wyświetlić zdjęcia.');
  photoAvailable = true;
  await dialog.getByRole('button', { name: 'Spróbuj ponownie' }).press('Enter');
  await expect(close).toBeFocused();
  await expect
    .poll(() =>
      dialog
        .getByRole('img', { name: 'Figa' })
        .evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBe(32);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  await expect(page.locator('html')).not.toHaveCSS('overflow-y', 'hidden');
});

test('a school profile retries a temporary failure and gives a return link for a missing profile', async ({
  page,
}) => {
  const school = {
    id: 8,
    slug: 'szkola-barkly',
    name: 'Szkoła Barkly',
    address: 'Warszawa',
    images: [],
  };
  let requests = 0;
  await page.route('**/api/schools/szkola-barkly', (route) => {
    requests++;
    return requests === 1 ? route.fulfill({ status: 503 }) : route.fulfill({ json: school });
  });
  await page.route('**/api/schools/brak', (route) => route.fulfill({ status: 404 }));

  await page.goto('/schools/szkola-barkly?from=schools&q=Barkly&miasto=Warszawa');
  const profile = page.getByRole('region', { name: 'Profil szkoły' });
  const returnLink = profile.getByRole('link', { name: /Wróć do szkół/ });
  await expect(profile.getByRole('alert')).toHaveText('Nie udało się pobrać szkoły.');
  await expect(returnLink).toHaveAttribute('href', '/schools?q=Barkly&miasto=Warszawa');
  await profile.getByRole('button', { name: 'Spróbuj ponownie' }).press('Enter');
  await expect(profile.getByRole('heading', { name: school.name })).toBeVisible();
  await expect(profile).toBeFocused();
  await expect(returnLink).toHaveAttribute('href', '/schools?q=Barkly&miasto=Warszawa');
  expect(requests).toBe(2);

  await page.goto('/schools/brak?from=schools&q=Barkly&miasto=Warszawa');
  await expect(profile.getByRole('alert')).toHaveText('Ten profil szkoły nie jest już dostępny.');
  await expect(profile.getByRole('button', { name: 'Spróbuj ponownie' })).toHaveCount(0);
  await returnLink.press('Enter');
  await expect(page).toHaveURL(/\/schools\?q=Barkly&miasto=Warszawa$/);
});

test('retrying related articles preserves the open article and wraps long titles', async ({
  page,
}) => {
  await page.route('**/api/news/11', (route) => route.fulfill({ json: article }));
  let relatedRequests = 0;
  const longTitle = 'Długi tytuł ' + 'tekst'.repeat(48);
  await page.route('**/api/query/news?*', (route) => {
    relatedRequests++;
    return relatedRequests === 1
      ? route.fulfill({ status: 503 })
      : route.fulfill({
          json: { ...emptyPage, items: [{ ...article, id: 12, title: longTitle }] },
        });
  });

  await page.goto('/news/11');
  const related = page.getByRole('complementary', { name: 'Najnowsze artykuły' });
  await expect(related.getByRole('alert')).toHaveText('Nie udało się pobrać artykułów.');
  await related.getByRole('button', { name: 'Spróbuj ponownie' }).press('Enter');
  await expect(related.getByRole('link', { name: new RegExp(longTitle) })).toBeVisible();
  await expect(related.getByRole('heading')).toBeFocused();
  await expect(page.getByRole('heading', { name: article.title })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
