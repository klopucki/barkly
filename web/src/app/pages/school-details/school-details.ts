import {
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  HostListener,
  SecurityContext,
  ViewChild,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { DomSanitizer } from '@angular/platform-browser';
import { catchError, combineLatest, of, startWith, Subject, switchMap } from 'rxjs';
import { ImageLightbox } from '../../shared/components/image-lightbox/image-lightbox';
import { ProfileEditor } from '../../shared/components/profile-editor/profile-editor';
import { ProfileTextPipe } from '../../shared/components/profile-editor/profile-text.pipe';
import { imageValidationError } from '../../shared/image-validation';
import { FormsModule, NgForm } from '@angular/forms';
import {
  School,
  SchoolNews,
  schoolImageUrl,
  schoolProfileImageKey,
} from '../../features/schools/school.model';
import { SchoolService } from '../../features/schools/school.service';
import { MessageForm } from '../../features/notifications/message-form/message-form';
import { AuthService } from '../../features/auth/auth.service';
import { SessionDraftService } from '../../features/auth/session-draft.service';
import { Training } from '../../features/trainings/training.model';
import { TrainingService } from '../../features/trainings/training.service';
import { TrainingCard } from '../../features/trainings/components/training-card/training-card';
import { FavoritesService } from '../../shared/favorites.service';
import { GalleryImage, ImageGallery } from '../../shared/components/image-gallery/image-gallery';
import { Modal } from '../../shared/components/modal/modal';
import { ManageAccess } from '../../features/access/manage-access';
import { Icon } from '../../shared/components/icon/icon';
import { RetryNotice } from '../../shared/components/retry-notice/retry-notice';
import {
  TrainingForm,
  TrainingFormSubmission,
} from '../../features/trainings/components/training-form/training-form';

interface ArticleDraft {
  articleId: number | null;
  title: string;
  content: string;
  active: boolean;
}

@Component({
  selector: 'app-school-details',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    ImageGallery,
    ImageLightbox,
    Modal,
    ManageAccess,
    TrainingForm,
    MessageForm,
    TrainingCard,
    ProfileEditor,
    ProfileTextPipe,
    Icon,
    RetryNotice,
  ],
  templateUrl: './school-details.html',
  styleUrl: './school-details.css',
})
export class SchoolDetails implements OnInit {
  protected readonly favorites = inject(FavoritesService);
  private readonly http = inject(HttpClient);
  private readonly sanitizer = inject(DomSanitizer);
  readonly subscribed = signal(false);
  readonly subscriptionLoading = signal(false);
  readonly subscriptionResolved = signal(false);
  readonly subscriptionError = signal('');
  readonly subscriptionMessage = signal('');
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly catalogState = this.router.currentNavigation()?.extras.state;
  protected readonly catalogReturnState = computed(() => ({
    schoolCatalogTarget: this.school()?.slug,
    schoolCatalogPage: this.catalogState?.['schoolCatalogPage'],
    schoolCatalogFavorites: this.catalogState?.['schoolCatalogFavorites'],
  }));
  private readonly destroyRef = inject(DestroyRef);
  private readonly queryParams = toSignal(this.route.queryParamMap);
  readonly catalogReturnParams = computed(() => {
    const params = this.queryParams();
    return params?.get('from') === 'schools'
      ? { q: params.get('q'), miasto: params.get('miasto') }
      : null;
  });
  private readonly service = inject(SchoolService);
  protected readonly auth = inject(AuthService);
  private readonly sessionDraft = inject(SessionDraftService);
  private readonly trainingsService = inject(TrainingService);
  readonly school = signal<School | null>(null);
  readonly schoolLoadError = signal<'not-found' | 'unavailable' | null>(null);
  private readonly schoolRetry = new Subject<void>();
  readonly news = signal<SchoolNews[]>([]);
  readonly newsLoading = signal(false);
  readonly newsError = signal(false);
  private newsRequestVersion = 0;
  private trainingsRequestVersion = 0;
  private schoolContextVersion = 0;
  private newsSessionUserId: number | null = this.auth.currentUser()?.id ?? null;
  readonly canManage = signal(false);
  readonly managementResolved = signal(false);
  readonly managementError = signal(false);
  private readonly managementRetry = signal(0);
  readonly galleryLoading = signal(false);
  readonly galleryError = signal('');
  readonly profileImageLoading = signal(false);
  readonly profileImageError = signal('');
  readonly failedProfileImage = signal<string | null>(null);
  readonly enlargedImage = signal<string | null>(null);
  readonly shareMessage = signal('');
  readonly historyImageLoading = signal(false);
  readonly historyImageError = signal('');
  readonly sentMessages = signal<
    { id: number; message: string; link: string; createdAt: string }[]
  >([]);
  private readonly failedSentMessagesPage = signal<number | null>(null);
  readonly sentMessagesError = computed(() =>
    this.failedSentMessagesPage() === null ? '' : 'Nie udało się pobrać historii powiadomień.',
  );
  readonly sentMessagesPage = signal(0);
  readonly hasMoreSentMessages = signal(false);
  readonly loadingSentMessages = signal(false);
  readonly trainings = signal<Training[]>([]);
  readonly upcomingTrainings = computed(() =>
    this.trainings()
      .filter((training) => new Date(training.startAt).getTime() >= Date.now())
      .sort((left, right) => left.startAt.localeCompare(right.startAt))
      .slice(0, 2),
  );
  readonly trainingsLoading = signal(false);
  readonly trainingsError = signal(false);
  readonly activeTab = signal<'about' | 'trainings' | 'news' | 'notifications'>('about');
  protected readonly imageUrl = schoolImageUrl;
  protected readonly profileImageKey = schoolProfileImageKey;
  schoolMapUrl(address: string): string {
    return `https://www.openstreetmap.org/search?query=${encodeURIComponent(address)}`;
  }
  async shareSchool(): Promise<void> {
    const school = this.school();
    if (!school) return;
    const url = new URL('/schools/' + school.slug, window.location.origin).href;
    this.shareMessage.set('');
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: school.name,
          text: `Poznaj szkołę ${school.name} w Barkly`,
          url,
        });
        if (this.school()?.id === school.id)
          this.shareMessage.set('Profil szkoły został udostępniony.');
        return;
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') return;
        if (this.school()?.id !== school.id) return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      if (this.school()?.id === school.id)
        this.shareMessage.set('Link do profilu został skopiowany.');
    } catch {
      if (this.school()?.id === school.id)
        this.shareMessage.set('Nie udało się skopiować linku. Skopiuj adres z paska przeglądarki.');
    }
  }
  readonly galleryImages = computed<GalleryImage[]>(
    () =>
      this.school()?.images.map((image) => ({
        src: schoolImageUrl(image.imageKey),
        alt: this.school()!.name,
      })) ?? [],
  );
  readonly articleImageLoading = signal(false);
  readonly articleSaving = signal(false);
  readonly articlePreview = signal(false);
  private articleEditorVersion = 0;
  private savedArticleRange: Range | null = null;
  readonly selectedArticleImage = signal<HTMLImageElement | null>(null);
  articleTitle = '';
  articleContent = '';
  articleActive = true;
  protected articleDraftRestored = false;
  editingArticle: SchoolNews | null = null;
  error = '';
  showArticleDialog = false;
  showSchoolEdit = false;
  showSchoolAccess = false;
  savingSchool = false;
  readonly schoolEditError = signal('');
  schoolForm = {
    name: '',
    address: '',
    krs: '',
    description: '',
    activities: '',
    history: '',
  };

  readonly isAddTrainingOpen = signal(false);
  readonly addTrainingError = signal<string | null>(null);
  readonly savingTraining = signal(false);
  @ViewChild('editor') private editor?: ElementRef<HTMLElement>;
  constructor() {
    this.sessionDraft.watch(() => {
      const school = this.school();
      if (!school || !this.canManage() || !this.showArticleDialog) return;
      const original = this.editingArticle;
      if (
        this.articleTitle === (original?.title ?? '') &&
        this.articleContent === (original?.content ?? '') &&
        this.articleActive === (original?.active ?? true)
      )
        return;
      const value: ArticleDraft = {
        articleId: original?.id ?? null,
        title: this.articleTitle,
        content: this.articleContent,
        active: this.articleActive,
      };
      return { scope: `school-article:${school.id}`, value };
    });
    effect(() => {
      const tab = this.queryParams()?.get('tab');
      if (tab === 'about' || tab === 'trainings' || tab === 'news') this.activeTab.set(tab);
    });
    effect((onCleanup) => {
      const school = this.school();
      const user = this.auth.currentUser();
      this.subscribed.set(false);
      this.subscriptionResolved.set(false);
      this.subscriptionLoading.set(false);
      this.subscriptionError.set('');
      this.subscriptionMessage.set('');
      if (!school || !user) return;
      const request = untracked(() => this.loadSubscription());
      onCleanup(() => request?.unsubscribe());
    });
    effect(() => {
      if (
        this.queryParams()?.get('newArticle') !== '1' ||
        !this.school() ||
        this.school()?.slug !== this.route.snapshot.paramMap.get('slug') ||
        !this.managementResolved()
      )
        return;
      if (this.canManage()) {
        this.activeTab.set('news');
        this.openArticleDialog();
      }
      this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { newArticle: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });
    effect(() => {
      if (
        this.queryParams()?.get('edit') !== '1' ||
        !this.school() ||
        this.school()?.slug !== this.route.snapshot.paramMap.get('slug') ||
        !this.managementResolved()
      )
        return;
      if (this.canManage()) this.openSchoolEdit();
      this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { edit: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });
    effect((onCleanup) => {
      const user = this.auth.currentUser();
      const school = this.school();
      this.managementRetry();
      this.managementError.set(false);
      const userId = user?.id ?? null;
      if (this.newsSessionUserId !== userId) {
        this.newsSessionUserId = userId;
        this.resetSchoolActions();
        this.articleSaving.set(false);
        untracked(() => this.closeArticleDialog());
        this.newsRequestVersion++;
        this.news.set([]);
        if (school) this.loadNews();
      }
      if (!user || !school) {
        this.canManage.set(false);
        this.managementResolved.set(!!school);
        return;
      }
      this.canManage.set(false);
      this.managementResolved.set(false);
      const request = this.service
        .mine$()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (mine) => {
            if (this.school()?.id !== school.id || this.auth.currentUser()?.id !== user.id) return;
            const manages = mine.some((item) => item.id === school.id);
            this.canManage.set(manages);
            this.managementResolved.set(true);
            if (manages) {
              this.loadNews(true);
              this.loadSentMessages();
            }
          },
          error: () => {
            if (this.school()?.id !== school.id || this.auth.currentUser()?.id !== user.id) return;
            this.canManage.set(false);
            this.managementResolved.set(false);
            this.managementError.set(true);
          },
        });
      onCleanup(() => request.unsubscribe());
    });
  }
  retryManagement(): void {
    this.managementRetry.update((value) => value + 1);
  }

  retrySchool(): void {
    this.schoolRetry.next();
  }

  ngOnInit() {
    combineLatest([this.route.paramMap, this.schoolRetry.pipe(startWith(undefined))])
      .pipe(
        switchMap(([params]) => {
          this.resetSchoolActions();
          this.shareMessage.set('');
          this.school.set(null);
          this.articleSaving.set(false);
          this.closeArticleDialog();
          this.newsRequestVersion++;
          this.trainingsRequestVersion++;
          this.news.set([]);
          this.newsError.set(false);
          this.schoolLoadError.set(null);
          this.trainings.set([]);
          this.trainingsError.set(false);
          this.canManage.set(false);
          this.managementResolved.set(false);
          return this.service.bySlug$(params.get('slug')!).pipe(
            catchError((error) => {
              this.schoolLoadError.set(error.status === 404 ? 'not-found' : 'unavailable');
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (s) => {
          if (!s) return;
          this.school.set(s);
          this.loadNews();
          this.loadTrainings(s.id);
        },
      });
  }

  private resetSchoolActions(): void {
    this.schoolContextVersion++;
    this.sentMessages.set([]);
    this.sentMessagesPage.set(0);
    this.hasMoreSentMessages.set(false);
    this.loadingSentMessages.set(false);
    this.failedSentMessagesPage.set(null);
    this.galleryLoading.set(false);
    this.galleryError.set('');
    this.profileImageLoading.set(false);
    this.profileImageError.set('');
    this.historyImageLoading.set(false);
    this.historyImageError.set('');
    this.savingSchool = false;
    this.showSchoolEdit = false;
    this.showSchoolAccess = false;
    this.schoolEditError.set('');
  }

  private loadNews(managed = false) {
    const school = this.school();
    if (!school) return;
    const userId = this.auth.currentUser()?.id ?? null;
    const requestVersion = ++this.newsRequestVersion;
    this.newsLoading.set(true);
    this.newsError.set(false);
    (managed ? this.service.managedNews$(school.id) : this.service.news$(school.id))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (n) => {
          if (
            requestVersion !== this.newsRequestVersion ||
            this.school()?.id !== school.id ||
            (this.auth.currentUser()?.id ?? null) !== userId
          )
            return;
          this.news.set(n);
          this.newsLoading.set(false);
          if (managed && userId !== null) {
            const draft = this.sessionDraft.take<ArticleDraft>(
              userId,
              `school-article:${school.id}`,
            );
            if (!draft) return;
            const article = n.find((item) => item.id === draft.articleId);
            if (draft.articleId !== null && !article) return;
            this.activeTab.set('news');
            this.openArticleDialog(article, draft);
          }
        },
        error: () => {
          if (
            requestVersion !== this.newsRequestVersion ||
            this.school()?.id !== school.id ||
            (this.auth.currentUser()?.id ?? null) !== userId
          )
            return;
          this.newsLoading.set(false);
          this.newsError.set(true);
        },
      });
  }
  retryNews(): void {
    this.loadNews(this.canManage());
  }
  loadTrainings(schoolId: number) {
    const requestVersion = ++this.trainingsRequestVersion;
    this.trainingsLoading.set(true);
    this.trainingsError.set(false);
    this.trainingsService
      .getTrainings$()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (trainings) => {
          if (this.school()?.id !== schoolId || requestVersion !== this.trainingsRequestVersion)
            return;
          this.trainings.set(trainings.filter((training) => training.schoolId === schoolId));
          this.trainingsLoading.set(false);
        },
        error: () => {
          if (this.school()?.id !== schoolId || requestVersion !== this.trainingsRequestVersion)
            return;
          this.trainingsLoading.set(false);
          this.trainingsError.set(true);
        },
      });
  }
  loadSentMessages(append = false): void {
    const school = this.school();
    if (!school || this.loadingSentMessages()) return;
    const page = append ? this.sentMessagesPage() + 1 : 0;
    const version = this.schoolContextVersion;
    const userId = this.auth.currentUser()?.id ?? null;
    this.loadingSentMessages.set(true);
    this.http
      .get<{ id: number; message: string; link: string; createdAt: string }[]>(
        `/api/schools/${school.id}/messages`,
        { params: { page } },
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (messages) => {
          if (
            version !== this.schoolContextVersion ||
            (this.auth.currentUser()?.id ?? null) !== userId
          )
            return;
          this.sentMessages.set(append ? [...this.sentMessages(), ...messages] : messages);
          this.sentMessagesPage.set(page);
          this.hasMoreSentMessages.set(messages.length === 30);
          this.loadingSentMessages.set(false);
          this.failedSentMessagesPage.set(null);
        },
        error: () => {
          if (
            version !== this.schoolContextVersion ||
            (this.auth.currentUser()?.id ?? null) !== userId
          )
            return;
          this.loadingSentMessages.set(false);
          this.failedSentMessagesPage.set(page);
        },
      });
  }

  retrySentMessages(): void {
    const page = this.failedSentMessagesPage();
    if (page !== null) this.loadSentMessages(page > 0);
  }

  uploadGalleryImage(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const school = this.school();
    if (!school || !file || this.galleryLoading()) return;
    const invalid = imageValidationError(file);
    if (invalid) {
      input.value = '';
      this.galleryError.set(invalid);
      return;
    }
    const version = this.schoolContextVersion;
    this.galleryLoading.set(true);
    this.galleryError.set('');
    this.service.uploadImage$(school.id, file, true).subscribe({
      next: (image) => {
        if (version !== this.schoolContextVersion) return;
        if (this.school()?.id === school.id)
          this.school.update((current) =>
            current ? { ...current, images: [...current.images, image] } : current,
          );
        this.galleryLoading.set(false);
        input.value = '';
      },
      error: () => {
        if (version !== this.schoolContextVersion) return;
        this.galleryError.set('Nie udało się dodać zdjęcia do galerii. Sprawdź format i rozmiar.');
        this.galleryLoading.set(false);
        input.value = '';
      },
    });
  }

  hideGalleryImage(imageId: number): void {
    const school = this.school();
    if (!school || this.galleryLoading()) return;
    const version = this.schoolContextVersion;
    this.galleryLoading.set(true);
    this.galleryError.set('');
    this.service.hideGalleryImage$(imageId).subscribe({
      next: (updated) => {
        if (version !== this.schoolContextVersion) return;
        if (this.school()?.id === school.id) this.school.set(updated);
        this.galleryLoading.set(false);
      },
      error: () => {
        if (version !== this.schoolContextVersion) return;
        this.galleryError.set('Nie udało się usunąć zdjęcia z galerii.');
        this.galleryLoading.set(false);
      },
    });
  }

  uploadProfileImage(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const school = this.school();
    if (!file || !school || this.profileImageLoading()) return;
    const invalid = imageValidationError(file);
    if (invalid) {
      input.value = '';
      this.profileImageError.set(invalid);
      return;
    }
    const version = this.schoolContextVersion;
    this.profileImageLoading.set(true);
    this.profileImageError.set('');
    this.service
      .uploadImage$(school.id, file, false)
      .pipe(
        switchMap((image) =>
          this.http.put<School>(`/api/schools/${school.id}/profile-image/${image.id}`, {}),
        ),
      )
      .subscribe({
        next: (updated) => {
          if (version !== this.schoolContextVersion) return;
          this.school.set(updated);
          this.profileImageLoading.set(false);
          input.value = '';
        },
        error: () => {
          if (version !== this.schoolContextVersion) return;
          this.profileImageLoading.set(false);
          input.value = '';
          this.profileImageError.set(
            'Nie udało się ustawić zdjęcia. Sprawdź format i rozmiar, a potem spróbuj ponownie.',
          );
        },
      });
  }

  uploadHistoryImage(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const school = this.school();
    if (!file || !school || this.historyImageLoading()) return;
    const invalid = imageValidationError(file);
    if (invalid) {
      input.value = '';
      this.historyImageError.set(invalid);
      return;
    }
    const version = this.schoolContextVersion;
    this.historyImageLoading.set(true);
    this.historyImageError.set('');
    this.service.uploadImage$(school.id, file, false).subscribe({
      next: (result) => {
        const imageId = (result as { id: number }).id;
        this.http.put<School>(`/api/schools/${school.id}/history-image/${imageId}`, {}).subscribe({
          next: (updated) => {
            if (version !== this.schoolContextVersion) return;
            this.school.set(updated);
            this.historyImageLoading.set(false);
            input.value = '';
          },
          error: () => {
            if (version !== this.schoolContextVersion) return;
            this.historyImageLoading.set(false);
            this.historyImageError.set(
              'Zdjęcie przesłano, ale nie udało się przypisać go do historii. Spróbuj ponownie.',
            );
            input.value = '';
          },
        });
      },
      error: () => {
        if (version !== this.schoolContextVersion) return;
        this.historyImageLoading.set(false);
        this.historyImageError.set(
          'Nie udało się dodać zdjęcia. Wybierz JPG lub PNG zgodny z wymaganiami.',
        );
        input.value = '';
      },
    });
  }

  removeHistoryImage(): void {
    const school = this.school();
    if (!school || this.historyImageLoading()) return;
    const version = this.schoolContextVersion;
    this.historyImageLoading.set(true);
    this.http.delete<School>(`/api/schools/${school.id}/history-image`).subscribe({
      next: (updated) => {
        if (version !== this.schoolContextVersion) return;
        this.school.set(updated);
        this.historyImageLoading.set(false);
        this.historyImageError.set('');
      },
      error: () => {
        if (version !== this.schoolContextVersion) return;
        this.historyImageLoading.set(false);
        this.historyImageError.set('Nie udało się usunąć zdjęcia z historii.');
      },
    });
  }

  openSchoolEdit(): void {
    const school = this.school();
    if (!school || !this.canManage()) return;
    this.schoolForm = {
      name: school.name,
      address: school.address,
      krs: school.krs ?? '',
      description: school.description,
      activities: school.activities,
      history: school.history ?? '',
    };
    this.schoolEditError.set('');
    this.showSchoolEdit = true;
  }

  protected submitSchoolEdit(validation: NgForm, element: HTMLFormElement): void {
    if (!this.canManage() || this.savingSchool) return;
    if (validation.invalid) {
      validation.form.markAllAsTouched();
      element.querySelector<HTMLElement>('input.ng-invalid')?.focus();
      return;
    }
    this.saveSchool();
  }

  saveSchool(): void {
    const school = this.school();
    if (!school || this.savingSchool) return;
    const version = this.schoolContextVersion;
    this.savingSchool = true;
    this.schoolEditError.set('');
    const form = this.schoolForm;
    this.service
      .update$(school.id, {
        name: form.name.trim(),
        address: form.address.trim(),
        krs: form.krs.trim() || null,
        description: form.description.trim(),
        activities: form.activities.trim(),
        history: form.history.trim(),
        pricing: school.pricing,
      })
      .subscribe({
        next: (updated) => {
          if (version !== this.schoolContextVersion) return;
          this.school.set(updated);
          this.savingSchool = false;
          this.showSchoolEdit = false;
        },
        error: () => {
          if (version !== this.schoolContextVersion) return;
          this.savingSchool = false;
          this.schoolEditError.set(
            'Nie udało się zapisać profilu. Sprawdź dane i spróbuj ponownie.',
          );
        },
      });
  }

  loadSubscription() {
    const school = this.school();
    const userId = this.auth.currentUser()?.id;
    if (!school || !userId || this.subscriptionLoading()) return;
    this.subscriptionLoading.set(true);
    this.subscriptionError.set('');
    this.subscriptionMessage.set('');
    return this.http.get<boolean>(`/api/my/school-subscriptions/${school.id}`).subscribe({
      next: (value) => {
        if (this.school()?.id !== school.id || this.auth.currentUser()?.id !== userId) return;
        this.subscribed.set(value);
        this.subscriptionResolved.set(true);
        this.subscriptionLoading.set(false);
      },
      error: () => {
        if (this.school()?.id !== school.id || this.auth.currentUser()?.id !== userId) return;
        this.subscriptionLoading.set(false);
        this.subscriptionError.set('Nie udało się pobrać subskrypcji.');
      },
    });
  }

  toggleSubscription(): void {
    const school = this.school();
    const userId = this.auth.currentUser()?.id;
    if (!school || !userId || !this.subscriptionResolved() || this.subscriptionLoading()) return;
    this.subscriptionLoading.set(true);
    this.subscriptionError.set('');
    this.subscriptionMessage.set('');
    const subscribed = this.subscribed();
    const url = `/api/my/school-subscriptions/${school.id}`;
    (subscribed ? this.http.delete<void>(url) : this.http.put<void>(url, {})).subscribe({
      next: () => {
        if (this.school()?.id !== school.id || this.auth.currentUser()?.id !== userId) return;
        this.subscribed.set(!subscribed);
        this.subscriptionLoading.set(false);
        this.subscriptionMessage.set(
          subscribed
            ? 'Subskrypcja szkoły została anulowana.'
            : 'Obserwujesz tę szkołę. Jej nowe zajęcia pojawią się w Społeczności.',
        );
      },
      error: () => {
        if (this.school()?.id !== school.id || this.auth.currentUser()?.id !== userId) return;
        this.subscriptionLoading.set(false);
        this.subscriptionError.set('Nie udało się zmienić subskrypcji. Spróbuj ponownie.');
      },
    });
  }
  setTab(tab: 'about' | 'trainings' | 'news' | 'notifications') {
    this.activeTab.set(tab);
    const urlTab = tab === 'about' || tab === 'notifications' ? null : tab;
    if ((this.queryParams()?.get('tab') ?? null) !== urlTab) {
      this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { tab: urlTab },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
  }
  openAddTraining(): void {
    this.addTrainingError.set(null);
    this.isAddTrainingOpen.set(true);
  }
  closeAddTraining(): void {
    if (this.savingTraining()) return;
    this.isAddTrainingOpen.set(false);
  }
  addTraining(submission: TrainingFormSubmission): void {
    if (this.savingTraining()) return;
    this.savingTraining.set(true);
    this.addTrainingError.set(null);
    this.trainingsService.addTraining$(submission.training).subscribe({
      next: (saved) => {
        if (!submission.image) {
          this.finishAddingTraining(saved);
          return;
        }
        this.trainingsService.uploadTrainingImage$(saved.id, submission.image).subscribe({
          next: (withImage) => this.finishAddingTraining(withImage),
          error: () => {
            this.finishAddingTraining(saved);
            this.addTrainingError.set('Trening zapisany, ale nie udało się przesłać zdjęcia.');
          },
        });
      },
      error: (error) => {
        this.savingTraining.set(false);
        this.addTrainingError.set(error.error?.message ?? 'Nie udało się dodać treningu.');
      },
    });
  }
  private finishAddingTraining(training: Training): void {
    this.savingTraining.set(false);
    this.loadTrainings(training.schoolId);
    this.closeAddTraining();
  }
  format(command: string, value?: string) {
    this.editor?.nativeElement.focus();
    document.execCommand(command, false, value);
    this.syncEditor();
  }
  addLink() {
    const url = window.prompt('Adres linku');
    if (url) this.format('createLink', url);
  }
  openArticleDialog(article?: SchoolNews, draft?: ArticleDraft) {
    this.error = '';
    this.editingArticle = article ?? null;
    this.articleTitle = draft?.title ?? article?.title ?? '';
    this.articleContent = draft?.content ?? article?.content ?? '';
    this.articleActive = draft?.active ?? article?.active ?? true;
    this.articleDraftRestored = !!draft;
    this.articleEditorVersion++;
    this.savedArticleRange = null;
    this.selectedArticleImage.set(null);
    this.articleImageLoading.set(false);
    this.articlePreview.set(false);
    this.showArticleDialog = true;
    const editorVersion = this.articleEditorVersion;
    if (this.articleContent)
      setTimeout(() => {
        if (this.showArticleDialog && editorVersion === this.articleEditorVersion && this.editor)
          this.editor.nativeElement.innerHTML =
            this.sanitizer.sanitize(SecurityContext.HTML, this.articleContent) ?? '';
      });
  }
  closeArticleDialog() {
    if (this.articleSaving()) return;
    this.articleEditorVersion++;
    this.savedArticleRange = null;
    this.selectedArticleImage.set(null);
    this.articleImageLoading.set(false);
    this.showArticleDialog = false;
  }
  @HostListener('document:selectionchange')
  rememberEditorSelection(): void {
    const editor = this.editor?.nativeElement;
    const selection = window.getSelection();
    if (
      editor &&
      selection?.rangeCount &&
      editor.contains(selection.anchorNode) &&
      editor.contains(selection.focusNode)
    ) {
      this.savedArticleRange = selection.getRangeAt(0).cloneRange();
    }
  }

  selectEditorImage(event: MouseEvent): void {
    const editor = this.editor?.nativeElement;
    const target = event.target;
    const previous = this.selectedArticleImage();
    previous?.removeAttribute('data-article-selected');
    if (target instanceof HTMLImageElement && editor?.contains(target)) {
      target.setAttribute('data-article-selected', 'true');
      this.selectedArticleImage.set(target);
    } else {
      this.selectedArticleImage.set(null);
    }
  }

  removeSelectedArticleImage(): void {
    const image = this.selectedArticleImage();
    const editor = this.editor?.nativeElement;
    if (!image || !editor?.contains(image)) return;
    const range = document.createRange();
    range.setStartBefore(image);
    range.collapse(true);
    image.remove();
    this.selectedArticleImage.set(null);
    this.savedArticleRange = range;
    editor.focus();
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    this.syncEditor();
  }

  syncEditor() {
    const editor = this.editor?.nativeElement;
    if (!editor) {
      this.articleContent = '';
      return;
    }
    const copy = editor.cloneNode(true) as HTMLElement;
    copy
      .querySelectorAll('[data-article-selected]')
      .forEach((element) => element.removeAttribute('data-article-selected'));
    this.articleContent = copy.innerHTML;
    if (this.selectedArticleImage() && !editor.contains(this.selectedArticleImage()))
      this.selectedArticleImage.set(null);
  }
  pasteArticle(event: ClipboardEvent): void {
    const editor = this.editor?.nativeElement;
    const clipboard = event.clipboardData;
    if (!editor || !clipboard) return;
    event.preventDefault();
    const html = clipboard.getData('text/html');
    const container = document.createElement('div');
    if (html) {
      container.innerHTML = this.sanitizer.sanitize(SecurityContext.HTML, html) ?? '';
    } else {
      container.textContent = clipboard.getData('text/plain').replace(/\r\n?/g, '\n');
    }
    const selection = window.getSelection();
    const range =
      selection?.rangeCount && editor.contains(selection.anchorNode)
        ? selection.getRangeAt(0)
        : document.createRange();
    if (!editor.contains(range.commonAncestorContainer)) {
      range.selectNodeContents(editor);
      range.collapse(false);
    }
    range.deleteContents();
    const fragment = document.createDocumentFragment();
    while (container.firstChild) fragment.appendChild(container.firstChild);
    const last = fragment.lastChild;
    range.insertNode(fragment);
    if (last && selection) {
      range.setStartAfter(last);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
    }
    this.syncEditor();
  }

  toggleArticlePreview(): void {
    this.syncEditor();
    this.articlePreview.update((preview) => !preview);
  }

  uploadArticleImage(event: Event) {
    const school = this.school();
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const editor = this.editor?.nativeElement;
    if (!school || !file || !editor || this.articleImageLoading()) return;
    const invalid = imageValidationError(file);
    if (invalid) {
      input.value = '';
      this.error = invalid;
      return;
    }
    this.rememberEditorSelection();
    const range = this.savedArticleRange?.cloneRange() ?? null;
    const editorVersion = this.articleEditorVersion;
    this.error = '';
    this.articleImageLoading.set(true);
    this.service.uploadImage$(school.id, file, false).subscribe({
      next: (image) => {
        if (editorVersion !== this.articleEditorVersion) return;
        const img = document.createElement('img');
        img.src = schoolImageUrl(image.imageKey);
        img.alt = '';
        img.className = 'my-4 max-w-full rounded-lg';
        if (range && editor.contains(range.commonAncestorContainer)) {
          range.deleteContents();
          range.insertNode(img);
        } else {
          editor.appendChild(img);
        }
        const cursor = document.createRange();
        cursor.setStartAfter(img);
        cursor.collapse(true);
        this.savedArticleRange = cursor.cloneRange();
        editor.focus();
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(cursor);
        this.syncEditor();
        this.articleImageLoading.set(false);
        input.value = '';
      },
      error: (error) => {
        if (editorVersion !== this.articleEditorVersion) return;
        this.articleImageLoading.set(false);
        input.value = '';
        this.error =
          error.status === 413 || error.error?.image
            ? 'Zdjęcie jest za duże. Wybierz plik do 10 MB.'
            : error.status === 400
              ? 'Nie udało się przesłać zdjęcia. Wybierz JPG lub PNG o wymiarach co najmniej 640 × 480 px.'
              : 'Nie udało się przesłać zdjęcia. Spróbuj ponownie.';
      },
    });
  }
  publish() {
    if (this.articleImageLoading() || this.articleSaving()) return;
    const school = this.school();
    this.syncEditor();
    if (!school) return;
    if (this.articleTitle.trim().length < 3 || !this.articleContent.trim()) {
      this.error = 'Podaj tytuł i treść artykułu.';
      return;
    }
    if (this.articleContent.length > 10000) {
      this.error = 'Treść artykułu jest za długa. Skróć ją do maksymalnie 10 000 znaków.';
      return;
    }
    const body = {
      title: this.articleTitle.trim(),
      content: this.articleContent,
      active: this.articleActive,
    };
    const editing = this.editingArticle;
    const userId = this.auth.currentUser()?.id ?? null;
    const editorVersion = this.articleEditorVersion;
    const isCurrent = () =>
      this.school()?.id === school.id &&
      (this.auth.currentUser()?.id ?? null) === userId &&
      editorVersion === this.articleEditorVersion;
    this.error = '';
    this.articleSaving.set(true);
    const request = editing
      ? this.service.updateNews$(editing.id, body)
      : this.service.addNews$(school.id, body);
    request.subscribe({
      next: (item) => {
        if (!isCurrent()) return;
        this.articleSaving.set(false);
        this.news.update((items) =>
          editing
            ? items.map((existing) => (existing.id === item.id ? item : existing))
            : [item, ...items],
        );
        this.articleTitle = '';
        this.articleContent = '';
        this.articleActive = true;
        this.editingArticle = null;
        if (this.editor) this.editor.nativeElement.innerHTML = '';
        this.error = '';
        this.closeArticleDialog();
      },
      error: (e) => {
        if (!isCurrent()) return;
        this.articleSaving.set(false);
        this.error = e.error?.message ?? 'Nie udało się zapisać artykułu.';
      },
    });
  }
}
