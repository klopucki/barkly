import { FavoritesService } from '../../shared/favorites.service';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { AuthService } from '../../features/auth/auth.service';
import { DogService } from '../../features/dogs/dog.service';
import { SchoolService } from '../../features/schools/school.service';
import { Training } from '../../features/trainings/training.model';
import { TrainingService } from '../../features/trainings/training.service';
import { TrainingDetails } from './training-details';
import { Booking } from '../../features/bookings/components/booking-form/booking.model';

describe('training navigation', () => {
  it('ignores a failed booking decision after navigating to a different training', () => {
    const params = new BehaviorSubject(convertToParamMap({ id: '1' }));
    const first = new Subject<Booking>();
    const second = new Subject<Booking>();
    const decide = vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: params.value }, paramMap: params },
        },
        { provide: FavoritesService, useValue: {} },
        { provide: AuthService, useValue: { currentUser: signal({ id: 1 }) } },
        { provide: DogService, useValue: {} },
        { provide: SchoolService, useValue: {} },
        {
          provide: TrainingService,
          useValue: { decideBooking$: decide, getMyBookings$: () => of([]) },
        },
      ],
    });
    const page = TestBed.runInInjectionContext(() => new TrainingDetails());
    const loadTraining = vi.spyOn(page, 'loadTraining').mockImplementation(() => {});
    vi.spyOn(page, 'loadMessages').mockReturnValue(undefined);
    page.ngOnInit();
    page.decideBooking({ id: 101, trainingId: 1 } as Booking, 'CONFIRMED');
    params.next(convertToParamMap({ id: '2' }));
    const booking = { id: 102, trainingId: 2, status: 'PENDING' } as Booking;
    page.bookings.set([booking]);
    page.decideBooking(booking, 'DECLINED');

    first.error(new Error('offline'));
    expect(page.bookingDecisionError()).toBe('');
    expect(page.decidingBookingId()).toBe(102);
    second.next({ ...booking, status: 'DECLINED' });
    expect(page.bookings()[0].status).toBe('DECLINED');
    expect(page.decidingBookingId()).toBeNull();
    expect(loadTraining).toHaveBeenCalledTimes(3);
  });

  it('ignores a stale message response after returning to the same training', () => {
    const params = new BehaviorSubject(convertToParamMap({ id: '1' }));
    TestBed.configureTestingModule({
      imports: [TrainingDetails],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: params.value }, paramMap: params },
        },
        { provide: FavoritesService, useValue: { loaded: () => false, has: () => false } },
        { provide: AuthService, useValue: { currentUser: signal({ id: 1, role: 'USER' }) } },
        { provide: DogService, useValue: { mine$: () => of([]) } },
        { provide: SchoolService, useValue: { mine$: () => of([]), all$: () => of([]) } },
        {
          provide: TrainingService,
          useValue: {
            getTrainingById$: (id: number) =>
              of({
                id,
                schoolId: 1,
                title: 'Trening',
                trainerName: 'Ala',
                startAt: '2099-01-01',
                capacity: null,
                bookedCount: 0,
                imageKey: null,
                pawCount: 0,
              }),
            getMyBookings$: () => of([]),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(TrainingDetails);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const old = http.expectOne((request) => request.url === '/api/trainings/1/messages');
    params.next(convertToParamMap({ id: '2' }));
    const other = http.expectOne((request) => request.url === '/api/trainings/2/messages');
    params.next(convertToParamMap({ id: '1' }));
    const newest = http.expectOne((request) => request.url === '/api/trainings/1/messages');
    newest.flush([{ id: 2, message: 'Nowa' }]);
    old.flush([{ id: 1, message: 'Stara' }]);
    other.flush([]);
    expect(fixture.componentInstance.messages().map((message) => message.message)).toEqual([
      'Nowa',
    ]);
    http.verify();
  });
  it('lets the user retry a failed training message request', () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: '1' }) } },
        },
        { provide: FavoritesService, useValue: {} },
        { provide: AuthService, useValue: { currentUser: signal({ id: 1 }) } },
        { provide: DogService, useValue: {} },
        { provide: SchoolService, useValue: {} },
        { provide: TrainingService, useValue: {} },
      ],
    });
    const page = TestBed.runInInjectionContext(() => new TrainingDetails());
    const http = TestBed.inject(HttpTestingController);
    page.loadMessages();
    http
      .expectOne((request) => request.url === '/api/trainings/1/messages')
      .flush({}, { status: 500, statusText: 'Error' });
    expect(page.messagesError()).toBe(true);
    page.retryMessages();
    http
      .expectOne((request) => request.url === '/api/trainings/1/messages')
      .flush([{ id: 2, message: 'Aktualizacja' }]);
    expect(page.messagesError()).toBe(false);
    expect(page.messages()[0].message).toBe('Aktualizacja');
    http.verify();
  });
  it('loads the selected training and ignores a late response from the previous page', () => {
    const params = new BehaviorSubject(convertToParamMap({ id: '1' }));
    const first = new Subject<Training>();
    const second = new Subject<Training>();
    TestBed.configureTestingModule({
      imports: [TrainingDetails],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: params.value }, paramMap: params },
        },
        {
          provide: FavoritesService,
          useValue: { loaded: () => false, has: () => false, toggle: vi.fn() },
        },
        { provide: AuthService, useValue: { currentUser: signal(null) } },
        { provide: DogService, useValue: {} },
        { provide: SchoolService, useValue: { all$: () => of([]) } },
        {
          provide: TrainingService,
          useValue: { getTrainingById$: (id: number) => (id === 1 ? first : second) },
        },
      ],
    });
    const fixture = TestBed.createComponent(TrainingDetails);
    fixture.detectChanges();
    params.next(convertToParamMap({ id: '2' }));
    second.next({ id: 2, schoolId: 2, title: 'Drugie zajęcia' } as Training);
    first.next({ id: 1, schoolId: 1, title: 'Pierwsze zajęcia' } as Training);
    expect(fixture.componentInstance.training()?.id).toBe(2);
  });

  it('does not apply a late reaction to a different training or send it twice', () => {
    const pending = new Subject<Training>();
    const togglePaw = vi.fn(() => pending.asObservable());
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: '1' }) } },
        },
        {
          provide: FavoritesService,
          useValue: { loaded: () => false, has: () => false, toggle: vi.fn() },
        },
        { provide: AuthService, useValue: { currentUser: signal({ id: 1 }) } },
        { provide: DogService, useValue: {} },
        { provide: SchoolService, useValue: {} },
        { provide: TrainingService, useValue: { togglePaw$: togglePaw } },
      ],
    });
    const page = TestBed.runInInjectionContext(() => new TrainingDetails());
    page.training.set({ id: 1, pawCount: 0 } as Training);
    page.togglePaw();
    page.togglePaw();
    expect(togglePaw).toHaveBeenCalledTimes(1);
    page.trainingId.set(2);
    page.training.set({ id: 2, pawCount: 7 } as Training);
    pending.next({ id: 1, pawCount: 1, pawedByCurrentUser: true } as Training);
    expect(page.training()?.pawCount).toBe(7);
  });

  it('does not replace refreshed training data with an older response', () => {
    const first = new Subject<Training>();
    const second = new Subject<Training>();
    const fetch = vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: '1' }) } },
        },
        {
          provide: FavoritesService,
          useValue: { loaded: () => false, has: () => false, toggle: vi.fn() },
        },
        { provide: AuthService, useValue: { currentUser: signal(null) } },
        { provide: DogService, useValue: {} },
        { provide: SchoolService, useValue: { all$: () => of([]) } },
        { provide: TrainingService, useValue: { getTrainingById$: fetch } },
      ],
    });
    const page = TestBed.runInInjectionContext(() => new TrainingDetails());
    page.loadTraining();
    page.loadTraining();
    second.next({ id: 1, schoolId: 2, bookedCount: 2 } as Training);
    first.next({ id: 1, schoolId: 2, bookedCount: 1 } as Training);
    expect(page.training()?.bookedCount).toBe(2);
  });
});
