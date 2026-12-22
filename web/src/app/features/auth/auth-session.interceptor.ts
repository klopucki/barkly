import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject, Injector } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';
import { SessionDraftService } from './session-draft.service';

export const authSessionInterceptor: HttpInterceptorFn = (request, next) => {
  const injector = inject(Injector);

  return next(request).pipe(
    catchError((error: unknown) => {
      const isLoginAttempt = /\/api\/auth\/(login|register)(\?|$)/.test(request.url);
      if (
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        request.url.startsWith('/api/') &&
        !isLoginAttempt
      ) {
        const auth = injector.get(AuthService);
        const user = auth.currentUser();
        if (user) {
          injector.get(SessionDraftService).capture(user.id);
          auth.currentUser.set(null);
          auth.sessionResolved.set(true);
          const router = injector.get(Router);
          if (!router.url.startsWith('/account')) {
            void router.navigate(['/account'], {
              queryParams: { sessionExpired: '1', returnUrl: router.url },
            });
          }
        }
      }
      return throwError(() => error);
    }),
  );
};
