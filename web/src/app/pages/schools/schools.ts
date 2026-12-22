import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  OnDestroy,
  OnInit,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChildren,
} from '@angular/core';
import { ActivatedRoute, PRIMARY_OUTLET, Router, RouterLink } from '@angular/router';
import { SchoolService } from '../../features/schools/school.service';
import {
  School,
  SchoolNews,
  schoolImageUrl,
  schoolProfileImageKey,
} from '../../features/schools/school.model';
import { AuthService } from '../../features/auth/auth.service';
import { FavoritesService } from '../../shared/favorites.service';
import { ProfileTextPipe } from '../../shared/components/profile-editor/profile-text.pipe';
import { Icon } from '../../shared/components/icon/icon';
import { RetryNotice } from '../../shared/components/retry-notice/retry-notice';
import { articlePlainText, articleReadingMinutes } from '../../shared/article-text';

@Component({
  selector: 'app-schools',
  imports: [RouterLink, ProfileTextPipe, Icon, RetryNotice],
  templateUrl: './schools.html',
  styleUrl: './schools.css',
})
export class Schools implements OnInit, OnDestroy {
  private readonly schools = inject(SchoolService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly router = inject(Router, { optional: true });
  private readonly injector = inject(Injector);
  private readonly schoolLinks = viewChildren<ElementRef<HTMLAnchorElement>>('schoolResult');
  private readonly navigation = this.router?.currentNavigation();
  private readonly previousCatalogProfile =
    this.navigation?.trigger === 'popstate' ? this.navigation.previousNavigation : null;
  private readonly returnState =
    this.previousCatalogProfile?.extras.state ?? this.navigation?.extras.state;
  private returningTo = this.catalogTarget();
  protected readonly catalogState = computed(() => ({
    schoolCatalogPage: this.page(),
    schoolCatalogFavorites: this.favoritesOnly(),
  }));
  protected readonly auth = inject(AuthService);
  protected readonly favorites = inject(FavoritesService);
  protected readonly schoolImageUrl = schoolImageUrl;
  protected readonly profileImageKey = schoolProfileImageKey;
  readonly items = signal<School[]>([]);
  readonly query = signal('');
  readonly city = signal('');
  readonly catalogParams = computed(() => ({
    q: this.query().trim() || null,
    miasto: this.city().trim() || null,
  }));
  readonly detailParams = computed(() => ({ from: 'schools', ...this.catalogParams() }));
  readonly favoritesOnly = signal(false);
  readonly page = signal(0);
  readonly totalPages = signal(0);
  readonly totalItems = signal(0);
  readonly featuredArticles = signal<SchoolNews[]>([]);
  readonly featuredArticleCards = computed(() =>
    this.featuredArticles().map((article) => {
      const text = articlePlainText(article.content);
      return {
        ...article,
        preview: text.length > 105 ? `${text.slice(0, 102).trimEnd()}…` : text,
        readingMinutes: articleReadingMinutes(article.content),
      };
    }),
  );
  readonly featuredArticlesLoading = signal(true);
  readonly featuredArticlesError = signal(false);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly failedImages = signal<Set<string>>(new Set());
  readonly activityFilters = ['Agility', 'Posłuszeństwo', 'Kursy', 'Zajęcia grupowe'];
  private searchTimer?: ReturnType<typeof setTimeout>;
  private requestVersion = 0;
  private lastUserId: number | null = this.auth.currentUser()?.id ?? null;
  readonly filteredItems = computed(() => {
    const items = this.items();
    if (!this.favoritesOnly() || !this.favorites.loaded()) return items;
    return items.filter((school) => this.favorites.has('school', school.id));
  });
  constructor() {
    effect(() => {
      const userId = this.auth.currentUser()?.id ?? null;
      if (userId === this.lastUserId) return;
      this.lastUserId = userId;
      this.favoritesOnly.set(false);
      this.items.set([]);
      untracked(() => this.load(0));
    });
  }
  ngOnInit(): void {
    const params = this.route?.snapshot?.queryParamMap;
    this.query.set(params?.get('q')?.slice(0, 200) ?? '');
    this.city.set(params?.get('miasto')?.slice(0, 200) ?? '');
    if (this.returningTo && this.auth.currentUser()) {
      this.favoritesOnly.set(this.returnState?.['schoolCatalogFavorites'] === true);
    }
    this.load(0);
    this.loadFeaturedArticles();
  }

  ngOnDestroy(): void {
    clearTimeout(this.searchTimer);
    this.requestVersion++;
  }

  search(query: string): void {
    this.query.set(query);
    this.scheduleSearch();
  }

  searchCity(city: string): void {
    this.city.set(city);
    this.scheduleSearch();
  }

  private scheduleSearch(): void {
    this.returningTo = undefined;
    clearTimeout(this.searchTimer);
    this.requestVersion++;
    this.clearResults();
    this.loading.set(true);
    this.error.set('');
    this.searchTimer = setTimeout(() => this.load(0), 250);
  }

  chooseActivity(activity: string): void {
    this.search(activity);
  }

  showAllSchools(): void {
    this.favoritesOnly.set(false);
    this.search('');
  }

  clearFilters(): void {
    this.city.set('');
    this.showAllSchools();
  }

  submitSearch(): void {
    clearTimeout(this.searchTimer);
    this.load(0);
  }

  activityTags(school: School): string[] {
    return [
      ...new Set(
        (school.activities ?? '')
          .replace(/<[^>]*>/g, ' ')
          .split(/[;,\n·|]+/)
          .map((item) => item.trim())
          .filter((item) => item.length > 1),
      ),
    ].slice(0, 3);
  }

  schoolMapUrl(address: string): string {
    return `https://www.openstreetmap.org/search?query=${encodeURIComponent(address)}`;
  }

  loadMore(): void {
    if (this.loading() || this.page() + 1 >= this.totalPages()) return;
    this.load(this.page() + 1, true);
  }

  toggleFavorites(): void {
    if (!this.auth.currentUser()) return;
    this.returningTo = undefined;
    this.favoritesOnly.set(!this.favoritesOnly());
    this.load(0);
  }

  toggleSchoolFavorite(id: number): void {
    const refresh = this.favorites.has('school', id);
    this.favorites.toggle('school', id, () => {
      if (refresh && !this.destroyRef.destroyed && this.favoritesOnly()) this.load(0);
    });
  }

  retry(): void {
    if (this.totalPages() > 0) this.loadMore();
    else this.load(0);
  }

  private clearResults(): void {
    this.items.set([]);
    this.totalPages.set(0);
    this.totalItems.set(0);
  }

  private load(page: number, append = false): void {
    clearTimeout(this.searchTimer);
    const requestVersion = ++this.requestVersion;
    if (!append) {
      this.clearResults();
      if (this.route?.snapshot?.routeConfig?.path === 'schools') {
        void this.router?.navigate([], {
          relativeTo: this.route,
          queryParams: this.catalogParams(),
          queryParamsHandling: 'merge',
          replaceUrl: true,
        });
      }
    }
    this.loading.set(true);
    this.error.set('');
    const result$ = this.city()
      ? this.schools.search$(this.query(), page, 20, this.favoritesOnly(), this.city())
      : this.schools.search$(this.query(), page, 20, this.favoritesOnly());
    result$.subscribe({
      next: (result) => {
        if (requestVersion !== this.requestVersion) return;
        this.items.set(append ? [...this.items(), ...result.items] : result.items);
        this.page.set(result.page);
        this.totalPages.set(result.totalPages);
        this.totalItems.set(result.totalItems);
        this.loading.set(false);
        this.restoreSchool();
      },
      error: () => {
        if (requestVersion !== this.requestVersion) return;
        this.loading.set(false);
        this.error.set('Nie udało się pobrać szkół.');
      },
    });
  }

  private restoreSchool(): void {
    const slug = this.returningTo;
    if (!slug) return;
    if (this.items().some((school) => school.slug === slug)) {
      this.returningTo = undefined;
      afterNextRender(
        () => {
          const link = this.schoolLinks()
            .map((result) => result.nativeElement)
            .find((result) => result.dataset['schoolResult'] === slug);
          link?.focus({ preventScroll: true });
          link?.scrollIntoView({ block: 'center' });
        },
        { injector: this.injector },
      );
    } else if (
      this.page() < Number(this.returnState?.['schoolCatalogPage']) &&
      this.page() + 1 < this.totalPages()
    ) {
      this.loadMore();
    } else {
      this.returningTo = undefined;
    }
  }

  private catalogTarget(): string | undefined {
    const target = this.returnState?.['schoolCatalogTarget'];
    if (typeof target === 'string') return target;
    const previousUrl = this.previousCatalogProfile?.finalUrl;
    const segments = previousUrl?.root.children[PRIMARY_OUTLET]?.segments;
    if (
      previousUrl?.queryParams['from'] === 'schools' &&
      segments?.length === 2 &&
      segments[0].path === 'schools'
    ) {
      return segments[1].path;
    }
    return undefined;
  }

  private loadFeaturedArticles(): void {
    if (!this.schools.searchNews$) {
      this.featuredArticlesLoading.set(false);
      return;
    }
    this.featuredArticlesLoading.set(true);
    this.featuredArticlesError.set(false);
    this.schools.searchNews$('', 0, 3).subscribe({
      next: (result) => {
        this.featuredArticles.set(result.items);
        this.featuredArticlesLoading.set(false);
      },
      error: () => {
        this.featuredArticlesError.set(true);
        this.featuredArticlesLoading.set(false);
      },
    });
  }

  imageFailed(key: string): void {
    this.failedImages.update((keys) => new Set([...keys, key]));
  }
}
