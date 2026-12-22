import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  OnInit,
  signal,
  viewChild,
  WritableSignal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AuthService, profileImageUrl } from '../../features/auth/auth.service';
import { School, SchoolNews, schoolImageUrl } from '../../features/schools/school.model';
import { SchoolService } from '../../features/schools/school.service';
import { Training, trainingPriceLabel } from '../../features/trainings/training.model';
import { TrainingService } from '../../features/trainings/training.service';
import { AccessInvitation, AccessService } from '../../features/access/access.service';
import { Observable, Subscription } from 'rxjs';
import { Icon } from '../../shared/components/icon/icon';
import { PageResult } from '../../shared/page-result';
import { FavoriteKind, FavoritesService } from '../../shared/favorites.service';
import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Dog, DogPost, dogImageUrl, dogPostImageUrl } from '../../features/dogs/dog.model';
import { DogService } from '../../features/dogs/dog.service';
import { imageValidationError } from '../../shared/image-validation';
import { RetryNotice } from '../../shared/components/retry-notice/retry-notice';

const favoriteCategories = [
  { key: 'trainings', kind: 'training', label: 'Zajęcia', noun: 'treningów' },
  { key: 'schools', kind: 'school', label: 'Szkoły', noun: 'szkół' },
  { key: 'articles', kind: 'article', label: 'Artykuły', noun: 'artykułów' },
] as const;
type FavoriteCategory = (typeof favoriteCategories)[number]['key'];
interface FavoritePageState {
  page: number;
  total: number;
  loading: boolean;
  failedPage: number | null;
}

const initialFavoritePage: FavoritePageState = {
  page: 0,
  total: 0,
  loading: false,
  failedPage: null,
};

@Component({
  selector: 'app-me',
  imports: [RouterLink, FormsModule, Icon, DatePipe, RetryNotice],
  templateUrl: './me.html',
  styleUrl: './me.css',
})
export class Me implements OnInit {
  readonly savedOnly = inject(ActivatedRoute).snapshot.routeConfig?.path === 'saved';
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');
  private readonly editNameButton = viewChild<ElementRef<HTMLButtonElement>>('editNameButton');
  private readonly favoriteFilters = viewChild<ElementRef<HTMLElement>>('favoriteFilters');
  private readonly dogService = inject(DogService);
  private readonly http = inject(HttpClient);
  readonly dogs = signal<Dog[]>([]);
  readonly dogsLoading = signal(false);
  readonly dogsError = signal(false);
  readonly myStories = signal<DogPost[]>([]);
  readonly storiesLoading = signal(false);
  readonly storiesError = signal(false);
  readonly failedStoryImages = signal<Set<number>>(new Set());
  readonly storyImageUrl = dogPostImageUrl;
  readonly bookings = signal<
    {
      bookingId: number;
      trainingId: number;
      trainingTitle: string;
      dogName: string;
      startAt: string;
      status?: 'PENDING' | 'CONFIRMED' | 'DECLINED';
    }[]
  >([]);
  readonly bookingsLoading = signal(false);
  readonly bookingsError = signal(false);
  readonly managesSchools = signal(false);
  readonly dogImageUrl = dogImageUrl;
  protected editingName = signal(false);
  protected savingName = signal(false);
  protected nameError = signal('');
  protected nameInvalid = signal(false);
  protected displayName = '';
  protected readonly profileImageUrl = profileImageUrl;
  protected profileImageSaving = signal(false);
  protected profileImageError = signal('');
  protected profileImageMessage = signal('');
  protected nameMessage = signal('');

