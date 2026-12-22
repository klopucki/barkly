import { afterNextRender, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../features/auth/auth.service';
import { Icon } from '../../shared/components/icon/icon';
@Component({
  selector: 'app-account',
  imports: [FormsModule, Icon, RouterLink],
  templateUrl: './account.html',
  styleUrl: './account.css',
})
export class Account {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly loginForm = viewChild<ElementRef<HTMLFormElement>>('loginForm');
  private readonly registerForm = viewChild<ElementRef<HTMLFormElement>>('registerForm');
  private readonly registerTitle = viewChild<ElementRef<HTMLHeadingElement>>('registerTitle');
  loginEmail = '';
  loginPassword = '';
  registerEmail = '';
  registerPassword = '';
  registerPasswordConfirmation = '';
  registerDisplayName = '';
  registerRole: 'USER' | 'SCHOOL_ADMIN' = 'USER';
  readonly loginSubmitting = signal(false);
  readonly registerSubmitting = signal(false);
  readonly loginPasswordVisible = signal(false);
  readonly registerPasswordVisible = signal(false);
  loginError = '';
  registerError = '';
  loginInvalidField: 'loginEmail' | 'loginPassword' | null = null;
  registerInvalidField:
    | 'registerDisplayName'
    | 'registerEmail'
    | 'registerPassword'
    | 'registerPasswordConfirmation'
    | null = null;
  readonly sessionExpired = this.route.snapshot.queryParamMap.get('sessionExpired') === '1';

  constructor() {
    if (
      this.route.snapshot.queryParamMap.get('mode') === 'register' &&
      !this.route.snapshot.fragment
    ) {
      afterNextRender(() => {
        const title = this.registerTitle()?.nativeElement;
        title?.focus({ preventScroll: true });
        title?.scrollIntoView({ block: 'start' });
      });
    }
  }

  submitLogin(): void {
    if (this.loginSubmitting()) return;
    this.clearLoginError();
    const email = this.loginEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320) {
      return this.showLoginError(
        'loginEmail',
        email ? 'Podaj poprawny adres e-mail.' : 'Podaj adres e-mail.',
      );
    }
    if (!this.loginPassword.trim()) {
      return this.showLoginError('loginPassword', 'Podaj hasło.');
    }
    if (this.loginPassword.length > 100) {
      return this.showLoginError('loginPassword', 'Hasło może mieć maksymalnie 100 znaków.');
    }
    this.loginSubmitting.set(true);
    this.auth.login$(email, this.loginPassword).subscribe({
      next: () => {
        this.loginSubmitting.set(false);
        this.redirectAfterLogin();
      },
      error: () => {
        this.loginSubmitting.set(false);
        this.loginError = 'Nie udało się zalogować. Sprawdź dane i spróbuj ponownie.';
      },
    });
  }

  submitRegistration(): void {
    if (this.registerSubmitting()) return;
    this.clearRegistrationError();
    const email = this.registerEmail.trim();
    const displayName = this.registerDisplayName.trim();
    if (displayName.length < 2) {
      return this.showRegistrationError(
        'registerDisplayName',
        'Nazwa musi mieć co najmniej 2 znaki.',
      );
    }
    if (displayName.length > 100) {
      return this.showRegistrationError(
        'registerDisplayName',
        'Nazwa może mieć maksymalnie 100 znaków.',
      );
    }
    if (email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return this.showRegistrationError(
        'registerEmail',
        email ? 'Podaj poprawny adres e-mail.' : 'Podaj adres e-mail.',
      );
    }
    if (!this.registerPassword.trim()) {
      return this.showRegistrationError('registerPassword', 'Podaj hasło.');
    }
    if (this.registerPassword.length < 8) {
      return this.showRegistrationError(
        'registerPassword',
        'Hasło musi mieć co najmniej 8 znaków.',
      );
    }
    if (this.registerPassword.length > 100) {
      return this.showRegistrationError(
        'registerPassword',
        'Hasło może mieć maksymalnie 100 znaków.',
      );
    }
    if (this.registerPassword !== this.registerPasswordConfirmation) {
      return this.showRegistrationError('registerPasswordConfirmation', 'Hasła nie są takie same.');
    }
    this.registerSubmitting.set(true);
    this.auth
      .register$({
        email,
        password: this.registerPassword,
        displayName,
        role: this.registerRole,
      })
      .subscribe({
        next: () => {
          this.auth.login$(email, this.registerPassword).subscribe({
            next: () => {
              this.registerSubmitting.set(false);
              this.redirectAfterLogin();
            },
            error: () => {
              this.registerSubmitting.set(false);
              this.registerError =
                'Konto zostało utworzone, ale nie udało się zalogować. Użyj formularza logowania.';
              this.loginEmail = email;
              this.loginPassword = this.registerPassword;
            },
          });
        },
        error: (e) => {
          this.registerSubmitting.set(false);
          if (e instanceof HttpErrorResponse && e.status === 409) {
            this.showRegistrationError('registerEmail', 'Ten adres e-mail jest już używany.');
            return;
          }
          this.registerError = this.apiMessage(e) ?? 'Nie udało się utworzyć konta.';
        },
      });
  }

  clearLoginError(): void {
    this.loginError = '';
    this.loginInvalidField = null;
  }

  clearRegistrationError(): void {
    this.registerError = '';
    this.registerInvalidField = null;
  }

  private showLoginError(field: NonNullable<Account['loginInvalidField']>, message: string): void {
    this.loginInvalidField = field;
    this.loginError = message;
    this.loginForm()?.nativeElement.querySelector<HTMLInputElement>(`[name="${field}"]`)?.focus();
  }

  private showRegistrationError(
    field: NonNullable<Account['registerInvalidField']>,
    message: string,
  ): void {
    this.registerInvalidField = field;
    this.registerError = message;
    this.registerForm()
      ?.nativeElement.querySelector<HTMLInputElement>(`[name="${field}"]`)
      ?.focus();
  }

  private redirectAfterLogin(): void {
    const target = this.route.snapshot.queryParamMap.get('returnUrl');
    this.router.navigateByUrl(
      target &&
        target.startsWith('/') &&
        !target.startsWith('//') &&
        !target.includes('\\') &&
        target.split(/[?#]/)[0] !== '/account'
        ? target
        : '/',
    );
  }
  private apiMessage(error: unknown): string | null {
    if (!(error instanceof HttpErrorResponse) || !error.error || typeof error.error !== 'object')
      return null;
    const body = error.error as Record<string, unknown>;
    if (typeof body['message'] === 'string') return body['message'];
    return Object.values(body).find((value): value is string => typeof value === 'string') ?? null;
  }
}
