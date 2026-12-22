import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { AuthService } from '../../features/auth/auth.service';
import { SchoolService } from '../../features/schools/school.service';
import { TrainingService } from '../../features/trainings/training.service';
import { AccessService } from '../../features/access/access.service';
import { Me } from './me';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { FavoritesService } from '../../shared/favorites.service';
import { ActivatedRoute } from '@angular/router';

it('filters saved items by category', () => {
  const page = (items: unknown[]) => ({ items, page: 0, totalItems: items.length });
  TestBed.configureTestingModule({
    imports: [Me],
    providers: [
      {
        provide: FavoritesService,
        useValue: { loaded: () => false, has: () => false, toggle: vi.fn() },
      },
      provideRouter([]),
      provideHttpClient(),
      {
        provide: AuthService,
        useValue: {
          currentUser: signal({ displayName: 'Ania', email: 'a@example.com', role: 'USER' }),
        },
      },
      {
        provide: SchoolService,
        useValue: {
          search$: () =>
            of(page([{ id: 1, name: 'Szkoła Figi', slug: 'figa', address: 'Warszawa' }])),
          searchNews$: () => of(page([{ id: 3, title: 'Psie porady', schoolName: 'Szkoła Figi' }])),
        },
      },
      {
        provide: TrainingService,
        useValue: {
          search$: () => of(page([{ id: 2, title: 'Nauka spaceru', trainerName: 'Ania' }])),
        },
      },
      { provide: AccessService, useValue: { pending: () => of([]) } },
    ],
  });
  const fixture = TestBed.createComponent(Me);
  const component = fixture.componentInstance;
  vi.spyOn(component, 'loadDogs');
  vi.spyOn(component, 'loadBookings');
  vi.spyOn(component, 'loadStories');
  fixture.detectChanges();
  const buttons = fixture.nativeElement.querySelectorAll(
    '.me-favorite-filters button',
  ) as NodeListOf<HTMLButtonElement>;
  buttons[3].click();
  fixture.detectChanges();
  const favorites = fixture.nativeElement.querySelector('#ulubione');
  expect(favorites.textContent).toContain('Psie porady');
  expect(favorites.textContent).not.toContain('Nauka spaceru');
  expect(favorites.querySelector('a[href="/schools/figa"]')).toBeNull();
  expect(buttons[3].getAttribute('aria-pressed')).toBe('true');
});

it('loads only saved items on the dedicated saved page', () => {
  const empty = () => of({ items: [], page: 0, totalItems: 0 });
  const schoolSearch = vi.fn(empty);
  const articleSearch = vi.fn(empty);
  const trainingSearch = vi.fn(empty);
  TestBed.configureTestingModule({
    imports: [Me],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      { provide: ActivatedRoute, useValue: { snapshot: { routeConfig: { path: 'saved' } } } },
      {
        provide: AuthService,
        useValue: {
          currentUser: signal({ displayName: 'Ania', email: 'a@example.com', role: 'USER' }),
        },
      },
      {
        provide: FavoritesService,
        useValue: { loaded: () => true, has: () => false, toggle: vi.fn() },
      },
      {
        provide: SchoolService,
        useValue: { search$: schoolSearch, searchNews$: articleSearch },
      },
      { provide: TrainingService, useValue: { search$: trainingSearch } },
      { provide: AccessService, useValue: { pending: vi.fn() } },
    ],
  });
  const fixture = TestBed.createComponent(Me);
  const loadDogs = vi.spyOn(fixture.componentInstance, 'loadDogs');
  const loadBookings = vi.spyOn(fixture.componentInstance, 'loadBookings');
  const loadStories = vi.spyOn(fixture.componentInstance, 'loadStories');
  const loadInvitations = vi.spyOn(fixture.componentInstance, 'loadInvitations');
  fixture.detectChanges();
  expect(fixture.nativeElement.textContent).toContain('Zapisane');
  expect(fixture.nativeElement.querySelector('.me-profile')).toBeNull();
  expect(schoolSearch).toHaveBeenCalledOnce();
  expect(articleSearch).toHaveBeenCalledOnce();
  expect(trainingSearch).toHaveBeenCalledOnce();
  expect(loadDogs).not.toHaveBeenCalled();
  expect(loadBookings).not.toHaveBeenCalled();
  expect(loadStories).not.toHaveBeenCalled();
  expect(loadInvitations).not.toHaveBeenCalled();
});

