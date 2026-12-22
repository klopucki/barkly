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
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TrainingService } from '../../features/trainings/training.service';
import { MyTrainingBooking } from '../../features/bookings/components/booking-form/booking.model';
import { Icon } from '../../shared/components/icon/icon';
import { ConfirmDialog } from '../../shared/components/confirm-dialog/confirm-dialog';
import { RetryNotice } from '../../shared/components/retry-notice/retry-notice';

type CalendarView = 'upcoming' | 'week' | 'day' | 'past' | 'month';

interface CalendarDay {
  date: Date;
  currentMonth: boolean;
  entries: MyTrainingBooking[];
}

@Component({
  selector: 'app-training-calendar',
  imports: [DatePipe, RouterLink, Icon, ConfirmDialog, RetryNotice],
  templateUrl: './training-calendar.html',
  styleUrl: './training-calendar.css',
})
export class TrainingCalendar implements OnInit {
  private readonly trainings = inject(TrainingService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private request?: Subscription;
  readonly items = signal<MyTrainingBooking[]>([]);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly cancellationError = signal('');
  readonly cancellationMessage = signal('');
  readonly cancelingBookingId = signal<number | null>(null);
  readonly pendingCancellation = signal<MyTrainingBooking | null>(null);
  readonly view = signal<CalendarView>('week');
  readonly month = signal(startOfMonth(new Date()));
  readonly selectedDay = signal(startOfDay(new Date()));
  readonly trainingLinkParams = computed(() => ({
    from: 'calendar',
    date: dateKey(this.selectedDay()),
    view: this.view(),
  }));
  readonly now = signal(new Date());
  readonly upcoming = computed(() =>
    this.items().filter((item) => new Date(item.startAt) >= this.now()),
  );
  readonly past = computed(() =>
    this.items()
      .filter((item) => new Date(item.startAt) < this.now())
      .reverse(),
  );
  readonly today = computed(() =>
    this.upcoming().filter((item) => isSameDay(new Date(item.startAt), this.now())),
  );
  readonly dogsInUpcoming = computed(() => {
    const dogs = new Map<string, { id: number | null; name: string; count: number }>();
    for (const item of this.upcoming()) {
      const key =
        item.dogId === null ? `name:${item.dogName.toLocaleLowerCase('pl')}` : `id:${item.dogId}`;
      const dog = dogs.get(key);
      if (dog) dog.count++;
      else dogs.set(key, { id: item.dogId, name: item.dogName, count: 1 });
    }
    return [...dogs.values()];
  });
  readonly days = computed(() => calendarDays(this.month(), this.items()));
  readonly weekDays = computed(() => {
    const first = startOfDay(this.selectedDay());
    first.setDate(first.getDate() - ((first.getDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(first);
      date.setDate(first.getDate() + index);
      return {
        date,
        entries: this.items().filter((item) => isSameDay(new Date(item.startAt), date)),
      };
    });
  });
  readonly selectedEntries = computed(() =>
    this.items().filter((item) => isSameDay(new Date(item.startAt), this.selectedDay())),
  );

  ngOnInit(): void {
    if (typeof window !== 'undefined' && window.matchMedia?.('(max-width: 640px)').matches) {
      this.view.set('month');
    }
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const requestedDate = params.get('date');
      const date = parseDateKey(requestedDate);
      if (date) {
        this.selectedDay.set(date);
        this.month.set(startOfMonth(date));
      }
      const requestedView = params.get('view');
      if (requestedView && ['upcoming', 'week', 'day', 'past', 'month'].includes(requestedView)) {
        this.view.set(requestedView as CalendarView);
      } else if (date) {
        this.view.set('day');
      }
    });
    this.load();
    const updateTime = () => this.now.set(new Date());
    const timer = setInterval(updateTime, 60_000);
    document.addEventListener('visibilitychange', updateTime);
    this.destroyRef.onDestroy(() => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', updateTime);
    });
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set(false);
    this.request = this.trainings
      .getMyBookings$()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => {
          this.items.set(
            [...items].sort(
              (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime(),
            ),
          );
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.error.set(true);
        },
      });
  }

  setView(view: CalendarView): void {
    if (view === 'month' && this.view() !== 'month') {
      this.month.set(startOfMonth(this.selectedDay()));
    }
    this.view.set(view);
    this.syncUrl();
  }

  goToToday(): void {
    const today = new Date();
    this.selectedDay.set(startOfDay(today));
    this.month.set(startOfMonth(today));
    this.syncUrl();
  }

  previousMonth(): void {
    this.shiftMonth(-1);
  }

  nextMonth(): void {
    this.shiftMonth(1);
  }

  private shiftMonth(offset: number): void {
    const currentDay = this.selectedDay();
    const month = this.month();
    const target = new Date(month.getFullYear(), month.getMonth() + offset, 1);
    const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    this.month.set(target);
    this.selectedDay.set(
      new Date(target.getFullYear(), target.getMonth(), Math.min(currentDay.getDate(), lastDay)),
    );
    this.syncUrl();
  }

  moveWeek(offset: number): void {
    this.selectedDay.update((day) => {
      const next = new Date(day);
      next.setDate(next.getDate() + offset * 7);
      return next;
    });
    this.month.set(startOfMonth(this.selectedDay()));
    this.syncUrl();
  }

  moveDay(offset: number): void {
    this.selectedDay.update((day) => {
      const next = new Date(day);
      next.setDate(next.getDate() + offset);
      return next;
    });
    this.month.set(startOfMonth(this.selectedDay()));
    this.syncUrl();
  }

  selectDay(day: Date): void {
    this.selectedDay.set(startOfDay(day));
    this.month.set(startOfMonth(day));
    this.syncUrl();
  }

  selectCalendarDay(day: Date): void {
    if (this.view() === 'month') {
      this.view.set('week');
      afterNextRender(
        () =>
          this.host.nativeElement.querySelector<HTMLElement>('.week-days button.selected')?.focus(),
        { injector: this.injector },
      );
    }
    this.selectDay(day);
  }

  private syncUrl(): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        date: dateKey(this.selectedDay()),
        view: this.view(),
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  cancelBooking(booking: MyTrainingBooking): void {
    if (this.cancelingBookingId() !== null || this.pendingCancellation()) return;
    this.cancellationError.set('');
    this.cancellationMessage.set('');
    this.pendingCancellation.set(booking);
  }

  cancelPendingCancellation(): void {
    if (this.cancelingBookingId() !== null) return;
    this.pendingCancellation.set(null);
    this.cancellationError.set('');
  }

  confirmCancellation(): void {
    const booking = this.pendingCancellation();
    if (!booking || this.cancelingBookingId() !== null) return;
    this.cancelingBookingId.set(booking.bookingId);
    this.cancellationError.set('');
    this.cancellationMessage.set('');
    this.trainings.deleteBooking$(booking.bookingId).subscribe({
      next: () => {
        this.items.update((items) => items.filter((item) => item.bookingId !== booking.bookingId));
        this.cancelingBookingId.set(null);
        this.pendingCancellation.set(null);
        this.cancellationMessage.set(`Zapis psa ${booking.dogName} został odwołany.`);
      },
      error: (error) => {
        this.cancelingBookingId.set(null);
        this.cancellationError.set(
          error.error?.message ?? 'Nie udało się odwołać zapisu. Spróbuj ponownie.',
        );
      },
    });
  }

  protected isSelected(date: Date): boolean {
    return isSameDay(date, this.selectedDay());
  }

  protected isToday(date: Date): boolean {
    return isSameDay(date, this.now());
  }

  protected isBookingFuture(booking: MyTrainingBooking): boolean {
    return new Date(booking.startAt).getTime() > this.now().getTime();
  }

  protected bookingStatusLabel(booking: MyTrainingBooking): string {
    return booking.status === 'PENDING' ? 'Oczekuje na potwierdzenie' : 'Udział potwierdzony';
  }
}

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}
function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function dateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function parseDateKey(value: string | null): Date | null {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/);
  if (!match) return null;
  const [, year, month, day] = match;
  const parsed = new Date(Number(year), Number(month) - 1, Number(day));
  return dateKey(parsed) === `${year}-${month}-${day}` ? parsed : null;
}

function isSameDay(left: Date, right: Date): boolean {
  return (
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth() &&
    left.getDate() === right.getDate()
  );
}

function calendarDays(month: Date, entries: MyTrainingBooking[]): CalendarDay[] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const firstVisible = new Date(first);
  firstVisible.setDate(first.getDate() - ((first.getDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(firstVisible);
    date.setDate(firstVisible.getDate() + index);
    return {
      date,
      currentMonth: date.getMonth() === month.getMonth(),
      entries: entries.filter((entry) => isSameDay(new Date(entry.startAt), date)),
    };
  });
}
