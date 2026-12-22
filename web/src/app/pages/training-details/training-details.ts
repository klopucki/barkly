import { HttpClient } from '@angular/common/http';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  OnInit,
  signal,
  untracked,
  ViewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { TrainingService } from '../../features/trainings/training.service';
import { Modal } from '../../shared/components/modal/modal';
import { ImageLightbox } from '../../shared/components/image-lightbox/image-lightbox';
import {
  BookingForm,
  BookingFormValue,
} from '../../features/bookings/components/booking-form/booking-form';
import { Booking } from '../../features/bookings/components/booking-form/booking.model';
import {
  Training,
  trainingImageUrl,
  trainingPriceLabel,
} from '../../features/trainings/training.model';
import { LocationMap } from '../../shared/components/location-map/location-map';
import { MessageForm } from '../../features/notifications/message-form/message-form';
import { SchoolService } from '../../features/schools/school.service';
import { School } from '../../features/schools/school.model';
import { AuthService } from '../../features/auth/auth.service';
import { SessionDraftService } from '../../features/auth/session-draft.service';
import { FavoritesService } from '../../shared/favorites.service';
import { DogService } from '../../features/dogs/dog.service';
import { dogImageUrl } from '../../features/dogs/dog.model';
import { Dog } from '../../features/dogs/dog.model';
import { Icon } from '../../shared/components/icon/icon';
import { imageValidationError } from '../../shared/image-validation';
import {
  TrainingForm,
  TrainingFormSubmission,
} from '../../features/trainings/components/training-form/training-form';
import { ConfirmDialog } from '../../shared/components/confirm-dialog/confirm-dialog';
import { RetryNotice } from '../../shared/components/retry-notice/retry-notice';

@Component({
  selector: 'app-training-details',
  imports: [
    BookingForm,
    TrainingForm,
    Modal,
    DatePipe,
    MessageForm,
    LocationMap,
    ImageLightbox,
    RouterLink,
    Icon,
    ConfirmDialog,
    RetryNotice,
  ],
  templateUrl: './training-details.html',
  styleUrl: './training-details.css',
})
export class TrainingDetails implements OnInit {
  readonly enlargedImage = signal<string | null>(null);
  protected readonly trainingImageUrl = trainingImageUrl;
  protected readonly trainingPriceLabel = trainingPriceLabel;
  private readonly bookingCountPluralRules = new Intl.PluralRules('pl');
  protected readonly bookingCountLabel = (count: number): string => {
    const category = this.bookingCountPluralRules.select(count);
    return category === 'one'
      ? 'zapisana osoba'
      : category === 'few'
        ? 'zapisane osoby'
        : 'zapisanych osób';
  };

  private readonly http = inject(HttpClient);
  readonly messages = signal<{ id: number; message: string; createdAt: string }[]>([]);
  readonly messagesVisible = signal(false);
  private readonly failedMessagesPage = signal<number | null>(null);
  readonly messagesError = computed(() => this.failedMessagesPage() !== null);
  private readonly route = inject(ActivatedRoute);
  get schoolCalendarReturnParams(): Record<string, string | null> | null {
    const params = this.route.snapshot.queryParamMap;
    return params?.get('from') === 'school-calendar'
      ? {
          calendar: '1',
          schoolId: params.get('schoolId'),
          date: params.get('date'),
          view: params.get('view'),
        }
      : null;
  }

  get calendarReturnParams(): { date: string | null; view: string | null } | null {
    const params = this.route.snapshot.queryParamMap;
    return params?.get('from') === 'calendar'
      ? { date: params.get('date'), view: params.get('view') }
      : null;
  }
  get catalogReturnParams(): { q: string | null; terminy: string | null } | null {
    const params = this.route.snapshot.queryParamMap;
    return params?.get('from') === 'trainings'
      ? { q: params.get('q'), terminy: params.get('terminy') }
      : null;
  }
  get trainingReturnUrl(): string {
    return this.router.url;
  }
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly trainingService = inject(TrainingService);
  protected readonly auth = inject(AuthService);
  private readonly sessionDraft = inject(SessionDraftService);
  protected readonly favorites = inject(FavoritesService);
  protected readonly dogImageUrl = dogImageUrl;
  private readonly schoolService = inject(SchoolService);
  readonly canManage = signal(false);
  readonly managementError = signal(false);
  readonly organizer = signal<School | null>(null);
  readonly organizerError = signal(false);
  private readonly dogsApi = inject(DogService);

