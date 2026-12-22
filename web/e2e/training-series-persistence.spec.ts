import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { createSchoolTraining, isolatedUrl, registerAndSignIn } from './support/isolated-session';

test('a school administrator can create, edit and cancel selected dates of a recurring training', async ({
  page,
}) => {
  test.skip(
    process.env['BARKLY_E2E_URL'] !== isolatedUrl,
    'Requires the isolated database on 14200',
  );

  const suffix = randomUUID().slice(0, 8);
  const title = `Nauka spaceru ${suffix}`;
  const updatedTitle = `Spokojny spacer ${suffix}`;
  await registerAndSignIn(
    page,
    `series-${suffix}@example.invalid`,
    'Testowy trener',
    'SCHOOL_ADMIN',
  );
  await createSchoolTraining(page.context(), `inna-${suffix}`, 'Zajęcia drugiej szkoły');
  const { school } = await createSchoolTraining(page.context(), suffix, 'Pierwsze zajęcia');

  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/school-dashboard');
  await page.getByLabel('Wybierz szkołę').selectOption({ label: `Szkoła testowa ${suffix}` });
  await expect(page).toHaveURL(new RegExp(`schoolId=${school.id}$`));
  await page.reload();
  await expect(page.getByLabel('Wybierz szkołę')).toHaveValue(String(school.id));
  const addTraining = page
    .getByRole('navigation', { name: 'Skróty szkoły' })
    .getByRole('link', { name: 'Dodaj zajęcia' });
  await expect(addTraining).toHaveAttribute('href', new RegExp(`schoolId=${school.id}$`));
  await addTraining.click();

  const create = page.getByRole('dialog', { name: 'Dodaj trening' });
  await create.getByRole('button', { name: 'Dodaj trening', exact: true }).press('Enter');
  await expect(create.getByLabel('Nazwa treningu')).toBeFocused();
  await expect(create.getByLabel('Nazwa treningu')).toHaveAccessibleDescription(/Podaj nazwę/);
  const firstDate = new Date();
  firstDate.setUTCDate(firstDate.getUTCDate() + 2);
  const date = firstDate.toISOString().slice(0, 10);
  await create.getByLabel('Nazwa treningu').fill(title);
  await create.getByLabel('Termin', { exact: true }).fill(`${date}T12:00`);
  await create.getByLabel('Powtarzanie terminu').selectOption({ label: 'Co tydzień' });
  await create.getByLabel('Liczba terminów w cyklu').fill('3');
  await create.getByLabel('Powiadom subskrybentów szkoły o nowym treningu').uncheck();
  await create.getByRole('button', { name: 'Dodaj trening', exact: true }).click();
  await expect(create).toBeHidden();

  const response = await page.request.get('/api/query/trainings', { params: { query: title } });
  await expect(response).toBeOK();
  const {
    items,
  }: { items: { id: number; schoolId: number; seriesId: string; startAt: string }[] } =
    await response.json();
  const dates = items.sort((a, b) => a.startAt.localeCompare(b.startAt));
  expect(dates).toHaveLength(3);
  expect(dates[0].seriesId).toBeTruthy();
  expect(dates.map((item) => item.schoolId)).toEqual([school.id, school.id, school.id]);
  expect(dates.map((item) => item.seriesId)).toEqual(Array(3).fill(dates[0].seriesId));
  expect(dates.map((item) => item.startAt.slice(0, 16))).toEqual(
    [0, 7, 14].map((offset) => {
      const occurrence = new Date(firstDate);
      occurrence.setUTCDate(occurrence.getUTCDate() + offset);
      return `${occurrence.toISOString().slice(0, 10)}T12:00`;
    }),
  );
  const [first, second, third] = dates;

  await page.goto(`/trainings/${second.id}`);
  await page.getByRole('button', { name: 'Edytuj trening' }).click();
  const edit = page.getByRole('dialog', { name: 'Edytuj trening' });
  await edit.getByLabel('Zakres zmian').selectOption('true');
  await edit.getByLabel('Nazwa treningu').fill(updatedTitle);
  await edit.getByRole('button', { name: 'Zapisz zmiany' }).click();
  await expect(edit).toBeHidden();
  await page.reload();
  await expect(page.getByRole('heading', { name: updatedTitle, exact: true })).toBeVisible();
  await page.goto(`/trainings/${third.id}`);
  await expect(page.getByRole('heading', { name: updatedTitle, exact: true })).toBeVisible();
  await page.goto(`/trainings/${first.id}`);
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();

  await page.goto(`/trainings/${second.id}`);
  await page.getByRole('button', { name: 'Odwołaj trening' }).click();
  const cancel = page.getByRole('dialog', { name: 'Odwołaj trening' });
  await cancel.getByLabel('Zakres odwołania').selectOption('true');
  await cancel.getByRole('button', { name: 'Odwołaj', exact: true }).click();
  await expect(page).toHaveURL('/trainings');
  for (const { id } of [second, third]) {
    expect((await page.request.get(`/api/trainings/${id}`)).status()).toBe(404);
  }
  await page.goto(`/trainings/${second.id}`);
  await expect(page.getByRole('heading', { name: 'Nie znaleziono treningu.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Wróć do zajęć', exact: true })).toBeVisible();
  await page.goto(`/trainings/${first.id}`);
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
});
