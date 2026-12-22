import { FavoritesService } from '../../shared/favorites.service';
import { provideHttpClient } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, Subject } from 'rxjs';
import { AuthService } from '../../features/auth/auth.service';
import { DogService } from '../../features/dogs/dog.service';
import { SchoolService } from '../../features/schools/school.service';
import { Training } from '../../features/trainings/training.model';
import { TrainingService } from '../../features/trainings/training.service';
import { TrainingDetails } from './training-details';
import { TrainingCreatePayload } from '../../features/trainings/training.model';

it('keeps the booking dialog open during saving and after a failed request', () => {
  const pending = new Subject<any>();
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
      {
        provide: TrainingService,
        useValue: { createBooking$: () => pending, getMyBookings$: () => of([]) },
      },
    ],
  });
  const page = TestBed.runInInjectionContext(() => new TrainingDetails());
  page.training.set({ id: 1, bookedCount: 0 } as Training);
  page.openBookingModal();
  page.submitBooking({ ownerName: 'Ala', email: 'ala@example.com', dogName: 'Luna', notes: '' });
  page.closeBookingModal();
  expect(page.isBookingModalOpen()).toBe(true);
  pending.error({ error: { message: 'Brak miejsc' } });
  expect(page.isBookingModalOpen()).toBe(true);
  expect(page.bookingError()).toBe('Brak miejsc');
  expect(page.bookingSaving()).toBe(false);
});

it('copies a direct link to the current training', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  try {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: '1' }) } },
        },
        { provide: FavoritesService, useValue: {} },
        { provide: AuthService, useValue: { currentUser: signal(null) } },
        { provide: DogService, useValue: {} },
        { provide: SchoolService, useValue: {} },
        { provide: TrainingService, useValue: {} },
      ],
    });
    const page = TestBed.runInInjectionContext(() => new TrainingDetails());
    page.trainingId.set(17);
    page.training.set({ id: 17 } as Training);
    await page.copyTrainingLink();
    expect(writeText).toHaveBeenCalledWith(new URL('/trainings/17', window.location.origin).href);
    expect(page.shareMessage()).toContain('skopiowany');
  } finally {
    vi.unstubAllGlobals();
  }
});

it('does not show an old share confirmation after changing training', async () => {
  let finish!: () => void;
  vi.stubGlobal('navigator', {
    clipboard: { writeText: () => new Promise<void>((resolve) => (finish = resolve)) },
  });
  try {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: '1' }) } },
        },
        { provide: FavoritesService, useValue: {} },
        { provide: AuthService, useValue: { currentUser: signal(null) } },
        { provide: DogService, useValue: {} },
        { provide: SchoolService, useValue: {} },
        { provide: TrainingService, useValue: {} },
      ],
    });
    const page = TestBed.runInInjectionContext(() => new TrainingDetails());
    page.training.set({ id: 1 } as Training);
    const pending = page.copyTrainingLink();
    page.trainingId.set(2);
    finish();
    await pending;
    expect(page.shareMessage()).toBe('');
  } finally {
    vi.unstubAllGlobals();
  }
});

it('passes the selected scope when updating a recurring training series', () => {
  const updated = { id: 7, seriesId: 'series-a', bookedCount: 0 } as Training;
  const updateTraining$ = vi.fn(() => of(updated));
  const page = createSeriesPage({ updateTraining$ });
  const submission = {
    training: { schoolId: 1, title: 'Trening cykliczny' } as TrainingCreatePayload,
    image: null,
  };

  page.openEditModal();
  expect(page.editSeriesAllFuture()).toBe(false);
  page.editSeriesAllFuture.set(true);
  page.updateTraining(submission);

  expect(updateTraining$).toHaveBeenCalledWith(7, submission.training, true);
});

it('passes the selected cancellation scope for a recurring training series', () => {
  const deleteTraining = vi.fn(() => of(undefined));
  const page = createSeriesPage({ deleteTraining });

  page.openDeleteTraining();
  expect(page.deleteSeriesAllFuture()).toBe(false);
  page.deleteSeriesAllFuture.set(true);
  page.confirmDeleteTraining();

  expect(deleteTraining).toHaveBeenCalledWith(7, true);
});

function createSeriesPage(trainingService: Partial<TrainingService>): TrainingDetails {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(),
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { paramMap: convertToParamMap({ id: '7' }) } },
      },
      { provide: FavoritesService, useValue: {} },
      { provide: AuthService, useValue: { currentUser: signal({ id: 1 }) } },
      { provide: DogService, useValue: { mine$: () => of([]) } },
      { provide: SchoolService, useValue: {} },
      {
        provide: TrainingService,
        useValue: {
          getMyBookings$: () => of([]),
          getTrainingMessages$: () => of([]),
          ...trainingService,
        },
      },
    ],
  });
  vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  const page = TestBed.runInInjectionContext(() => new TrainingDetails());
  page.training.set({ id: 7, schoolId: 1, seriesId: 'series-a', bookedCount: 0 } as Training);
  return page;
}
