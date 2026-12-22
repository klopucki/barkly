import { randomUUID } from 'node:crypto';
import { expect, type BrowserContext, type Page } from '@playwright/test';

export const isolatedUrl = 'http://127.0.0.1:14200';

export async function csrf(context: BrowserContext): Promise<Record<string, string>> {
  const response = await context.request.get('/api/auth/csrf');
  await expect(response).toBeOK();
  const token = (await context.cookies()).find((cookie) => cookie.name === 'XSRF-TOKEN');
  expect(token, 'CSRF cookie').toBeDefined();
  return { 'X-XSRF-TOKEN': token!.value };
}

export async function registerAndSignIn(
  page: Page,
  email: string,
  displayName: string,
  role: 'USER' | 'SCHOOL_ADMIN',
): Promise<string> {
  await expect
    .poll(
      async () => {
        const response = await page.context().request.get('/api/auth/csrf');
        const status = response.status();
        await response.dispose();
        return status;
      },
      { message: 'Isolated API is ready', timeout: 15_000 },
    )
    .toBe(200);
  const password = randomUUID();
  const response = await page.context().request.post('/api/auth/register', {
    headers: await csrf(page.context()),
    data: { email, password, displayName, role },
  });
  await expect(response).toBeOK();
  await page.goto('/account');
  await submitLogin(page, email, password);
  await expect(page).not.toHaveURL(/\/account/);
  return password;
}

export async function submitLogin(page: Page, email: string, password: string): Promise<void> {
  await page.locator('#loginEmail').fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: 'Zaloguj się', exact: true }).click();
}

export async function createSchoolTraining(
  trainer: BrowserContext,
  suffix: string,
  trainingTitle: string,
) {
  const headers = await csrf(trainer);
  const schoolResponse = await trainer.request.post('/api/schools', {
    headers,
    data: { name: `Szkoła testowa ${suffix}`, address: 'Warszawa, ul. Leśna 5' },
  });
  await expect(schoolResponse).toBeOK();
  const school: { id: number; slug: string } = await schoolResponse.json();
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const date = [
    tomorrow.getFullYear(),
    String(tomorrow.getMonth() + 1).padStart(2, '0'),
    String(tomorrow.getDate()).padStart(2, '0'),
  ].join('-');
  const trainingResponse = await trainer.request.post('/api/trainings', {
    headers,
    data: {
      schoolId: school.id,
      title: trainingTitle,
      trainerName: 'Trener testowy',
      startAt: `${date}T12:00:00`,
      capacity: 4,
      eventKind: 'TRAINING',
      priceMode: 'FREE',
      locationAddress: 'Warszawa, ul. Leśna 5',
    },
  });
  await expect(trainingResponse).toBeOK();
  const training: { id: number; title: string } = await trainingResponse.json();
  return { school, training };
}
