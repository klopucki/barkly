import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { AuthService } from '../../features/auth/auth.service';
import { SchoolDashboard } from './school-dashboard';

describe('SchoolDashboard', () => {
  it('opens the requested school from the managed list', () => {
    TestBed.configureTestingModule({
      imports: [SchoolDashboard],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ schoolId: '2' }) } },
        },
        {
          provide: AuthService,
          useValue: { currentUser: signal({ id: 1, displayName: 'Ala', role: 'USER' }) },
        },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SchoolDashboard);
    fixture.detectChanges();
    http
      .expectOne('/api/my/home')
      .flush({ managesSchools: true, schoolTrainings: [], recentRegistrations: [] });
    http.expectOne('/api/my/schools').flush([{ id: 2, name: 'Druga', slug: 'druga' }]);
    http
      .expectOne(
        (request) => request.url === '/api/my/home' && request.params.get('schoolId') === '2',
      )
      .flush({ managesSchools: true, schoolTrainings: [], recentRegistrations: [] });
    fixture.detectChanges();
    expect(fixture.componentInstance.selectedSchoolId()).toBe(2);
    expect(fixture.nativeElement.querySelector('h1')?.textContent).toContain('Druga');
    http.verify();
  });
  it('does not request a school outside the managed list', () => {
    TestBed.configureTestingModule({
      imports: [SchoolDashboard],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ schoolId: '9' }) } },
        },
        {
          provide: AuthService,
          useValue: { currentUser: signal({ id: 1, displayName: 'Ala', role: 'USER' }) },
        },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SchoolDashboard);
    fixture.detectChanges();
    http
      .expectOne('/api/my/home')
      .flush({ managesSchools: true, schoolTrainings: [], recentRegistrations: [] });
    http.expectOne('/api/my/schools').flush([{ id: 2, name: 'Druga', slug: 'druga' }]);
    fixture.detectChanges();
    expect(fixture.componentInstance.selectedSchoolId()).toBeNull();
    http.expectNone((request) => request.url === '/api/my/home' && request.params.has('schoolId'));
    http.verify();
  });
  it('shows only trainings and registrations of the selected school', () => {
    TestBed.configureTestingModule({
      imports: [SchoolDashboard],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({ id: 1, displayName: 'Ala', role: 'USER' }),
            sessionResolved: signal(true),
          },
        },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SchoolDashboard);
    fixture.detectChanges();
    http.expectOne('/api/my/home').flush({
      managesSchools: true,
      pendingInvitations: 0,
      personalBookings: [],
      schoolTrainings: [
        {
          trainingId: 1,
          title: 'Pierwsze zajęcia',
          startAt: '2030-01-01T10:00:00',
          schoolId: 1,
          schoolName: 'Pierwsza',
          bookedCount: 1,
          capacity: 5,
        },
        {
          trainingId: 2,
          title: 'Drugie zajęcia',
          startAt: '2030-01-02T10:00:00',
          schoolId: 2,
          schoolName: 'Druga',
          bookedCount: 1,
          capacity: 5,
        },
      ],
      recentRegistrations: [
        {
          trainingId: 1,
          trainingTitle: 'Pierwsze zajęcia',
          schoolId: 1,
          schoolName: 'Pierwsza',
          ownerName: 'Adam',
          dogName: 'Azor',
          createdAt: '2029-01-01T10:00:00',
        },
        {
          trainingId: 2,
          trainingTitle: 'Drugie zajęcia',
          schoolId: 2,
          schoolName: 'Druga',
          ownerName: 'Basia',
          dogName: 'Burek',
          createdAt: '2029-01-01T10:00:00',
        },
      ],
    });
    http.expectOne('/api/my/schools').flush([
      { id: 1, name: 'Pierwsza', slug: 'pierwsza' },
      { id: 2, name: 'Druga', slug: 'druga' },
    ]);
    fixture.detectChanges();
    const choices = fixture.nativeElement.querySelectorAll(
      '.school-choice',
    ) as NodeListOf<HTMLButtonElement>;
    expect(choices.length).toBe(2);
    choices[1].click();
    http
      .expectOne(
        (request) => request.url === '/api/my/home' && request.params.get('schoolId') === '2',
      )
      .flush({}, { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nie udało się pobrać danych');
    (fixture.nativeElement.querySelector('app-retry-notice button') as HTMLButtonElement).click();
    http
      .expectOne(
        (request) => request.url === '/api/my/home' && request.params.get('schoolId') === '2',
      )
      .flush({
        managesSchools: true,
        schoolTrainings: [
          {
            trainingId: 2,
            title: 'Drugie zajęcia',
            startAt: '2030-01-02T10:00:00',
            schoolId: 2,
            schoolName: 'Druga',
            bookedCount: 1,
            capacity: 5,
          },
        ],
        recentRegistrations: [
          {
            trainingId: 2,
            trainingTitle: 'Drugie zajęcia',
            schoolId: 2,
            schoolName: 'Druga',
            ownerName: 'Basia',
            dogName: 'Burek',
            createdAt: '2029-01-01T10:00:00',
          },
        ],
      });
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('select') as HTMLSelectElement).value).toBe('2');
    expect(
      fixture.nativeElement.querySelectorAll('.school-choice')[1].getAttribute('aria-pressed'),
    ).toBe('true');
    expect(fixture.nativeElement.textContent).toContain('Drugie zajęcia');
    expect(fixture.nativeElement.textContent).toContain('Basia i Burek');
    expect(
      fixture.nativeElement.querySelector('a[href="/schools/druga?newArticle=1"]')?.textContent,
    ).toContain('Napisz artykuł');
    expect(fixture.nativeElement.textContent).not.toContain('Pierwsze zajęcia');
    expect(fixture.nativeElement.textContent).not.toContain('Adam i Azor');
    http.verify();
  });
});