  protected uploadProfileImage(event: Event): void {
    const input = event.target as HTMLInputElement;
    const image = input.files?.[0];
    input.value = '';
    if (!image) return;
    const validationError = imageValidationError(image);
    if (validationError) {
      this.profileImageError.set(validationError);
      return;
    }
    this.profileImageSaving.set(true);
    this.profileImageError.set('');
    this.profileImageMessage.set('');
    this.auth
      .uploadProfileImage$(image)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.profileImageSaving.set(false);
          this.profileImageMessage.set('Zdjęcie profilowe zostało zmienione.');
        },
        error: () => {
          this.profileImageSaving.set(false);
          this.profileImageError.set('Nie udało się zmienić zdjęcia. Spróbuj ponownie.');
        },
      });
  }

  protected removeProfileImage(): void {
    if (this.profileImageSaving() || !this.auth.currentUser()?.profileImageKey) return;
    this.profileImageSaving.set(true);
    this.profileImageError.set('');
    this.profileImageMessage.set('');
    this.auth
      .removeProfileImage$()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.profileImageSaving.set(false);
          this.profileImageMessage.set('Zdjęcie profilowe zostało usunięte.');
        },
        error: () => {
          this.profileImageSaving.set(false);
          this.profileImageError.set('Nie udało się usunąć zdjęcia. Spróbuj ponownie.');
        },
      });
  }

  protected editName(): void {
    this.displayName = this.auth.currentUser()?.displayName ?? '';
    this.nameError.set('');
    this.nameInvalid.set(false);
    this.nameMessage.set('');
    this.editingName.set(true);
    afterNextRender(() => this.nameInput()?.nativeElement.focus(), { injector: this.injector });
  }

  protected closeNameEditor(): void {
    if (this.nameEditorHasFocus()) {
      afterNextRender(() => this.editNameButton()?.nativeElement.focus(), {
        injector: this.injector,
      });
    }
    this.editingName.set(false);
  }

  private nameEditorHasFocus(): boolean {
    const form = this.nameInput()?.nativeElement.form;
    const active = form?.ownerDocument.activeElement;
    return !!form && (active === form.ownerDocument.body || form.contains(active ?? null));
  }

  protected saveName(): void {
    if (this.savingName()) return;
    const name = this.displayName.trim();
    if (name.length < 2 || name.length > 100) {
      this.nameInvalid.set(true);
      this.nameError.set('Nazwa musi mieć od 2 do 100 znaków.');
      afterNextRender(() => this.nameInput()?.nativeElement.focus(), { injector: this.injector });
      return;
    }
    this.savingName.set(true);
    this.nameError.set('');
    this.nameInvalid.set(false);
    this.auth
      .updateDisplayName$(name)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.savingName.set(false);
          this.closeNameEditor();
          this.nameMessage.set('Zapisano nazwę profilu.');
        },
        error: () => {
          this.savingName.set(false);
          this.nameError.set('Nie udało się zapisać nazwy. Spróbuj ponownie.');
          if (this.nameEditorHasFocus()) {
            afterNextRender(() => this.nameInput()?.nativeElement.focus(), {
              injector: this.injector,
            });
          }
        },
      });
  }

  protected readonly trainingPriceLabel = trainingPriceLabel;
  protected readonly auth = inject(AuthService);
  protected readonly favorites = inject(FavoritesService);
  private readonly schoolsApi = inject(SchoolService);
  private readonly access = inject(AccessService);
  readonly invitations = signal<AccessInvitation[]>([]);
  readonly invitationError = signal('');
  readonly invitationLoadError = signal(false);
  readonly invitationBusy = signal(false);
  readonly invitationsLoading = signal(false);
  private readonly trainingsApi = inject(TrainingService);
  private readonly schools = signal<School[]>([]);
  private readonly trainings = signal<Training[]>([]);
  private readonly articles = signal<SchoolNews[]>([]);
  readonly favoriteSchools = this.schools.asReadonly();
  readonly favoriteTrainings = this.trainings.asReadonly();
  readonly favoriteArticles = this.articles.asReadonly();
  readonly visibleFavoriteSchools = computed(() =>
    this.favoriteSchools().filter(
      (item) => !this.favorites.loaded() || this.favorites.has('school', item.id),
    ),
  );
  readonly visibleFavoriteTrainings = computed(() =>
    this.favoriteTrainings().filter(
      (item) => !this.favorites.loaded() || this.favorites.has('training', item.id),
    ),
  );
  readonly visibleFavoriteArticles = computed(() =>
    this.favoriteArticles().filter(
      (item) => !this.favorites.loaded() || this.favorites.has('article', item.id),
    ),
  );
  readonly favoriteKind = signal<'all' | FavoriteCategory>('all');
  readonly favoriteState = signal<Record<FavoriteCategory, FavoritePageState>>({
    schools: initialFavoritePage,
    trainings: initialFavoritePage,
    articles: initialFavoritePage,
  });
  protected readonly favoritePageSize = 20;
  private readonly favoriteRequests: Partial<Record<FavoriteCategory, Subscription>> = {};
  protected readonly activeFavoriteCategories = computed(() => {
    const filter = this.favoriteKind();
    return filter === 'all'
      ? favoriteCategories
      : favoriteCategories.filter(({ key }) => key === filter);
  });
  protected readonly hasVisibleFavorites = computed(() => {
    const counts = {
      schools: this.visibleFavoriteSchools().length,
      trainings: this.visibleFavoriteTrainings().length,
      articles: this.visibleFavoriteArticles().length,
    };
    return this.activeFavoriteCategories().some(({ key }) => counts[key] > 0);
  });
  protected readonly favoritesSettled = computed(() =>
    this.activeFavoriteCategories().every(({ key }) => {
      const state = this.favoriteState()[key];
      return !state.loading && state.failedPage === null;
    }),
  );
  readonly failedFavoriteImages = signal<Set<string>>(new Set());
  readonly favoriteImageUrl = schoolImageUrl;

  articleImage(content: string | null | undefined): string | null {
    return (
      content?.match(
        /<img\b[^>]*?\bsrc\s*=\s*["'](\/api\/training-images\/[a-z0-9_-]+\.(?:jpg|jpeg|png|webp))["']/i,
      )?.[1] ?? null
    );
  }

  favoriteImageFailed(key: string): void {
    this.failedFavoriteImages.update((keys) => new Set([...keys, key]));
  }

  removeFavorite(kind: FavoriteKind, id: number, trigger?: HTMLButtonElement): void {
    if (trigger && trigger.ownerDocument.activeElement === trigger) {
      this.favoriteFilters()
        ?.nativeElement.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')
        ?.focus();
    }
    this.favorites.toggle(kind, id, () => {
      if (this.destroyRef.destroyed) return;
      const category = favoriteCategories.find((category) => category.kind === kind);
      if (category) this.loadFavoritePage(category.key, 0);
    });
  }

  ngOnInit(): void {
    if (this.savedOnly) {
      this.loadFavorites();
      return;
    }
    this.loadInvitations();
    this.loadFavorites();
    this.loadDogs();
    this.loadBookings();
    this.loadStories();
  }

  loadStories(): void {
    if (this.storiesLoading()) return;
    this.storiesLoading.set(true);
    this.storiesError.set(false);
    this.dogService
      .posts$(undefined, true)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (posts) => {
          this.myStories.set(posts);
          this.storiesLoading.set(false);
        },
        error: () => {
          this.storiesError.set(true);
          this.storiesLoading.set(false);
        },
      });
  }

  storyImageFailed(id: number): void {
    this.failedStoryImages.update((ids) => new Set([...ids, id]));
  }

  loadDogs(): void {
    if (this.dogsLoading()) return;
    this.dogsLoading.set(true);
    this.dogsError.set(false);
    this.dogService
      .mine$()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (dogs) => {
          this.dogs.set(dogs);
          this.dogsLoading.set(false);
        },
        error: () => {
          this.dogsError.set(true);
          this.dogsLoading.set(false);
        },
      });
  }

  loadBookings(): void {
    if (this.bookingsLoading()) return;
    this.bookingsLoading.set(true);
    this.bookingsError.set(false);
    this.http
      .get<{
        managesSchools: boolean;
        personalBookings: {
          bookingId: number;
          trainingId: number;
          trainingTitle: string;
          dogName: string;
          startAt: string;
          status?: 'PENDING' | 'CONFIRMED' | 'DECLINED';
        }[];
      }>('/api/my/home')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (summary) => {
          this.bookings.set(summary.personalBookings);
          this.managesSchools.set(summary.managesSchools);
          this.bookingsLoading.set(false);
        },
        error: () => {
          this.bookingsError.set(true);
          this.bookingsLoading.set(false);
        },
      });
  }

  loadFavorites(): void {
    for (const { key } of favoriteCategories) this.loadFavoritePage(key, 0);
  }

  loadMoreFavorites(category: FavoriteCategory): void {
    const { loading, failedPage, page } = this.favoriteState()[category];
    if (!loading) this.loadFavoritePage(category, failedPage ?? page + 1);
  }

  private loadFavoritePage(category: FavoriteCategory, page: number): void {
    const size = this.favoritePageSize;
    switch (category) {
      case 'schools':
        this.fetchFavoritePage(
          category,
          page,
          this.schools,
          this.schoolsApi.search$('', page, size, true),
        );
        break;
      case 'trainings':
        this.fetchFavoritePage(
          category,
          page,
          this.trainings,
          this.trainingsApi.search$('', page, size, true),
        );
        break;
      case 'articles':
        this.fetchFavoritePage(
          category,
          page,
          this.articles,
          this.schoolsApi.searchNews$('', page, size, true),
        );
        break;
    }
  }

  private fetchFavoritePage<T extends { id: number }>(
    category: FavoriteCategory,
    page: number,
    items: WritableSignal<T[]>,
    request: Observable<PageResult<T>>,
  ): void {
    this.favoriteRequests[category]?.unsubscribe();
    const update = (patch: Partial<FavoritePageState>) => {
      this.favoriteState.update((states) => ({
        ...states,
        [category]: { ...states[category], ...patch },
      }));
    };
    update({ loading: true, failedPage: null });
    this.favoriteRequests[category] = request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ items: result, page: loadedPage, totalItems }) => {
        items.update((previous) => {
          if (page === 0) return result;
          const ids = new Set(previous.map(({ id }) => id));
          return [...previous, ...result.filter(({ id }) => !ids.has(id))];
        });
        update({ page: loadedPage, total: totalItems, loading: false });
      },
      error: () => update({ loading: false, failedPage: page }),
    });
  }

  loadInvitations(): void {
    if (this.invitationsLoading()) return;
    this.invitationsLoading.set(true);
    this.invitationError.set('');
    this.invitationLoadError.set(false);
    this.access
      .pending()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (invitations) => {
          this.invitations.set(invitations);
          this.invitationsLoading.set(false);
        },
        error: () => {
          this.invitationsLoading.set(false);
          this.invitationLoadError.set(true);
          this.invitationError.set('Nie udało się pobrać zaproszeń.');
        },
      });
  }

  respond(invitation: AccessInvitation, accept: boolean): void {
    if (this.invitationBusy()) return;
    this.invitationBusy.set(true);
    this.invitationError.set('');
    this.invitationLoadError.set(false);
    (accept ? this.access.accept(invitation) : this.access.revoke(invitation))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.invitationBusy.set(false);
          this.invitations.update((items) =>
            items.filter((item) => item.type !== invitation.type || item.id !== invitation.id),
          );
          if (accept && invitation.type === 'DOG') this.loadDogs();
          if (accept && invitation.type === 'SCHOOL') this.loadBookings();
        },
        error: () => {
          this.invitationBusy.set(false);
          this.invitationError.set('Nie udało się odpowiedzieć na zaproszenie. Spróbuj ponownie.');
        },
      });
  }

  protected canManageSchools(): boolean {
    const role = this.auth.currentUser()?.role;
    return this.managesSchools() || role === 'SCHOOL_ADMIN' || role === 'SUPER_ADMIN';
  }
}
