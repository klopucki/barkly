import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService, CurrentUser } from '../../features/auth/auth.service';
import { DogService } from '../../features/dogs/dog.service';
import { SchoolService } from '../../features/schools/school.service';
import { TrainingService } from '../../features/trainings/training.service';
import { Training } from '../../features/trainings/training.model';
import { PageResult } from '../../shared/page-result';
import { Home } from './home';
import { of, throwError } from 'rxjs';

describe('Home', () => {
  const currentUser = signal<CurrentUser | null>(null);
  const sessionResolved = signal(true);
  let http: HttpTestingController;
  const searchTrainings = vi.fn((): import('rxjs').Observable<PageResult<Training>> =>
    of({ items: [], page: 0, size: 4, totalItems: 0, totalPages: 0 }),
  );

  beforeEach(() => {
    currentUser.set(null);
    sessionResolved.set(true);
    searchTrainings.mockReset();
    searchTrainings.mockReturnValue(
      of({ items: [], page: 0, size: 4, totalItems: 0, totalPages: 0 }),
    );
    TestBed.configureTestingModule({
      imports: [Home],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { currentUser, sessionResolved } },
        {
          provide: TrainingService,
          useValue: {
            search$: searchTrainings,
            communityFeed$: () => of({ items: [], page: 0, size: 6, totalItems: 0, totalPages: 0 }),
            getMyBookings$: () => of([]),
            getTrainingMessages$: () => of([]),
          },
        },
        {
          provide: DogService,
          useValue: {
            mine$: () => of([]),
            postFeedPage$: () => of({ items: [], page: 0, size: 20, hasMore: false }),
            one$: () => of(null),
          },
        },
        {
          provide: SchoolService,
          useValue: {
            all$: () => of([]),
            searchNews$: () => of({ items: [], page: 0, size: 6, totalItems: 0, totalPages: 0 }),
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('shows visitors the guest page without fetching private data', () => {
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Zaloguj się');
    http.expectNone('/api/my/home');
  });

  it('shows upcoming activities and account links for a signed-in user', () => {
    currentUser.set({ id: 1, email: 'a@example.test', displayName: 'Ala', role: 'USER' });
    searchTrainings.mockReturnValueOnce(
      of({
        items: [
          {
            id: 8,
            title: 'Spacer',
            trainerName: 'Jan Kowalski',
            startAt: '2030-01-03T10:00:00',
            locationAddress: 'Park miejski',
          } as Training,
        ],
        page: 0,
        size: 4,
        totalItems: 1,
        totalPages: 1,
      }),
    );
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    http.expectOne('/api/my/home').flush({
      managesSchools: true,
      pendingInvitations: 1,
    });
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Spacer');
    expect(text).toContain('Park miejski');
    expect(text).toContain('Zaproszenia do współpracy (1)');
    expect(text).toContain('Przejdź do swojej szkoły');
  });

  it('distinguishes failed activities from an empty result', () => {
    currentUser.set({ id: 1, email: 'a@example.test', displayName: 'Ala', role: 'USER' });
    searchTrainings.mockReturnValueOnce(throwError(() => new Error('offline')));
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    http.expectOne('/api/my/home').flush({ managesSchools: false, pendingInvitations: 0 });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nie udało się pobrać zajęć');
    expect(fixture.nativeElement.textContent).not.toContain(
      'Nie ma jeszcze nadchodzących wydarzeń',
    );
  });
});
