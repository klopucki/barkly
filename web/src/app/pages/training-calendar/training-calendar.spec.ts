import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { MyTrainingBooking } from '../../features/bookings/components/booking-form/booking.model';

import { TrainingService } from '../../features/trainings/training.service';
import { TrainingCalendar } from './training-calendar';

describe('TrainingCalendar', () => {
  let fixture: ComponentFixture<TrainingCalendar>;

  beforeEach(async () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(18, 0, 0, 0);

    await TestBed.configureTestingModule({
      imports: [TrainingCalendar],
      providers: [
        provideRouter([]),
        {
          provide: TrainingService,
          useValue: {
            deleteBooking$: () => of(undefined),
            getMyBookings$: () =>
              of([
                {
                  bookingId: 1,
                  trainingId: 2,
                  dogId: 3,
                  dogName: 'Luna',
                  trainingTitle: 'Posłuszeństwo',
                  trainerName: 'Jan Kowalski',
                  trainingType: 'Grupowy',
                  startAt: tomorrow.toISOString(),
                },
              ]),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TrainingCalendar);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('shows the user’s upcoming booked training', () => {
    expect(fixture.nativeElement.textContent).toContain('Posłuszeństwo');
    expect(fixture.nativeElement.textContent).toContain('Luna');
  });

  it('moves a booking into history when the current time passes it', () => {
    const component = fixture.componentInstance;
    const start = new Date(component.items()[0].startAt).getTime();
    component.now.set(new Date(start - 1000));
    expect(component.upcoming()).toHaveLength(1);
    component.now.set(new Date(start + 1000));
    expect(component.upcoming()).toHaveLength(0);
    expect(component.past()).toHaveLength(1);
  });

  it('updates the clock when the user returns to the tab', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2031-04-01T10:00:00'));
      document.dispatchEvent(new Event('visibilitychange'));
      expect(fixture.componentInstance.now().getTime()).toBe(
        new Date('2031-04-01T10:00:00').getTime(),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows bookings for the selected weekday and moves between weeks', () => {
    const component = fixture.componentInstance;
    const bookingDay = new Date(component.items()[0].startAt);
    component.setView('week');
    component.selectDay(bookingDay);
    fixture.detectChanges();
    expect(component.selectedEntries().map((entry) => entry.dogName)).toEqual(['Luna']);
    expect(fixture.nativeElement.querySelector('.week-view').textContent).toContain(
      'Posłuszeństwo',
    );
    component.moveWeek(1);
    fixture.detectChanges();
    expect(component.selectedEntries()).toEqual([]);
    expect(fixture.nativeElement.querySelector('.week-view').textContent).toContain('Brak zajęć');
    component.moveWeek(-1);
    expect(component.selectedEntries()).toHaveLength(1);
  });

  it('summarizes upcoming bookings and groups them by dog in the calendar view', () => {
    const component = fixture.componentInstance;
    const booking = component.items()[0];
    component.items.set([
      booking,
      { ...booking, bookingId: 2, trainingId: 4, trainingTitle: 'Spacer' },
      { ...booking, bookingId: 3, startAt: '2000-01-01T10:00:00Z' },
    ]);
    component.setView('week');
    fixture.detectChanges();
    const sidebar = fixture.nativeElement.querySelector('.calendar-sidebar') as HTMLElement;
    expect(sidebar.querySelectorAll('.calendar-summary-entry')).toHaveLength(2);
    expect(sidebar.querySelectorAll('.calendar-summary-dog')).toHaveLength(1);
    expect(sidebar.textContent).toContain('Liczba zapisów: 2');
    expect(sidebar.querySelector('.calendar-summary-dog')?.getAttribute('href')).toBe('/dogs/3');
  });

  it('opens the weekly plan when a day is selected in the month view', () => {
    const component = fixture.componentInstance;
    component.setView('month');
    fixture.detectChanges();
    const day = component.days()[10].date;
    const buttons = fixture.nativeElement.querySelectorAll(
      '.calendar-date-button',
    ) as NodeListOf<HTMLButtonElement>;
    buttons[10].click();
    fixture.detectChanges();
    expect(component.view()).toBe('week');
    expect(component.selectedDay().getTime()).toBe(day.getTime());
    expect(fixture.nativeElement.querySelector('.week-view')).toBeTruthy();
  });

  it('keeps the selected month when switching views and returns to today', () => {
    const component = fixture.componentInstance;
    component.setView('week');
    component.selectDay(new Date(2030, 3, 12));
    component.setView('month');
    expect(component.month().getFullYear()).toBe(2030);
    expect(component.month().getMonth()).toBe(3);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.calendar-today') as HTMLButtonElement).click();
    expect(component.month().getMonth()).toBe(new Date().getMonth());
    expect(component.selectedDay().toDateString()).toBe(new Date().toDateString());
  });

  it('shows an error instead of an empty calendar and lets the user retry', () => {
    const request = vi.spyOn(TestBed.inject(TrainingService), 'getMyBookings$');
    request.mockReturnValueOnce(throwError(() => new Error('offline'))).mockReturnValueOnce(of([]));
    fixture.componentInstance.load();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain(
      'Nie udało się pobrać',
    );
    expect(fixture.nativeElement.textContent).not.toContain('Nie macie jeszcze zaplanowanych');
    (fixture.nativeElement.querySelector('app-retry-notice button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain(
      'Nie masz jeszcze nadchodzących rezerwacji',
    );
  });

  it('keeps the booking after a failed cancellation and removes it after retry', () => {
    const request = vi.spyOn(TestBed.inject(TrainingService), 'deleteBooking$');
    request.mockReturnValueOnce(throwError(() => new Error('offline')));
    const component = fixture.componentInstance;
    const booking = component.items()[0];

    component.cancelBooking(booking);
    component.confirmCancellation();
    expect(component.items()).toEqual([booking]);
    expect(component.pendingCancellation()).toEqual(booking);
    expect(component.cancellationError()).toContain('Nie udało się odwołać');

    component.confirmCancellation();
    expect(request.mock.calls).toEqual([[booking.bookingId], [booking.bookingId]]);
    expect(component.items()).toEqual([]);
    expect(component.pendingCancellation()).toBeNull();
    expect(component.cancellationMessage()).toContain('Luna');
  });

  it('keeps the newest calendar response after overlapping reloads', () => {
    const first = new Subject<MyTrainingBooking[]>();
    const second = new Subject<MyTrainingBooking[]>();
    vi.spyOn(TestBed.inject(TrainingService), 'getMyBookings$')
      .mockReturnValueOnce(first)
      .mockReturnValueOnce(second);
    fixture.componentInstance.load();
    fixture.componentInstance.load();
    second.next([{ bookingId: 2, startAt: '2099-01-01T10:00:00' } as MyTrainingBooking]);
    first.next([{ bookingId: 1, startAt: '2099-01-01T10:00:00' } as MyTrainingBooking]);
    expect(fixture.componentInstance.items().map((item) => item.bookingId)).toEqual([2]);
  });
});
