import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { AuthService, CurrentUser, UserRole } from '../../features/auth/auth.service';
import { PageResult } from '../../shared/page-result';
import { Modal } from '../../shared/components/modal/modal';
import { RetryNotice } from '../../shared/components/retry-notice/retry-notice';
import { Subscription } from 'rxjs';

interface AdminUser extends CurrentUser {
  active: boolean;
}

interface AdminSummary {
  total: number;
  active: number;
  inactive: number;
  schoolAdmins: number;
  superAdmins: number;
}

@Component({
  selector: 'app-admin-users',
  imports: [FormsModule, Modal, RetryNotice],
  templateUrl: './admin-users.html',
  styleUrl: './admin-users.css',
})
export class AdminUsers implements OnInit {
  readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  readonly result = signal<PageResult<AdminUser> | null>(null);
  readonly summary = signal<AdminSummary | null>(null);
  readonly summaryLoading = signal(false);
  readonly summaryError = signal('');
  readonly loading = signal(false);
  readonly listError = signal('');
  readonly saving = signal(false);
  readonly error = signal('');
  readonly success = signal('');
  readonly selected = signal<AdminUser | null>(null);
  readonly roles: { value: UserRole; label: string }[] = [
    { value: 'USER', label: 'Użytkownik' },
    { value: 'SCHOOL_ADMIN', label: 'Administrator szkoły' },
    { value: 'SUPER_ADMIN', label: 'Administrator serwisu' },
  ];
  query = '';
  private appliedQuery = '';
  roleFilter: UserRole | '' = '';
  statusFilter: 'all' | 'active' | 'inactive' = 'all';
  private appliedRole: UserRole | '' = '';
  private appliedStatus: 'all' | 'active' | 'inactive' = 'all';
  private requestedPage = 0;
  private summaryRequest?: Subscription;
  role: UserRole = 'USER';
  active = true;

  ngOnInit(): void {
    this.search();
    this.loadSummary();
  }

  search(): void {
    if (this.loading() || this.saving()) return;
    this.appliedQuery = this.query.trim();
    this.appliedRole = this.roleFilter;
    this.appliedStatus = this.statusFilter;
    this.load(0);
  }

  load(page: number): void {
    if (this.loading() || this.saving()) return;
    this.requestedPage = page;
    this.loading.set(true);
    this.listError.set('');
    let params = new HttpParams().set('query', this.appliedQuery).set('page', page).set('size', 20);
    if (this.appliedRole) params = params.set('role', this.appliedRole);
    if (this.appliedStatus !== 'all') {
      params = params.set('active', this.appliedStatus === 'active');
    }
    this.http
      .get<PageResult<AdminUser>>('/api/admin/users', {
        params,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.loading.set(false);
          const lastPage = Math.max(0, result.totalPages - 1);
          if (page > lastPage) {
            this.load(lastPage);
            return;
          }
          this.result.set(result);
        },
        error: (error: HttpErrorResponse) => {
          this.loading.set(false);
          this.listError.set(
            this.errorMessage(error, 'Nie udało się pobrać użytkowników. Spróbuj ponownie.'),
          );
        },
      });
  }

  retryList(): void {
    this.load(this.requestedPage);
  }

  loadSummary(force = false): void {
    if (this.summaryLoading() && !force) return;
    if (force) this.summaryRequest?.unsubscribe();
    this.summaryLoading.set(true);
    this.summaryError.set('');
    this.summaryRequest = this.http
      .get<AdminSummary>('/api/admin/users/summary')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (summary) => {
          this.summary.set(summary);
          this.summaryLoading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.summaryLoading.set(false);
          this.summaryError.set(
            this.errorMessage(error, 'Nie udało się pobrać podsumowania kont.'),
          );
        },
      });
  }

  roleLabel(role: UserRole): string {
    return this.roles.find((item) => item.value === role)?.label ?? role;
  }

  edit(user: AdminUser): void {
    if (user.id === this.auth.currentUser()?.id) return;
    this.role = user.role;
    this.active = user.active;
    this.error.set('');
    this.success.set('');
    this.selected.set(user);
  }

  close(): void {
    if (!this.saving()) this.selected.set(null);
  }

  save(): void {
    const user = this.selected();
    if (!user || this.saving() || (this.role === user.role && this.active === user.active)) return;
    this.saving.set(true);
    this.error.set('');
    this.http
      .put<AdminUser>(`/api/admin/users/${user.id}`, {
        role: this.role,
        active: this.active,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.saving.set(false);
          this.selected.set(null);
          this.success.set(`Zapisano zmiany konta ${updated.displayName}.`);
          // Reload the current page so role/status filters and result counts stay truthful.
          this.load(this.result()?.page ?? 0);
          this.loadSummary(true);
        },
        error: (error: HttpErrorResponse) => {
          this.saving.set(false);
          this.error.set(
            this.errorMessage(
              error,
              error.status === 409
                ? 'Nie możesz zmienić dostępu do własnego konta.'
                : 'Nie udało się zapisać zmian. Spróbuj ponownie.',
            ),
          );
        },
      });
  }

  private errorMessage(error: HttpErrorResponse, fallback: string): string {
    return error.status === 401 || error.status === 403
      ? 'Brak dostępu. Zaloguj się ponownie na konto administratora serwisu.'
      : fallback;
  }
}
