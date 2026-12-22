import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  provideRouter,
} from '@angular/router';
import { firstValueFrom, of } from 'rxjs';
import { AuthService } from './auth.service';
import { authGuard } from './auth.guard';

it('preserves the protected destination when a guest is sent to login', async () => {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: { resolveSession$: () => of(null) } },
    ],
  });
  const result = await TestBed.runInInjectionContext(() =>
    firstValueFrom(
      authGuard(
        {} as ActivatedRouteSnapshot,
        { url: '/me/calendar?view=week' } as RouterStateSnapshot,
      ) as any,
    ),
  );
  expect(TestBed.inject(Router).serializeUrl(result as any)).toBe(
    '/account?returnUrl=%2Fme%2Fcalendar%3Fview%3Dweek',
  );
});