  trainingId = signal(Number(this.route.snapshot.paramMap.get('id')));

  training = signal<Training | null>(null);
  bookings = signal<Booking[]>([]);
  readonly myBookedDogIds = signal<Set<number>>(new Set());
  readonly myBookingsLoading = signal(false);
  readonly myBookingsError = signal(false);
  readonly bookingsError = signal(false);
  readonly bookingsLoading = signal(false);
  readonly trainingLoading = signal(false);
  readonly trainingError = signal(false);
  private trainingRequestVersion = 0;
  private bookingsRequestVersion = 0;
  private myBookingsRequestVersion = 0;
  private messagesRequestVersion = 0;
  private dogsRequestVersion = 0;
  isBookingModalOpen = signal(false);
  protected bookingDraft?: BookingFormValue;
  @ViewChild(BookingForm) private bookingForm?: BookingForm;
  imageUploadError = signal<string | null>(null);
  readonly imageUploading = signal(false);
  readonly imageFailed = signal(false);
  isEditModalOpen = signal(false);
  readonly trainingSaving = signal(false);
  isQuickBookingModalOpen = signal(false);
  dogs = signal<Dog[]>([]);
  readonly dogSearch = signal('');
  readonly searchableDogs = computed(() => {
    const query = this.dogSearch().trim().toLocaleLowerCase('pl');
    if (!query) return this.dogs();
    return this.dogs().filter((dog) =>
      [dog.name, dog.breed ?? ''].some((value) => value.toLocaleLowerCase('pl').includes(query)),
    );
  });
  readonly dogsLoading = signal(false);
  readonly dogsError = signal(false);
  bookingError = signal<string | null>(null);
  readonly bookingSuccess = signal('');
  readonly actionError = signal('');
  readonly shareMessage = signal('');
  readonly pawSaving = signal(false);
  readonly deletingBookingId = signal<number | null>(null);
  readonly decidingBookingId = signal<number | null>(null);
  readonly bookingDecisionError = signal('');
  private bookingDecisionVersion = 0;
  readonly editSeriesAllFuture = signal(false);
  readonly editWholeSeries = signal(false);
  readonly deleteTrainingOpen = signal(false);
  readonly deleteSeriesAllFuture = signal(false);
  readonly deleteWholeSeries = signal(false);
  readonly cancellationMessage = signal('');
  readonly deletingTraining = signal(false);
  readonly deleteTrainingError = signal('');
  readonly pendingDeleteBooking = signal<Booking | null>(null);
  readonly deleteBookingError = signal('');
  readonly bookingSaving = signal(false);
  quickBookingDogId = signal<number | null>(null);

  async copyTrainingLink(): Promise<void> {
    const training = this.training();
    if (!training) return;
    this.shareMessage.set('');
    try {
      await navigator.clipboard.writeText(
        new URL('/trainings/' + training.id, window.location.origin).href,
      );
      if (this.trainingId() === training.id)
        this.shareMessage.set('Link do treningu został skopiowany.');
    } catch {
      if (this.trainingId() === training.id)
        this.shareMessage.set('Nie udało się skopiować linku. Skopiuj adres z paska przeglądarki.');
    }
  }

  async shareTraining(): Promise<void> {
    const training = this.training();
    if (!training) return;
    if (typeof navigator.share !== 'function') {
      await this.copyTrainingLink();
      return;
    }

    this.shareMessage.set('');
    try {
      await navigator.share({
        title: training.title,
        text: 'Zobacz trening w Barkly',
        url: new URL('/trainings/' + training.id, window.location.origin).href,
      });
      if (this.trainingId() === training.id) this.shareMessage.set('Trening został udostępniony.');
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      if (this.trainingId() !== training.id) return;
      await this.copyTrainingLink();
    }
  }

