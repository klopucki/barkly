import { FavoritesService } from '../../shared/favorites.service';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../features/auth/auth.service';
import { DogService } from '../../features/dogs/dog.service';
import { SchoolService } from '../../features/schools/school.service';
import { TrainingService } from '../../features/trainings/training.service';
import { TrainingDetails } from './training-details';

describe('Training booking visibility', () => {
  it('uses the owner calendar to identify booked dogs without requesting the participant list', () => {
    const getBookingsForTraining = vi.fn(() => of([]));
    const saved = signal(false);
    const toggle = vi.fn(() => saved.set(!saved()));
    const currentUser = signal<{ id: number; role: string } | null>(null);
    TestBed.configureTestingModule({
      imports: [TrainingDetails],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: { get: () => '1' } },
            paramMap: of({ get: () => '1' }),
          },
        },
        { provide: FavoritesService, useValue: { loaded: () => true, has: () => saved(), toggle } },
        { provide: AuthService, useValue: { currentUser } },
        { provide: DogService, useValue: { mine$: () => of([{ id: 8, name: 'Azor' }]) } },
        { provide: SchoolService, useValue: { mine$: () => of([]), all$: () => of([]) } },
        {
          provide: TrainingService,
          useValue: {
            getTrainingById$: () =>
              of({
                id: 1,
                schoolId: 2,
                title: 'Trening',
                trainerName: 'Ala',
                startAt: '2099-01-01T10:00:00',
                capacity: 10,
                bookedCount: 1,
                imageKey: null,
                pawCount: 0,
                pawedByCurrentUser: false,
              }),
            getBookingsForTraining$: getBookingsForTraining,
            getMyBookings$: () => of([{ trainingId: 1, dogId: 8 }]),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(TrainingDetails);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Zaloguj się, aby zapisać psa');
    currentUser.set({ id: 1, role: 'USER' });
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http
      .expectOne((request) => request.url === '/api/trainings/1/messages')
      .flush({}, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Wszystkie Twoje psy są zapisane');
    expect(fixture.nativeElement.textContent).not.toContain('Nie ma jeszcze zapisów');
    expect(fixture.nativeElement.textContent).not.toContain('Edytuj trening');
    const favorite = [...fixture.nativeElement.querySelectorAll('button')].find((button: any) =>
      button.textContent.includes('Zapisz w ulubionych'),
    ) as HTMLButtonElement;
    expect(favorite).toBeTruthy();
    favorite.click();
    fixture.detectChanges();
    expect(toggle).toHaveBeenCalledWith('training', 1);
    expect(favorite.getAttribute('aria-pressed')).toBe('true');
    expect(getBookingsForTraining).not.toHaveBeenCalled();
    http.verify();
  });
});