it('keeps the dog overview compact and links to the full list', () => {
  const empty = () => of({ items: [], page: 0, totalItems: 0 });
  TestBed.configureTestingModule({
    imports: [Me],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      {
        provide: AuthService,
        useValue: {
          currentUser: signal({ displayName: 'Ania', email: 'a@example.com', role: 'USER' }),
        },
      },
      { provide: FavoritesService, useValue: { loaded: () => false, has: () => false } },
      { provide: SchoolService, useValue: { search$: empty, searchNews$: empty } },
      { provide: TrainingService, useValue: { search$: empty } },
      { provide: AccessService, useValue: { pending: () => of([]) } },
    ],
  });
  const fixture = TestBed.createComponent(Me);
  vi.spyOn(fixture.componentInstance, 'loadDogs').mockImplementation(() => {});
  vi.spyOn(fixture.componentInstance, 'loadBookings').mockImplementation(() => {});
  vi.spyOn(fixture.componentInstance, 'loadStories').mockImplementation(() => {});
  fixture.componentInstance.dogs.set(
    Array.from(
      { length: 4 },
      (_, index) => ({ id: index + 1, name: `Pies ${index + 1}`, images: [] }) as any,
    ),
  );
  fixture.detectChanges();
  const panel = fixture.nativeElement.querySelector('[aria-labelledby="my-dogs-title"]');
  expect(panel.querySelectorAll('.me-row')).toHaveLength(3);
  expect(panel.querySelector('.me-view-all')?.textContent).toContain('(4)');
});

it('removes a favorite from the list without navigating away', () => {
  const saved = signal(true);
  const empty = () => of({ items: [], page: 0, totalItems: 0 });
  const toggle = vi.fn(() => saved.set(false));
  TestBed.configureTestingModule({
    imports: [Me],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      { provide: FavoritesService, useValue: { loaded: () => true, has: () => saved(), toggle } },
      {
        provide: AuthService,
        useValue: {
          currentUser: signal({ displayName: 'Ania', email: 'a@example.com', role: 'USER' }),
        },
      },
      {
        provide: SchoolService,
        useValue: {
          search$: () =>
            of({
              items: [{ id: 1, name: 'Figa', slug: 'figa', address: 'Warszawa', images: [] }],
              page: 0,
              totalItems: 1,
            }),
          searchNews$: empty,
        },
      },
      { provide: TrainingService, useValue: { search$: empty } },
      { provide: AccessService, useValue: { pending: () => of([]) } },
    ],
  });
  const fixture = TestBed.createComponent(Me);
  vi.spyOn(fixture.componentInstance, 'loadDogs');
  vi.spyOn(fixture.componentInstance, 'loadBookings');
  vi.spyOn(fixture.componentInstance, 'loadStories');
  fixture.detectChanges();
  const remove = fixture.nativeElement.querySelector(
    '[aria-label="Usuń z ulubionych: Figa"]',
  ) as HTMLButtonElement;
  expect(remove).toBeTruthy();
  remove.focus();
  expect(remove.ownerDocument.activeElement).toBe(remove);
  remove.click();
  fixture.detectChanges();
  expect(toggle).toHaveBeenCalledWith('school', 1, expect.any(Function));
  expect(remove.ownerDocument.activeElement).toBe(
    fixture.nativeElement.querySelector('.me-favorite-filters button[aria-pressed="true"]'),
  );
  expect(fixture.nativeElement.textContent).toContain('Nie masz jeszcze ulubionych');
});

it('refreshes only the affected favorite category after a successful removal', () => {
  const search = vi.fn(() => of({ items: [], page: 0, totalItems: 0 }));
  const toggle = vi.fn((_kind: string, _id: number, saved: () => void) => saved());
  TestBed.configureTestingModule({
    imports: [Me],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      { provide: AuthService, useValue: {} },
      { provide: FavoritesService, useValue: { loaded: () => false, has: () => false, toggle } },
      { provide: SchoolService, useValue: { search$: search, searchNews$: search } },
      { provide: TrainingService, useValue: { search$: search } },
    ],
  });
  const component = TestBed.createComponent(Me).componentInstance;
  component.removeFavorite('school', 1);
  expect(search).toHaveBeenCalledExactlyOnceWith('', 0, 20, true);
  expect(component.favoriteState().schools.page).toBe(0);
});

