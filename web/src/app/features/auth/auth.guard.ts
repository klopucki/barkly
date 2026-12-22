import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AuthService } from './auth.service';

export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  return auth
    .resolveSession$()
    .pipe(
      map((user) =>
        user ? true : router.createUrlTree(['/account'], { queryParams: { returnUrl: state.url } }),
      ),
    );
};

export const adminGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.me$().pipe(
    map((user) => (user.role === 'SUPER_ADMIN' ? true : router.createUrlTree(['/']))),
    catchError(() =>
      of(router.createUrlTree(['/account'], { queryParams: { returnUrl: state.url } })),
    ),
  );
};
