import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../features/auth/auth.service';
import { FavoritesService } from '../../shared/favorites.service';
import { News } from './news';
import { of, Subject } from 'rxjs';
import { SchoolService } from '../../features/schools/school.service';

beforeEach(() => TestBed.resetTestingModule());

describe('News', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [News],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { currentUser: signal(null) } },
        { provide: FavoritesService, useValue: { has: () => false, toggle: vi.fn() } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('shows only same-origin stored images in article cards and loads more', () => {
    const fixture = TestBed.createComponent(News);
    fixture.detectChanges();
    const first = http.expectOne((request) => request.url === '/api/query/news');
    expect(first.request.params.get('page')).toBe('0');
    first.flush({
      items: [
        {
          id: 1,
          title: 'Artykuł',
          schoolName: 'Szkoła',
          authorDisplayName: 'Ala',
          content:
            '<img src="https://outside.test/track"><img src="/api/training-images/abc-123.jpg"><p>Treść</p>',
          publishedAt: '2030-01-01T00:00:00',
        },
        {
          id: 2,
          title: 'Bez zdjęcia',
          schoolName: 'Szkoła',
          authorDisplayName: 'Ola',
          content: '<img src="https://outside.test/image.jpg">',
          publishedAt: '2030-01-01T00:00:00',
        },
      ],
      page: 0,
      totalPages: 2,
    });
    fixture.detectChanges();
    expect(fixture.componentInstance.excerpt('<p>Spacery &amp; zabawa&nbsp;z psem</p>')).toBe(
      'Spacery & zabawa z psem',
    );
    expect(fixture.componentInstance.excerpt('<style>body{color:red}</style><p>Treść</p>')).toBe(
      'Treść',
    );
    const images = fixture.nativeElement.querySelectorAll('.journal-image img');
    expect(images.length).toBe(1);
    expect(images[0].getAttribute('src')).toBe('/api/training-images/abc-123.jpg');
    images[0].dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.journal-image img').length).toBe(0);
    expect(fixture.nativeElement.querySelectorAll('.journal-card-accent').length).toBe(2);
    fixture.componentInstance.loadMore();
    const next = http.expectOne((request) => request.url === '/api/query/news');
    expect(next.request.params.get('page')).toBe('1');
    next.flush({ items: [], page: 1, totalPages: 2 });
    expect(fixture.componentInstance.items().length).toBe(2);
  });
});

it('does not repeat a search after switching to favorite articles', () => {
  const searchNews = vi.fn(() => of({ items: [], page: 0, totalPages: 0 }));
  TestBed.configureTestingModule({
    providers: [
      { provide: SchoolService, useValue: { searchNews$: searchNews } },
      { provide: AuthService, useValue: { currentUser: signal({ id: 1 }) } },
      { provide: FavoritesService, useValue: { loaded: () => false, has: () => false } },
    ],
  });
  const page = TestBed.runInInjectionContext(() => new News());
  vi.useFakeTimers();
  try {
    page.search('spacery');
    page.toggleFavorites();
    expect(searchNews).toHaveBeenCalledTimes(1);
    expect(searchNews).toHaveBeenCalledWith('spacery', 0, 20, true);
    vi.advanceTimersByTime(250);
    expect(searchNews).toHaveBeenCalledTimes(1);
  } finally {
    page.ngOnDestroy();
    vi.useRealTimers();
  }
});

it('does not hide server-filtered favorite articles while favorite state is loading', () => {
  const first = new Subject<any>();
  const second = new Subject<any>();
  const searchNews = vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second);
  TestBed.configureTestingModule({
    providers: [
      { provide: SchoolService, useValue: { searchNews$: searchNews } },
      { provide: AuthService, useValue: { currentUser: signal({ id: 1 }) } },
      { provide: FavoritesService, useValue: { loaded: () => false, has: () => false } },
    ],
  });
  const page = TestBed.runInInjectionContext(() => new News());
  page.ngOnInit();
  page.toggleFavorites();
  second.next({ items: [{ id: 2, title: 'Ulubiony', content: '' }], page: 0, totalPages: 1 });
  first.next({ items: [{ id: 1, title: 'Poprzedni', content: '' }], page: 0, totalPages: 1 });
  expect(page.filteredItems().map((article) => article.id)).toEqual([2]);
});

it('refreshes favorite article pages after a removal succeeds', () => {
  const searchNews = vi.fn(() => of({ items: [], page: 0, totalPages: 0 }));
  TestBed.configureTestingModule({
    providers: [
      { provide: SchoolService, useValue: { searchNews$: searchNews } },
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
  const page = TestBed.runInInjectionContext(() => new News());
  page.favoritesOnly.set(true);
  page.toggleArticleFavorite(3);
  expect(searchNews).toHaveBeenCalledWith('', 0, 20, true);
});