  locationMapUrl(): string | null {
    const training = this.training();
    if (!training) return null;
    if (training.latitude != null && training.longitude != null) {
      return `https://www.openstreetmap.org/?mlat=${training.latitude}&mlon=${training.longitude}#map=16/${training.latitude}/${training.longitude}`;
    }
    if (!training.locationAddress) return null;
    return `https://www.openstreetmap.org/search?query=${encodeURIComponent(training.locationAddress)}`;
  }

  constructor() {
    this.sessionDraft.watch(() => {
      const form = this.bookingForm?.bookingForm;
      if (!this.isBookingModalOpen() || !form?.dirty) return;
      return { scope: `booking:${this.trainingId()}`, value: form.getRawValue() };
    });
    effect((onCleanup) => {
      const user = this.auth.currentUser();
      this.bookingsRequestVersion++;
      this.myBookingsRequestVersion++;
      this.messagesRequestVersion++;
      this.dogsRequestVersion++;
      this.dogs.set([]);
      this.myBookedDogIds.set(new Set());
      this.bookings.set([]);
      this.messages.set([]);
      this.messagesVisible.set(false);
      this.failedMessagesPage.set(null);
      this.messagePage.set(0);
      this.moreMessages.set(false);
      this.canManage.set(false);
      this.loadingMessages.set(false);
      this.dogsLoading.set(false);
      this.myBookingsLoading.set(false);
      this.bookingsLoading.set(false);
      this.dogsError.set(false);
      this.myBookingsError.set(false);
      this.bookingsError.set(false);
      this.isBookingModalOpen.set(false);
      this.isQuickBookingModalOpen.set(false);
      this.isEditModalOpen.set(false);
      this.trainingSaving.set(false);
      this.imageUploading.set(false);
      this.bookingSaving.set(false);
      this.pawSaving.set(false);
      this.deletingBookingId.set(null);
      this.resetBookingDecision();
      this.pendingDeleteBooking.set(null);
      this.deleteBookingError.set('');
      this.actionError.set('');
      this.quickBookingDogId.set(null);
      this.bookingError.set(null);
      this.bookingSuccess.set('');
      if (!user) {
        if (untracked(() => this.training()) !== null) untracked(() => this.loadTraining());
        return;
      }
      const dogsRequest = untracked(() => this.loadDogs());
      const bookingsRequest = untracked(() => this.loadMyBookings());
      const messagesRequest = untracked(() => this.loadMessages());
      if (untracked(() => this.training()) !== null) untracked(() => this.loadTraining());
      onCleanup(() => {
        dogsRequest.unsubscribe();
        bookingsRequest.unsubscribe();
        messagesRequest?.unsubscribe();
      });
    });
  }

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = Number(params.get('id'));
      if (id !== this.trainingId()) {
        this.bookingsRequestVersion++;
        this.messagesRequestVersion++;
        this.trainingId.set(id);
        this.training.set(null);
        this.organizer.set(null);
        this.canManage.set(false);
        this.bookings.set([]);
        this.myBookedDogIds.set(new Set());
        this.messages.set([]);
        this.messagesVisible.set(false);
        this.loadingMessages.set(false);
        this.failedMessagesPage.set(null);
        this.messagePage.set(0);
        this.moreMessages.set(false);
        this.bookingsLoading.set(false);
        this.bookingsError.set(false);
        this.bookingError.set(null);
        this.bookingSuccess.set('');
        this.imageUploadError.set(null);
        this.imageUploading.set(false);
        this.imageFailed.set(false);
        this.isEditModalOpen.set(false);
        this.isBookingModalOpen.set(false);
        this.isQuickBookingModalOpen.set(false);
        this.trainingSaving.set(false);
        this.bookingSaving.set(false);
        this.quickBookingDogId.set(null);
        this.pawSaving.set(false);
        this.deletingBookingId.set(null);
        this.resetBookingDecision();
        this.pendingDeleteBooking.set(null);
        this.deleteBookingError.set('');
        this.actionError.set('');
        this.shareMessage.set('');
        if (this.auth.currentUser()) {
          this.loadMyBookings();
          this.loadMessages();
        }
      }
      this.loadTraining();
    });
  }

  loadDogs() {
    const userId = this.auth.currentUser()?.id;
    const requestVersion = ++this.dogsRequestVersion;
    this.dogsLoading.set(true);
    this.dogsError.set(false);
    return this.dogsApi.mine$().subscribe({
      next: (dogs) => {
        if (this.auth.currentUser()?.id !== userId || requestVersion !== this.dogsRequestVersion)
          return;
        this.dogs.set(dogs);
        this.dogsLoading.set(false);
      },
      error: () => {
        if (this.auth.currentUser()?.id !== userId || requestVersion !== this.dogsRequestVersion)
          return;
        this.dogsLoading.set(false);
        this.dogsError.set(true);
      },
    });
  }

  loadTraining(): void {
    const trainingId = this.trainingId();
    const requestVersion = ++this.trainingRequestVersion;
    this.trainingLoading.set(true);
    this.trainingError.set(false);
    this.managementError.set(false);
    this.trainingService.getTrainingById$(trainingId).subscribe({
      next: (training) => {
        if (this.trainingId() !== trainingId || requestVersion !== this.trainingRequestVersion)
          return;
        this.trainingLoading.set(false);
        this.training.set(training);
        if (!training) return;
        this.loadOrganizer(training.schoolId);
        const userId = this.auth.currentUser()?.id;
        if (userId && !this.isPast() && !this.isFull()) {
          const draft = this.sessionDraft.take<BookingFormValue>(userId, `booking:${trainingId}`);
          if (draft) this.openBookingModal(draft);
        }
        if (userId)
          this.schoolService.mine$().subscribe({
            next: (schools) => {
              if (
                this.auth.currentUser()?.id !== userId ||
                this.trainingId() !== trainingId ||
                requestVersion !== this.trainingRequestVersion
              )
                return;
              this.canManage.set(
                schools.some((school) => school.id === training.schoolId) ||
                  this.auth.currentUser()?.role === 'SUPER_ADMIN',
              );
              if (this.canManage()) this.loadBookings();
            },
            error: () => {
              if (
                this.auth.currentUser()?.id !== userId ||
                this.trainingId() !== trainingId ||
                requestVersion !== this.trainingRequestVersion
              )
                return;
              this.canManage.set(false);
              this.managementError.set(true);
            },
          });
      },
      error: (error) => {
        if (this.trainingId() !== trainingId || requestVersion !== this.trainingRequestVersion)
          return;
        this.trainingLoading.set(false);
        const notFound = error.status === 404;
        if (notFound) this.training.set(null);
        this.trainingError.set(!notFound);
      },
    });
  }

  loadOrganizer(schoolId: number): void {
    this.organizerError.set(false);
    this.schoolService.all$().subscribe({
      next: (schools) => {
        if (this.training()?.schoolId !== schoolId) return;
        this.organizer.set(schools.find((school) => school.id === schoolId) ?? null);
      },
      error: () => {
        if (this.training()?.schoolId === schoolId) this.organizerError.set(true);
      },
    });
  }

  readonly messagePage = signal(0);
  readonly moreMessages = signal(false);
  readonly loadingMessages = signal(false);

  loadMessages(append = false) {
    const userId = this.auth.currentUser()?.id;
    const trainingId = this.trainingId();
    if (!userId) return;
    if (this.loadingMessages()) return;
    const requestVersion = ++this.messagesRequestVersion;
    const page = append ? this.messagePage() + 1 : 0;
    this.loadingMessages.set(true);
    return this.http
      .get<
        { id: number; message: string; createdAt: string }[]
      >(`/api/trainings/${trainingId}/messages`, { params: { page } })
      .subscribe({
        next: (messages) => {
          if (
            this.auth.currentUser()?.id !== userId ||
            this.trainingId() !== trainingId ||
            requestVersion !== this.messagesRequestVersion
          )
            return;
          this.messages.set(append ? [...this.messages(), ...messages] : messages);
          this.messagePage.set(page);
          this.moreMessages.set(messages.length === 30);
          this.messagesVisible.set(true);
          this.failedMessagesPage.set(null);
          this.loadingMessages.set(false);
        },
        error: (error) => {
          if (
            this.auth.currentUser()?.id !== userId ||
            this.trainingId() !== trainingId ||
            requestVersion !== this.messagesRequestVersion
          )
            return;
          if (error.status === 403 || error.status === 401) {
            this.messagesVisible.set(false);
            this.failedMessagesPage.set(null);
          } else {
            this.failedMessagesPage.set(page);
          }
          this.loadingMessages.set(false);
        },
      });
  }

  retryMessages(): void {
    const page = this.failedMessagesPage();
    if (page !== null) this.loadMessages(page > 0);
  }

  loadBookings(): void {
    const userId = this.auth.currentUser()?.id;
    const trainingId = this.trainingId();
    const requestVersion = ++this.bookingsRequestVersion;
    if (!userId) return;
    this.bookingsLoading.set(true);
    this.bookingsError.set(false);
    this.trainingService.getBookingsForTraining$(trainingId).subscribe({
      next: (bookings) => {
        if (
          this.auth.currentUser()?.id !== userId ||
          this.trainingId() !== trainingId ||
          requestVersion !== this.bookingsRequestVersion
        )
          return;
        this.bookings.set(bookings);
        this.bookingsLoading.set(false);
      },
      error: () => {
        if (
          this.auth.currentUser()?.id !== userId ||
          this.trainingId() !== trainingId ||
          requestVersion !== this.bookingsRequestVersion
        )
          return;
        this.bookingsError.set(true);
        this.bookingsLoading.set(false);
      },
    });
  }

  loadMyBookings() {
    const userId = this.auth.currentUser()?.id;
    const trainingId = this.trainingId();
    const requestVersion = ++this.myBookingsRequestVersion;
    this.myBookingsLoading.set(true);
    this.myBookingsError.set(false);
    return this.trainingService.getMyBookings$().subscribe({
      next: (bookings) => {
        if (
          this.auth.currentUser()?.id !== userId ||
          this.trainingId() !== trainingId ||
          requestVersion !== this.myBookingsRequestVersion
        )
          return;
        this.myBookedDogIds.set(
          new Set(
            bookings
              .filter((booking) => booking.trainingId === this.trainingId())
              .map((booking) => booking.dogId)
              .filter((dogId): dogId is number => dogId !== null),
          ),
        );
        this.myBookingsLoading.set(false);
      },
      error: () => {
        if (
          this.auth.currentUser()?.id !== userId ||
          this.trainingId() !== trainingId ||
          requestVersion !== this.myBookingsRequestVersion
        )
          return;
        this.myBookingsLoading.set(false);
        this.myBookingsError.set(true);
      },
    });
  }

  openBookingModal(draft?: BookingFormValue): void {
    this.bookingDraft = draft;
    this.bookingError.set(null);
    this.bookingSuccess.set('');
    this.isBookingModalOpen.set(true);
  }

  closeBookingModal(): void {
    if (this.bookingSaving()) return;
    this.isBookingModalOpen.set(false);
    this.bookingDraft = undefined;
  }

  protected isPast(): boolean {
    const training = this.training();
    return training !== null && new Date(training.startAt) <= new Date();
  }

  protected isFull(): boolean {
    const training = this.training();
    return (
      training !== null && training.capacity !== null && training.bookedCount >= training.capacity
    );
  }

  protected seatsRemaining(): number | null {
    const training = this.training();
    if (!training || training.capacity === null) return null;
    return Math.max(0, training.capacity - training.bookedCount);
  }

  protected bookingProgress(): number {
    const training = this.training();
    if (!training || training.capacity === null || training.capacity <= 0) return 0;
    return Math.min(100, Math.round((training.bookedCount / training.capacity) * 100));
  }

  enrolledDogIds(): Set<number> {
    return this.myBookedDogIds();
  }

  hasAvailableDog(): boolean {
    const enrolled = this.enrolledDogIds();
    return this.dogs().some((dog) => !enrolled.has(dog.id));
  }

  openQuickBookingModal(): void {
    this.bookingError.set(null);
    this.bookingSuccess.set('');
    this.dogSearch.set('');
    this.isQuickBookingModalOpen.set(true);
  }

  closeQuickBookingModal(): void {
    if (this.quickBookingDogId() !== null) return;
    this.isQuickBookingModalOpen.set(false);
    this.dogSearch.set('');
  }

  quickBook(dog: Dog): void {
    if (this.quickBookingDogId() !== null || this.enrolledDogIds().has(dog.id)) return;
    const userId = this.auth.currentUser()?.id;
    const trainingId = this.trainingId();
    if (!userId) return;
    this.quickBookingDogId.set(dog.id);
    this.bookingError.set(null);
    this.trainingService.quickBook$(trainingId, dog.id).subscribe({
      next: (booking) => {
        if (this.auth.currentUser()?.id !== userId || this.trainingId() !== trainingId) return;
        this.myBookedDogIds.update((ids) => new Set([...ids, dog.id]));
        if (this.canManage()) this.bookings.update((bookings) => [...bookings, booking]);
        this.training.update((training) =>
          training ? { ...training, bookedCount: training.bookedCount + 1 } : training,
        );
        this.quickBookingDogId.set(null);
        this.closeQuickBookingModal();
        this.bookingSuccess.set(
          `Zgłoszenie psa ${dog.name} wysłane. Trener potwierdzi jego udział.`,
        );
        this.loadTraining();
      },
      error: (error) => {
        if (this.auth.currentUser()?.id !== userId || this.trainingId() !== trainingId) return;
        this.bookingError.set(error.error?.message ?? 'Nie udało się zapisać psa.');
        this.quickBookingDogId.set(null);
        if (error.status === 409) {
          this.loadTraining();
          this.loadMyBookings();
        }
      },
    });
  }

  decideBooking(booking: Booking, status: 'CONFIRMED' | 'DECLINED'): void {
    const userId = this.auth.currentUser()?.id;
    if (!userId || this.decidingBookingId() !== null) return;
    const trainingId = this.trainingId();
    const version = ++this.bookingDecisionVersion;
    const isCurrent = () =>
      this.trainingId() === trainingId &&
      this.auth.currentUser()?.id === userId &&
      version === this.bookingDecisionVersion;
    this.bookingDecisionError.set('');
    this.decidingBookingId.set(booking.id);
    this.trainingService
      .decideBooking$(booking.id, status)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          if (!isCurrent()) return;
          this.bookings.update((items) =>
            items.map((item) => (item.id === updated.id ? updated : item)),
          );
          this.decidingBookingId.set(null);
          this.loadTraining();
        },
        error: () => {
          if (!isCurrent()) return;
          this.decidingBookingId.set(null);
          this.bookingDecisionError.set('Nie udało się zapisać decyzji. Spróbuj ponownie.');
        },
      });
  }

  private resetBookingDecision(): void {
    this.bookingDecisionVersion++;
    this.decidingBookingId.set(null);
    this.bookingDecisionError.set('');
  }

  togglePaw(): void {
    if (this.pawSaving()) return;
    const userId = this.auth.currentUser()?.id;
    const trainingId = this.trainingId();
    if (!userId) return;
    this.pawSaving.set(true);
    this.actionError.set('');
    this.trainingService.togglePaw$(trainingId).subscribe({
      next: (training) => {
        if (this.auth.currentUser()?.id !== userId || this.trainingId() !== trainingId) return;
        this.pawSaving.set(false);
        this.training.update((current) =>
          current
            ? {
                ...current,
                pawCount: training.pawCount,
                pawedByCurrentUser: training.pawedByCurrentUser,
              }
            : current,
        );
      },
      error: () => {
        if (this.auth.currentUser()?.id !== userId || this.trainingId() !== trainingId) return;
        this.pawSaving.set(false);
        this.actionError.set('Nie udało się zapisać reakcji. Spróbuj ponownie.');
      },
    });
  }

  openEditModal(): void {
    this.imageUploadError.set(null);
    this.editSeriesAllFuture.set(false);
    this.editWholeSeries.set(false);
    this.isEditModalOpen.set(true);
  }

  closeEditModal(): void {
    if (this.trainingSaving()) return;
    this.isEditModalOpen.set(false);
  }

  updateTraining(submission: TrainingFormSubmission): void {
    if (this.trainingSaving()) return;
    const userId = this.auth.currentUser()?.id;
    const trainingId = this.trainingId();
    if (!userId) return;
    this.trainingSaving.set(true);
    this.imageUploadError.set(null);
    const isCurrent = () =>
      this.auth.currentUser()?.id === userId && this.trainingId() === trainingId;
    const request = this.editWholeSeries()
      ? this.trainingService.updateTraining$(trainingId, submission.training, false, true)
      : this.trainingService.updateTraining$(
          trainingId,
          submission.training,
          this.editSeriesAllFuture(),
        );
    request.subscribe({
      next: (updated) => {
        if (!isCurrent()) return;
        if (!submission.image) {
          this.training.set(updated);
          this.trainingSaving.set(false);
          this.closeEditModal();
          return;
        }
        this.trainingService.uploadTrainingImage$(updated.id, submission.image).subscribe({
          next: (withImage) => {
            if (!isCurrent()) return;
            this.imageFailed.set(false);
            this.training.set(withImage);
            this.trainingSaving.set(false);
            this.closeEditModal();
          },
          error: () => {
            if (!isCurrent()) return;
            this.training.set(updated);
            this.trainingSaving.set(false);
            this.closeEditModal();
            this.imageUploadError.set(
              'Trening został zapisany, ale nie udało się przesłać zdjęcia.',
            );
          },
        });
      },
      error: (error) => {
        if (!isCurrent()) return;
        this.trainingSaving.set(false);
        this.imageUploadError.set(error.error?.message ?? 'Nie udało się zapisać zmian treningu.');
      },
    });
  }

  openDeleteTraining(): void {
    this.cancellationMessage.set('');
    this.deleteTrainingError.set('');
    this.deleteSeriesAllFuture.set(false);
    this.deleteWholeSeries.set(false);
    this.deleteTrainingOpen.set(true);
  }

  confirmDeleteTraining(): void {
    const training = this.training();
    if (!training || this.deletingTraining()) return;
    this.deletingTraining.set(true);
    this.deleteTrainingError.set('');
    const message = this.cancellationMessage().trim();
    const request = this.deleteWholeSeries()
      ? this.trainingService.deleteTraining(training.id, false, message, true)
      : message
        ? this.trainingService.deleteTraining(training.id, this.deleteSeriesAllFuture(), message)
        : this.trainingService.deleteTraining(training.id, this.deleteSeriesAllFuture());
    request.subscribe({
      next: () => {
        this.deletingTraining.set(false);
        this.deleteTrainingOpen.set(false);
        const params = this.schoolCalendarReturnParams;
        if (params) void this.router.navigate(['/school-dashboard'], { queryParams: params });
        else void this.router.navigateByUrl('/trainings');
      },
      error: (error) => {
        this.deletingTraining.set(false);
        this.deleteTrainingError.set(error.error?.message ?? 'Nie udało się odwołać treningu.');
      },
    });
  }

  submitBooking(booking: BookingFormValue): void {
    if (this.bookingSaving()) return;
    const userId = this.auth.currentUser()?.id;
    const trainingId = this.trainingId();
    if (!userId) return;
    this.bookingSaving.set(true);
    this.bookingError.set(null);
    this.bookingSuccess.set('');
    this.trainingService.createBooking$(trainingId, booking).subscribe({
      next: (savedBooking) => {
        if (this.auth.currentUser()?.id !== userId || this.trainingId() !== trainingId) return;
        if (this.canManage()) this.bookings.update((bookings) => [...bookings, savedBooking]);
        this.loadMyBookings();

        this.training.update((training) => {
          if (!training) {
            return training;
          }

          return {
            ...training,
            bookedCount: training.bookedCount + 1,
          };
        });

        this.bookingSaving.set(false);
        this.closeBookingModal();
        this.bookingSuccess.set(
          `Zgłoszenie psa ${savedBooking.dogName} wysłane. Trener potwierdzi jego udział.`,
        );
        this.loadTraining();
      },
      error: (error) => {
        if (this.auth.currentUser()?.id !== userId || this.trainingId() !== trainingId) return;
        this.bookingError.set(error.error?.message ?? 'Nie udało się zapisać na trening.');
        this.bookingSaving.set(false);
        if (error.status === 409) {
          this.loadTraining();
          this.loadMyBookings();
        }
      },
    });
  }

  deleteBooking(id: number): void {
    if (this.deletingBookingId() !== null || this.pendingDeleteBooking()) return;
    const booking = this.bookings().find((item) => item.id === id);
    if (!booking) return;
    this.deleteBookingError.set('');
    this.pendingDeleteBooking.set(booking);
  }

  cancelDeleteBooking(): void {
    if (this.deletingBookingId() !== null) return;
    this.pendingDeleteBooking.set(null);
    this.deleteBookingError.set('');
  }

  confirmDeleteBooking(): void {
    const booking = this.pendingDeleteBooking();
    if (!booking || this.deletingBookingId() !== null) return;
    const userId = this.auth.currentUser()?.id;
    const trainingId = this.trainingId();
    if (!userId) return;
    this.deletingBookingId.set(booking.id);
    this.deleteBookingError.set('');
    this.trainingService.deleteBookingAsManager$(booking.id).subscribe({
      next: () => {
        if (this.auth.currentUser()?.id !== userId || this.trainingId() !== trainingId) return;
        this.deletingBookingId.set(null);
        this.pendingDeleteBooking.set(null);
        this.bookings.update((bookings) => bookings.filter((item) => item.id !== booking.id));
        this.loadMyBookings();

        this.training.update((training) => {
          if (!training) {
            return training;
          }

          return {
            ...training,
            bookedCount: Math.max(0, training.bookedCount - 1),
          };
        });
        this.loadTraining();
      },
      error: () => {
        if (this.auth.currentUser()?.id !== userId || this.trainingId() !== trainingId) return;
        this.deletingBookingId.set(null);
        this.deleteBookingError.set('Nie udało się usunąć zapisu. Spróbuj ponownie.');
      },
    });
  }

  uploadImage(event: Event): void {
    const input = event.target as HTMLInputElement;
    const image = input.files?.[0];
    input.value = '';
    const userId = this.auth.currentUser()?.id;
    const trainingId = this.trainingId();
    if (!image || !userId || this.imageUploading()) return;

    const validationError = imageValidationError(image);
    if (validationError) {
      this.imageUploadError.set(validationError);
      return;
    }

    this.imageUploading.set(true);
    this.imageUploadError.set(null);
    this.trainingService.uploadTrainingImage$(trainingId, image).subscribe({
      next: (training) => {
        if (this.auth.currentUser()?.id !== userId || this.trainingId() !== trainingId) return;
        this.imageUploading.set(false);
        this.imageFailed.set(false);
        this.training.set(training);
      },
      error: (error) => {
        if (this.auth.currentUser()?.id !== userId || this.trainingId() !== trainingId) return;
        this.imageUploading.set(false);
        this.imageUploadError.set(
          error.error?.image ?? error.error?.message ?? 'Nie udało się przesłać zdjęcia.',
        );
      },
    });
  }
}
