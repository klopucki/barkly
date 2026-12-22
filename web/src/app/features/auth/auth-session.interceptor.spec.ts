import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { authSessionInterceptor } from './auth-session.interceptor';
import { SessionDraftService } from './session-draft.service';

describe('authSessionInterceptor', () => {
  const user = { id: 1, email: 'ania@example.com', displayName: 'Ania', role: 'USER' as const };
  let http: HttpTestingController;
  let currentUser: WritableSignal<typeof user | null>;
  let sessionResolved: WritableSignal<boolean>;
  let navigate: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    currentUser = signal(user);
    sessionResolved = signal(false);
    navigate = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authSessionInterceptor])),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: { currentUser, sessionResolved },
        },
        { provide: Router, useValue: { url: '/me/calendar', navigate } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('clears an expired session and returns the user to the interrupted page', () => {
    const drafts = TestBed.inject(SessionDraftService);
    TestBed.runInInjectionContext(() =>
      drafts.watch(() =>
        currentUser() ? { scope: 'booking:12', value: { notes: 'Niezapisane dane' } } : undefined,
      ),
    );
    TestBed.inject(HttpClient)
      .get('/api/my/dogs')
      .subscribe({ error: () => undefined });
    http.expectOne('/api/my/dogs').flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(currentUser()).toBeNull();
    expect(sessionResolved()).toBe(true);
    expect(navigate).toHaveBeenCalledWith(['/account'], {
      queryParams: { sessionExpired: '1', returnUrl: '/me/calendar' },
    });
    expect(drafts.take(2, 'booking:12')).toBeUndefined();
    expect(drafts.take(user.id, 'booking:13')).toBeUndefined();
    expect(drafts.take(user.id, 'booking:12')).toEqual({ notes: 'Niezapisane dane' });
    expect(drafts.take(user.id, 'booking:12')).toBeUndefined();
  });

  it('keeps the session intact when login credentials are rejected', () => {
    TestBed.inject(HttpClient)
      .post('/api/auth/login', {})
      .subscribe({ error: () => undefined });
    http.expectOne('/api/auth/login').flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(currentUser()).toEqual(user);
    expect(navigate).not.toHaveBeenCalled();
  });
});
