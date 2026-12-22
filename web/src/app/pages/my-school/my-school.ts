import { Component, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { ProfileEditor } from '../../shared/components/profile-editor/profile-editor';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  School,
  SchoolPayload,
  schoolImageUrl,
  schoolProfileImageKey,
} from '../../features/schools/school.model';
import { SchoolService } from '../../features/schools/school.service';
import { AuthService } from '../../features/auth/auth.service';
import { Modal } from '../../shared/components/modal/modal';
import { ProfileTextPipe } from '../../shared/components/profile-editor/profile-text.pipe';
@Component({
  selector: 'app-my-school',
  imports: [FormsModule, RouterLink, ProfileEditor, ProfileTextPipe, Modal],
  templateUrl: './my-school.html',
  styleUrls: ['../schools/schools.css', './my-school.css'],
})
export class MySchool {
  private readonly schools = inject(SchoolService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private loadRequest?: Subscription;
  private readonly queryParams = toSignal(this.route.queryParamMap);
  protected readonly auth = inject(AuthService);
  protected readonly schoolImageUrl = schoolImageUrl;
  protected readonly profileImageKey = schoolProfileImageKey;
  readonly mine = signal<School[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly failedImages = signal<Set<string>>(new Set());
  error = '';
  showFormDialog = false;
  form: SchoolPayload = {
    name: '',
    address: '',
    krs: null,
    description: '',
    activities: '',
    pricing: '',
    history: '',
  };
  constructor() {
    effect(() => {
      if (this.canManageSchools()) this.load();
      else {
        this.loadRequest?.unsubscribe();
        this.loading.set(false);
        this.mine.set([]);
      }
    });
    effect(() => {
      if (this.queryParams()?.get('new') !== '1' || !this.auth.currentUser()) return;
      if (this.canCreateSchools() && !this.saving()) this.openCreateDialog();
      untracked(() =>
        this.router.navigate([], {
          relativeTo: this.route,
          queryParams: { new: null },
          queryParamsHandling: 'merge',
          replaceUrl: true,
        }),
      );
    });
  }
  canManageSchools() {
    return !!this.auth.currentUser();
  }
  canCreateSchools() {
    const role = this.auth.currentUser()?.role;
    return role === 'SCHOOL_ADMIN' || role === 'SUPER_ADMIN';
  }
  load() {
    this.loadRequest?.unsubscribe();
    this.loading.set(true);
    this.error = '';
    this.loadRequest = this.schools
      .mine$()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (s) => {
          this.mine.set(s);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.error = 'Nie udało się pobrać szkół. Odśwież stronę i spróbuj ponownie.';
        },
      });
  }
  openCreateDialog() {
    if (!this.canCreateSchools()) return;
    this.form = this.emptyForm();
    this.error = '';
    this.showFormDialog = true;
  }
  closeFormDialog() {
    if (this.saving()) return;
    this.showFormDialog = false;
  }
  save() {
    if (this.saving()) return;
    if (!this.auth.currentUser() || !this.canCreateSchools()) {
      this.error = 'Tylko administrator szkoły może zarządzać szkołą.';
      return;
    }
    const body = {
      ...this.form,
      name: this.form.name.trim(),
      address: this.form.address.trim(),
      krs: this.form.krs?.trim() || null,
      description: this.form.description.trim(),
      activities: this.form.activities.trim(),
      pricing: this.form.pricing.trim(),
      history: this.form.history?.trim() ?? '',
    };
    if (!body.name || !body.address) {
      this.error = 'Podaj nazwę i adres szkoły.';
      return;
    }
    this.error = '';
    this.saving.set(true);
    this.schools.create$(body).subscribe({
      next: (s) => {
        this.saving.set(false);
        this.mine.update((items) => [...items, s]);
        this.closeFormDialog();
      },
      error: (e) => {
        this.saving.set(false);
        this.error = e.error?.message ?? 'Nie udało się zapisać szkoły.';
      },
    });
  }
  imageFailed(key: string): void {
    this.failedImages.update((keys) => new Set([...keys, key]));
  }
  private emptyForm(): SchoolPayload {
    return {
      name: '',
      address: '',
      krs: null,
      description: '',
      activities: '',
      pricing: '',
      history: '',
    };
  }
}
