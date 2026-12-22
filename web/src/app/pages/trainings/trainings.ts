import {
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
  effect,
  OnDestroy,
  OnInit,
  untracked,
} from '@angular/core';
import { TrainingService } from '../../features/trainings/training.service';
import { TrainingCard } from '../../features/trainings/components/training-card/training-card';
import { Training } from '../../features/trainings/training.model';
import {
  TrainingForm,
  TrainingFormSubmission,
} from '../../features/trainings/components/training-form/training-form';
import { Modal } from '../../shared/components/modal/modal';
import { AuthService } from '../../features/auth/auth.service';
import { FavoritesService } from '../../shared/favorites.service';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { SchoolService } from '../../features/schools/school.service';
import { School } from '../../features/schools/school.model';
import { ConfirmDialog } from '../../shared/components/confirm-dialog/confirm-dialog';
import { RetryNotice } from '../../shared/components/retry-notice/retry-notice';

@Component({
  selector: 'app-trainings',
  imports: [TrainingCard, TrainingForm, Modal, RouterLink, ConfirmDialog, RetryNotice],
  templateUrl: './trainings.html',
  styleUrls: ['../schools/schools.css', './trainings.css'],
})
export class Trainings implements OnInit, OnDestroy {
  private readonly trainingService = inject(TrainingService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly schoolService = inject(SchoolService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly queryParams = toSignal(this.route.queryParamMap);
  protected readonly auth = inject(AuthService);
  protected readonly favorites = inject(FavoritesService);

  searchText = signal('');
  favoritesOnly = signal(false);
  favoriteSchoolsOnly = signal(false);
  subscribedSchoolsOnly = signal(false);
  upcomingOnly = signal(true);
  readonly mobileFiltersOpen = signal(false);
  readonly catalogParams = computed(() => ({
    q: this.searchText().trim() || null,
    terminy: this.upcomingOnly() ? null : 'wszystkie',
  }));
  readonly detailParams = computed(() => {
    const params = this.catalogParams();
    return params.q || params.terminy ? { from: 'trainings', ...params } : null;
  });
  schools = signal<School[]>([]);
  schoolsError = signal(false);
  canManageSchools = signal(false);
  managedSchools = signal<School[]>([]);
  managementError = signal(false);
  trainingsFromApi = signal<Training[]>([]);
  page = signal(0);
  totalPages = signal(0);
  isLoading = signal(true);
  loadError = signal('');
  isAddTrainingOpen = signal(false);
  addTrainingError = signal<string | null>(null);
  addTrainingSuccess = signal('');
  private trainingSubmissionCount = 1;
  savingTraining = signal(false);
  editingTraining = signal<Training | null>(null);
  readonly selectedSchoolForNewTraining = signal<number | null>(null);
  readonly pendingDeleteTraining = signal<Training | null>(null);
  readonly deleteTrainingBusy = signal(false);
  readonly deleteTrainingError = signal('');
  readonly cancellationMessage = signal('');
  private searchTimer?: ReturnType<typeof setTimeout>;
  private requestVersion = 0;
  private lastUserId: number | null = this.auth.currentUser()?.id ?? null;

  trainings = computed(() => {
    const items = this.trainingsFromApi();
    if (!this.favoritesOnly() || !this.favorites.loaded()) return items;
    return items.filter((training) => this.favorites.has('training', training.id));
  });

  constructor() {
    effect((onCleanup) => {
      const user = this.auth.currentUser();
      const userId = user?.id ?? null;
      if (userId !== this.lastUserId) {
        this.lastUserId = userId;
        this.trainingsFromApi.set([]);
        this.favoritesOnly.set(false);
        this.favoriteSchoolsOnly.set(false);
        this.subscribedSchoolsOnly.set(false);
        this.pendingDeleteTraining.set(null);
        this.deleteTrainingBusy.set(false);
        this.deleteTrainingError.set('');
        untracked(() => this.loadTrainings());
      }
      this.managedSchools.set([]);
      this.canManageSchools.set(false);
      this.managementError.set(false);
      if (!user) return;
      const request = this.schoolService.mine$().subscribe({
        next: (schools) => {
          this.managedSchools.set(schools);
          const allowed = schools.length > 0 || user.role === 'SUPER_ADMIN';
          this.canManageSchools.set(allowed);
        },
        error: () => this.managementError.set(true),
      });
      onCleanup(() => request.unsubscribe());
    });
    effect(() => {
      if (this.queryParams()?.get('new') !== '1' || !this.canManageSchools()) return;
      const schoolId = Number(this.queryParams()?.get('schoolId'));
      const selectedSchool = this.managedSchools().some((school) => school.id === schoolId)
        ? schoolId
        : null;
      if (!this.savingTraining()) this.openAddTraining(selectedSchool);
      untracked(() =>
        this.router.navigate([], {
          relativeTo: this.route,
          queryParams: { new: null, schoolId: null },
          queryParamsHandling: 'merge',
          replaceUrl: true,
        }),
      );
    });
  }

  ngOnInit(): void {
    const params = this.queryParams();
    this.searchText.set(params?.get('q')?.slice(0, 200) ?? '');
    this.upcomingOnly.set(params?.get('terminy') !== 'wszystkie');
    this.loadTrainings();
    this.loadSchools();
  }

  ngOnDestroy(): void {
    clearTimeout(this.searchTimer);
    this.requestVersion++;
  }

  canManageTraining(schoolId: number): boolean {
    return (
      this.auth.currentUser()?.role === 'SUPER_ADMIN' ||
      this.managedSchools().some((school) => school.id === schoolId)
    );
  }

  loadSchools(): void {
    this.schoolsError.set(false);
    this.schoolService.all$().subscribe({
      next: (schools) => this.schools.set(schools),
      error: () => this.schoolsError.set(true),
    });
  }

  schoolFor(id: number): School | null {
    return this.schools().find((school) => school.id === id) ?? null;
  }

  loadTrainings(): void {
    this.loadPage(0);
  }

  retryTrainings(): void {
    if (this.totalPages() > 0) this.loadMore();
    else this.loadTrainings();
  }

  search(query: string): void {
    this.searchText.set(query);
    clearTimeout(this.searchTimer);
    this.requestVersion++;
    this.trainingsFromApi.set([]);
    this.totalPages.set(0);
    this.isLoading.set(true);
    this.loadError.set('');
    this.searchTimer = setTimeout(() => this.loadPage(0), 250);
  }

  loadMore(): void {
    if (this.isLoading() || this.page() + 1 >= this.totalPages()) return;
    this.loadPage(this.page() + 1, true);
  }

  toggleFavorites(): void {
    if (!this.auth.currentUser()) return;
    this.favoritesOnly.set(!this.favoritesOnly());
    this.favoriteSchoolsOnly.set(false);
    this.subscribedSchoolsOnly.set(false);
    this.loadPage(0);
  }

  toggleTrainingFavorite(id: number): void {
    const refresh = this.favorites.has('training', id);
    this.favorites.toggle('training', id, () => {
      if (refresh && !this.destroyRef.destroyed && this.favoritesOnly()) this.loadPage(0);
    });
  }

  toggleFavoriteSchools(): void {
    if (!this.auth.currentUser()) return;
    this.favoriteSchoolsOnly.set(!this.favoriteSchoolsOnly());
    this.favoritesOnly.set(false);
    this.subscribedSchoolsOnly.set(false);
    this.loadPage(0);
  }

  toggleSubscribedSchools(): void {
    if (!this.auth.currentUser()) return;
    this.subscribedSchoolsOnly.set(!this.subscribedSchoolsOnly());
    this.favoriteSchoolsOnly.set(false);
    this.favoritesOnly.set(false);
    this.loadPage(0);
  }

  showAllTrainings(): void {
    if (!this.favoritesOnly() && !this.favoriteSchoolsOnly() && !this.subscribedSchoolsOnly())
      return;
    this.favoritesOnly.set(false);
    this.favoriteSchoolsOnly.set(false);
    this.subscribedSchoolsOnly.set(false);
    this.loadPage(0);
  }

  clearFilters(): void {
    this.searchText.set('');
    this.favoritesOnly.set(false);
    this.favoriteSchoolsOnly.set(false);
    this.subscribedSchoolsOnly.set(false);
    this.upcomingOnly.set(true);
    this.loadPage(0);
  }

  setUpcomingOnly(value: boolean): void {
    if (this.upcomingOnly() === value) return;
    this.upcomingOnly.set(value);
    this.loadPage(0);
  }

  private loadPage(page: number, append = false): void {
    clearTimeout(this.searchTimer);
    const requestVersion = ++this.requestVersion;
    if (!append) {
      this.trainingsFromApi.set([]);
      this.totalPages.set(0);
      if (this.route.snapshot?.routeConfig?.path === 'trainings') {
        void this.router.navigate([], {
          relativeTo: this.route,
          queryParams: this.catalogParams(),
          queryParamsHandling: 'merge',
          replaceUrl: true,
        });
      }
    }
    this.isLoading.set(true);
    this.loadError.set('');

    this.trainingService
      .search$(
        this.searchText(),
        page,
        20,
        this.favoritesOnly(),
        this.favoriteSchoolsOnly(),
        this.subscribedSchoolsOnly(),
        this.upcomingOnly(),
      )
      .subscribe({
        next: (result) => {
          if (requestVersion !== this.requestVersion) return;
          this.trainingsFromApi.set(
            append ? [...this.trainingsFromApi(), ...result.items] : result.items,
          );
          this.page.set(result.page);
          this.totalPages.set(result.totalPages);
          this.isLoading.set(false);
        },
        error: () => {
          if (requestVersion !== this.requestVersion) return;
          this.isLoading.set(false);
          this.loadError.set('Nie udało się pobrać treningów.');
        },
      });
  }

  openAddTraining(schoolId: number | null = null): void {
    this.addTrainingError.set(null);
    this.editingTraining.set(null);
    this.selectedSchoolForNewTraining.set(schoolId);
    this.isAddTrainingOpen.set(true);
  }

  openEditTraining(training: Training): void {
    this.addTrainingError.set(null);
    this.selectedSchoolForNewTraining.set(null);
    this.editingTraining.set(training);
    this.isAddTrainingOpen.set(true);
  }

  closeAddTraining(): void {
    if (this.savingTraining()) return;
    this.isAddTrainingOpen.set(false);
    this.editingTraining.set(null);
  }

  saveTraining(submission: TrainingFormSubmission): void {
    const training = this.editingTraining();
    if (training) {
      this.updateTraining(training.id, submission);
      return;
    }
    this.addTraining(submission);
  }

  private updateTraining(id: number, submission: TrainingFormSubmission): void {
    if (this.savingTraining()) return;
    this.savingTraining.set(true);
    this.addTrainingError.set(null);
    this.trainingService.updateTraining$(id, submission.training).subscribe({
      next: () => {
        if (!submission.image) {
          this.finishUpdatingTraining();
          return;
        }
        this.trainingService.uploadTrainingImage$(id, submission.image).subscribe({
          next: () => this.finishUpdatingTraining(),
          error: (error) => {
            this.finishUpdatingTraining();
            const message = error.error?.image ?? error.error?.message;
            this.addTrainingError.set(
              message
                ? `Trening został zapisany, ale zdjęcie nie zostało przesłane: ${message}`
                : 'Trening został zapisany, ale zdjęcie nie zostało przesłane.',
            );
          },
        });
      },
      error: (error) => {
        this.savingTraining.set(false);
        this.addTrainingError.set(error.error?.message ?? 'Nie udało się zapisać treningu.');
      },
    });
  }

  private finishUpdatingTraining(): void {
    this.savingTraining.set(false);
    this.closeAddTraining();
    this.loadTrainings();
  }

  addTraining(submission: TrainingFormSubmission): void {
    if (this.savingTraining()) return;
    this.savingTraining.set(true);
    this.addTrainingError.set(null);
    this.addTrainingSuccess.set('');
    this.trainingSubmissionCount = submission.training.repeatCount ?? 1;
    this.trainingService.addTraining$(submission.training).subscribe({
      next: (savedTraining) => {
        if (!submission.image) {
          this.finishAddingTraining();
          return;
        }

        this.trainingService.uploadTrainingImage$(savedTraining.id, submission.image).subscribe({
          next: () => this.finishAddingTraining(),
          error: (error) => {
            const message = error.error?.image ?? error.error?.message;
            this.finishAddingTraining();
            this.addTrainingError.set(
              message
                ? `Trening został zapisany, ale zdjęcie nie zostało przesłane: ${message}`
                : 'Trening został zapisany, ale zdjęcie nie zostało przesłane.',
            );
          },
        });
      },
      error: (error) => {
        this.savingTraining.set(false);
        const message = error.error?.message;
        this.addTrainingError.set(message ?? 'Nie udało się zapisać treningu.');
      },
    });
  }

  private finishAddingTraining(): void {
    this.savingTraining.set(false);
    const count = this.trainingSubmissionCount;
    this.addTrainingSuccess.set(count > 1 ? `Dodano cykl ${count} treningów.` : 'Dodano trening.');
    this.trainingSubmissionCount = 1;
    this.closeAddTraining();
    this.loadTrainings();
  }

  deleteTraining(id: number): void {
    if (this.deleteTrainingBusy() || this.pendingDeleteTraining()) return;
    const training = this.trainingsFromApi().find((item) => item.id === id);
    if (!training) return;
    this.deleteTrainingError.set('');
    this.cancellationMessage.set('');
    this.pendingDeleteTraining.set(training);
  }

  cancelDeleteTraining(): void {
    if (this.deleteTrainingBusy()) return;
    this.pendingDeleteTraining.set(null);
    this.deleteTrainingError.set('');
  }

  confirmDeleteTraining(): void {
    const training = this.pendingDeleteTraining();
    if (!training || this.deleteTrainingBusy()) return;
    this.deleteTrainingBusy.set(true);
    this.deleteTrainingError.set('');
    const message = this.cancellationMessage().trim();
    const request = message
      ? this.trainingService.deleteTraining(training.id, false, message)
      : this.trainingService.deleteTraining(training.id);
    request.subscribe({
      next: () => {
        this.deleteTrainingBusy.set(false);
        this.pendingDeleteTraining.set(null);
        this.loadTrainings();
      },
      error: () => {
        this.deleteTrainingBusy.set(false);
        this.deleteTrainingError.set('Nie udało się usunąć treningu. Spróbuj ponownie.');
      },
    });
  }
}
