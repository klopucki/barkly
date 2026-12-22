import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { of } from 'rxjs';
import { AuthService } from '../../features/auth/auth.service';
import { SchoolService } from '../../features/schools/school.service';
import { FavoritesService } from '../../shared/favorites.service';
import { Schools } from './schools';
import { provideRouter } from '@angular/router';

it('keeps server-filtered schools visible while favorites load and ignores an older response', () => {
  const first = new Subject<any>();
  const second = new Subject<any>();
  const search = vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second);
  TestBed.configureTestingModule({
    providers: [
      { provide: SchoolService, useValue: { search$: search } },
      { provide: AuthService, useValue: { currentUser: signal({ id: 1 }) } },
      { provide: FavoritesService, useValue: { loaded: () => false, has: () => false } },
    ],
  });
  const page = TestBed.runInInjectionContext(() => new Schools());
  page.ngOnInit();
  page.toggleFavorites();
  second.next({ items: [{ id: 2, name: 'Ulubiona' }], page: 0, totalPages: 1 });
  first.next({ items: [{ id: 1, name: 'Poprzednia' }], page: 0, totalPages: 1 });
  expect(page.filteredItems().map((school) => school.id)).toEqual([2]);
});

it('does not repeat a debounced search after switching to favorites', () => {
  const search = vi.fn(() => of({ items: [], page: 0, totalPages: 0 }));
  TestBed.configureTestingModule({
    providers: [
      { provide: SchoolService, useValue: { search$: search } },
      { provide: AuthService, useValue: { currentUser: signal({ id: 1 }) } },
      { provide: FavoritesService, useValue: { loaded: () => false, has: () => false } },
    ],
  });
  const page = TestBed.runInInjectionContext(() => new Schools());
  vi.useFakeTimers();
  try {
    page.search('Warszawa');
    page.toggleFavorites();
    expect(search).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenCalledWith('Warszawa', 0, 20, true);
    vi.advanceTimersByTime(250);
    expect(search).toHaveBeenCalledTimes(1);
  } finally {
    page.ngOnDestroy();
    vi.useRealTimers();
  }
});

it('refreshes favorite school pages after a removal succeeds', () => {
  const search = vi.fn(() => of({ items: [], page: 0, totalPages: 0 }));
  TestBed.configureTestingModule({
    providers: [
      { provide: SchoolService, useValue: { search$: search } },
      { provide: AuthService, useValue: { currentUser: signal({ id: 1 }) } },
      {
        provide: FavoritesService,
        useValue: {
          has: () => true,
          toggle: (_kind: string, _id: number, done: () => void) => done(),
        },
      },
    ],
  });
  const page = TestBed.runInInjectionContext(() => new Schools());
  page.favoritesOnly.set(true);
  page.toggleSchoolFavorite(3);
  expect(search).toHaveBeenCalledWith('', 0, 20, true);
});

it('refreshes if the favorite filter is opened while removal is still pending', () => {
  const search = vi.fn(() => of({ items: [], page: 0, totalPages: 0 }));
  let saved = () => {};
  TestBed.configureTestingModule({
    providers: [
      { provide: SchoolService, useValue: { search$: search } },
      { provide: AuthService, useValue: { currentUser: signal({ id: 1 }) } },
      {
        provide: FavoritesService,
        useValue: {
          has: () => true,
          toggle: (_kind: string, _id: number, done: () => void) => {
            saved = done;
          },
        },
      },
    ],
  });
  const page = TestBed.runInInjectionContext(() => new Schools());
  page.toggleSchoolFavorite(3);
  page.favoritesOnly.set(true);
  saved();
  expect(search).toHaveBeenCalledWith('', 0, 20, true);
});

it('shows the school placeholder if its photo cannot be loaded', () => {
  TestBed.configureTestingModule({
    imports: [Schools],
    providers: [
      provideRouter([]),
      {
        provide: SchoolService,
        useValue: {
          search$: () =>
            of({
              items: [
                {
                  id: 1,
                  name: 'Szkoła',
                  slug: 'szkola',
                  images: [],
                  profileImageKey: 'photo.jpg',
                  description: '**Spokojna nauka** <script>zły tekst</script>',
                },
              ],
              page: 0,
              totalPages: 1,
            }),
        },
      },
      { provide: AuthService, useValue: { currentUser: signal(null) } },
      { provide: FavoritesService, useValue: { loaded: () => false, has: () => false } },
    ],
  });
  const fixture = TestBed.createComponent(Schools);
  fixture.detectChanges();
  expect(fixture.nativeElement.querySelector('.catalog-excerpt strong')?.textContent).toBe(
    'Spokojna nauka',
  );
  expect(fixture.nativeElement.querySelector('.catalog-excerpt script')).toBeNull();
  const photo = fixture.nativeElement.querySelector('.catalog-visual img') as HTMLImageElement;
  expect(photo).toBeTruthy();
  photo.dispatchEvent(new Event('error'));
  fixture.detectChanges();
  expect(fixture.nativeElement.querySelector('.catalog-no-photo')).toBeTruthy();
});