it('uses only Barkly-hosted article images for favorite previews', () => {
  const empty = () => of({ items: [], page: 0, totalItems: 0 });
  TestBed.configureTestingModule({
    imports: [Me],
    providers: [
      {
        provide: FavoritesService,
        useValue: { loaded: () => false, has: () => false, toggle: vi.fn() },
      },
      provideRouter([]),
      provideHttpClient(),
      { provide: AuthService, useValue: {} },
      { provide: SchoolService, useValue: { search$: empty, searchNews$: empty } },
      { provide: TrainingService, useValue: { search$: empty } },
      { provide: AccessService, useValue: {} },
    ],
  });
  const component = TestBed.createComponent(Me).componentInstance;
  expect(component.articleImage('<img src="https://example.com/image.jpg">')).toBeNull();
  expect(component.articleImage('<img src="/api/training-images/photo.jpg">')).toBe(
    '/api/training-images/photo.jpg',
  );
});

it('loads dogs and bookings independently and allows retrying a failed request', () => {
  TestBed.configureTestingModule({
    imports: [Me],
    providers: [
      {
        provide: FavoritesService,
        useValue: { loaded: () => false, has: () => false, toggle: vi.fn() },
      },
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: AuthService, useValue: {} },
    ],
  });
  const component = TestBed.createComponent(Me).componentInstance;
  const http = TestBed.inject(HttpTestingController);
  component.loadDogs();
  component.loadBookings();
  http.expectOne('/api/my/dogs').flush([{ id: 1, name: 'Figa', images: [] }]);
  http.expectOne('/api/my/home').flush({}, { status: 500, statusText: 'Error' });
  expect(component.dogs()[0].name).toBe('Figa');
  expect(component.bookingsError()).toBe(true);
  component.loadBookings();
  http.expectOne('/api/my/home').flush({
    managesSchools: true,
    personalBookings: [
      {
        bookingId: 2,
        trainingId: 3,
        trainingTitle: 'Spacer',
        dogName: 'Figa',
        startAt: '2030-01-01T10:00:00',
      },
    ],
  });
  expect(component.bookings()[0].trainingTitle).toBe('Spacer');
  expect(component.managesSchools()).toBe(true);
  expect(component.bookingsError()).toBe(false);
  http.verify();
});

it('requests only the signed-in user stories and can retry a failure', () => {
  TestBed.configureTestingModule({
    imports: [Me],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: FavoritesService, useValue: { loaded: () => false, has: () => false } },
      { provide: AuthService, useValue: {} },
    ],
  });
  const component = TestBed.createComponent(Me).componentInstance;
  const http = TestBed.inject(HttpTestingController);
  component.loadStories();
  const first = http.expectOne(
    (request) => request.url === '/api/dog-posts' && request.params.get('mine') === 'true',
  );
  first.flush({}, { status: 500, statusText: 'Error' });
  expect(component.storiesError()).toBe(true);
  component.loadStories();
  http
    .expectOne(
      (request) => request.url === '/api/dog-posts' && request.params.get('mine') === 'true',
    )
    .flush([{ id: 4, dogName: 'Figa', content: 'Spacer' }]);
  expect(component.myStories()[0].content).toBe('Spacer');
  expect(component.storiesError()).toBe(false);
  http.verify();
});

it('loads subsequent favorite pages without duplicating requests or items', () => {
  const secondPage = new Subject<any>();
  const search = vi.fn((_query: string, page: number) =>
    page === 0 ? of({ items: [{ id: 1 }], page: 0, totalItems: 21 }) : secondPage,
  );
  const empty = () => of({ items: [], page: 0, totalItems: 0 });
  TestBed.configureTestingModule({
    imports: [Me],
    providers: [
      {
        provide: FavoritesService,
        useValue: { loaded: () => false, has: () => false, toggle: vi.fn() },
      },
      provideRouter([]),
      provideHttpClient(),
      { provide: AuthService, useValue: {} },
      { provide: SchoolService, useValue: { search$: search, searchNews$: empty } },
      { provide: TrainingService, useValue: { search$: empty } },
      { provide: AccessService, useValue: {} },
    ],
  });
  const component = TestBed.createComponent(Me).componentInstance;
  component.loadFavorites();
  component.loadMoreFavorites('schools');
  component.loadMoreFavorites('schools');
  expect(search).toHaveBeenCalledTimes(2);
  secondPage.next({ items: [{ id: 1 }, { id: 2 }], page: 1, totalItems: 21 });
  expect(component.favoriteSchools().map((school) => school.id)).toEqual([1, 2]);
  expect(component.favoriteState().schools.page).toBe(1);
  expect(component.favoriteState().schools.loading).toBe(false);
});
