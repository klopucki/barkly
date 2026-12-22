import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { AuthService } from '../../features/auth/auth.service';
import { Account } from './account';

describe('Account', () => {
  it('lets the user reveal and hide both passwords', () => {
    TestBed.configureTestingModule({
      imports: [Account],
      providers: [provideRouter([]), { provide: AuthService, useValue: {} }],
    });
    const fixture = TestBed.createComponent(Account);
    fixture.detectChanges();
    const loginPassword = fixture.nativeElement.querySelector('#password') as HTMLInputElement;
    const loginToggle = fixture.nativeElement.querySelector(
      '[aria-label="Pokaż hasło"]',
    ) as HTMLButtonElement;
    expect(loginPassword.type).toBe('password');
    loginToggle.click();
    fixture.detectChanges();
    expect(loginPassword.type).toBe('text');
    expect(loginToggle.getAttribute('aria-label')).toBe('Ukryj hasło');
    loginToggle.click();
    fixture.detectChanges();
    expect(loginPassword.type).toBe('password');

    const registerPassword = fixture.nativeElement.querySelector(
      '#registerPassword',
    ) as HTMLInputElement;
    const registerToggle = fixture.nativeElement.querySelector(
      '#registerPassword + button',
    ) as HTMLButtonElement;
    registerToggle.click();
    fixture.detectChanges();
    expect(registerPassword.type).toBe('text');
  });

  it.each([
    ['/me/calendar?view=week', '/me/calendar?view=week'],
    ['//outside.example/path', '/'],
    ['/\\outside.example', '/'],
    ['/account?mode=register', '/'],
  ])('returns to a safe destination after login: %s', (returnUrl, expected) => {
    TestBed.configureTestingModule({
      imports: [Account],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ returnUrl }) } },
        },
        { provide: AuthService, useValue: { login$: () => of({}) } },
      ],
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const component = TestBed.createComponent(Account).componentInstance;
    component.loginEmail = 'ania@example.com';
    component.loginPassword = 'bezpieczne-haslo';
    component.submitLogin();
    expect(navigate).toHaveBeenCalledWith(expected);
  });

  it('explains when a session expired and names each account field', () => {
    TestBed.configureTestingModule({
      imports: [Account],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ sessionExpired: '1' }) } },
        },
        { provide: AuthService, useValue: {} },
      ],
    });
    const fixture = TestBed.createComponent(Account);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="status"]').textContent).toContain(
      'Twoja sesja wygasła',
    );
    expect(fixture.nativeElement.querySelector('#loginEmail').getAttribute('aria-label')).toBe(
      'Adres e-mail',
    );
    expect(
      fixture.nativeElement
        .querySelector('#registerPasswordConfirmation')
        .getAttribute('aria-label'),
    ).toBe('Powtórz hasło');
  });

  it('prevents duplicate registration and explains a failed login after account creation', () => {
    const registration = new Subject<void>();
    const register = vi.fn(() => registration);
    const login = vi.fn(() => throwError(() => new Error('offline')));
    TestBed.configureTestingModule({
      imports: [Account],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { register$: register, login$: login } },
      ],
    });
    const component = TestBed.createComponent(Account).componentInstance;
    component.registerEmail = 'ania@example.com';
    component.registerPassword = 'bezpieczne-haslo';
    component.registerPasswordConfirmation = 'bezpieczne-haslo';
    component.registerDisplayName = 'Ania';
    component.submitRegistration();
    component.submitRegistration();
    expect(register).toHaveBeenCalledTimes(1);
    expect(component.registerSubmitting()).toBe(true);
    registration.next();
    expect(login).toHaveBeenCalledTimes(1);
    expect(component.registerSubmitting()).toBe(false);
    expect(component.registerError).toContain('Konto zostało utworzone');
    expect(component.loginEmail).toBe('ania@example.com');
  });

  it('does not register when the repeated password differs', () => {
    const register = vi.fn();
    TestBed.configureTestingModule({
      imports: [Account],
      providers: [provideRouter([]), { provide: AuthService, useValue: { register$: register } }],
    });
    const component = TestBed.createComponent(Account).componentInstance;
    component.registerEmail = 'ania@example.com';
    component.registerDisplayName = 'Ania';
    component.registerPassword = 'bezpieczne-haslo';
    component.registerPasswordConfirmation = 'inne-haslo';
    component.submitRegistration();
    expect(register).not.toHaveBeenCalled();
    expect(component.registerError).toContain('Hasła nie są takie same');
  });

  it('shows a useful API message when registration is rejected', () => {
    TestBed.configureTestingModule({
      imports: [Account],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            register$: () =>
              throwError(
                () =>
                  new HttpErrorResponse({
                    error: { message: 'Ten adres e-mail jest już używany.' },
                  }),
              ),
          },
        },
      ],
    });
    const component = TestBed.createComponent(Account).componentInstance;
    component.registerEmail = 'ania@example.com';
    component.registerDisplayName = 'Ania';
    component.registerPassword = 'bezpieczne-haslo';
    component.registerPasswordConfirmation = 'bezpieczne-haslo';
    component.submitRegistration();
    expect(component.registerError).toBe('Ten adres e-mail jest już używany.');
  });
});
