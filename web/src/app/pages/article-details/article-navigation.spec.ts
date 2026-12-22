import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { signal } from '@angular/core';
import { SchoolNews } from '../../features/schools/school.model';
import { SchoolService } from '../../features/schools/school.service';
import { ArticleDetails } from './article-details';
import { AuthService } from '../../features/auth/auth.service';
import { FavoritesService } from '../../shared/favorites.service';

it('allows a signed-in reader to save the article', () => {
  const saved = signal(false);
  const toggle = vi.fn(() => saved.set(!saved()));
  TestBed.configureTestingModule({
    imports: [ArticleDetails],
    providers: [
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '1' })) } },
      { provide: AuthService, useValue: { currentUser: signal({ id: 1 }) } },
      { provide: FavoritesService, useValue: { loaded: () => true, has: () => saved(), toggle } },
      {
        provide: SchoolService,
        useValue: {
          searchNews$: () => of({ items: [] }),
          newsById$: () =>
            of({
              id: 1,
              title: 'Artykuł',
              schoolName: 'Szkoła',
              schoolSlug: 'szkola',
              authorDisplayName: 'Ala',
              content: '',
              publishedAt: '2030-01-01',
            }),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(ArticleDetails);
  fixture.detectChanges();
  const button = fixture.nativeElement.querySelector('.article-save') as HTMLButtonElement;
  expect(button.getAttribute('aria-pressed')).toBe('false');
  expect(fixture.nativeElement.querySelector('a[href="/schools/szkola"]')).toBeTruthy();
  button.click();
  fixture.detectChanges();
  expect(toggle).toHaveBeenCalledWith('article', 1);
  expect(button.getAttribute('aria-pressed')).toBe('true');
});

it('separates a connection failure from a missing article and responds to route changes', () => {
  const params = new BehaviorSubject(convertToParamMap({ id: '1' }));
  const second = new Subject<SchoolNews>();
  TestBed.configureTestingModule({
    providers: [
      { provide: ActivatedRoute, useValue: { paramMap: params } },
      { provide: AuthService, useValue: {} },
      { provide: FavoritesService, useValue: {} },
      {
        provide: SchoolService,
        useValue: {
          searchNews$: () => of({ items: [] }),
          newsById$: (id: number) => (id === 1 ? throwError(() => ({ status: 500 })) : second),
        },
      },
    ],
  });
  const page = TestBed.runInInjectionContext(() => new ArticleDetails());
  page.ngOnInit();
  expect(page.loadError()).toBe(true);
  expect(page.notFound()).toBe(false);
  params.next(convertToParamMap({ id: '2' }));
  second.next({ id: 2, title: 'Artykuł' } as SchoolNews);
  expect(page.loadError()).toBe(false);
  expect(page.article()?.id).toBe(2);
});

it('retries a failed article request without navigating away', () => {
  const params = new BehaviorSubject(convertToParamMap({ id: '1' }));
  const request = vi
    .fn()
    .mockReturnValueOnce(throwError(() => ({ status: 500 })))
    .mockReturnValueOnce(new BehaviorSubject({ id: 1, title: 'Artykuł' } as SchoolNews));
  TestBed.configureTestingModule({
    providers: [
      { provide: ActivatedRoute, useValue: { paramMap: params } },
      { provide: AuthService, useValue: {} },
      { provide: FavoritesService, useValue: {} },
      {
        provide: SchoolService,
        useValue: { newsById$: request, searchNews$: () => of({ items: [] }) },
      },
    ],
  });
  const page = TestBed.runInInjectionContext(() => new ArticleDetails());
  page.ngOnInit();
  expect(page.loadError()).toBe(true);
  page.retry();
  expect(page.loadError()).toBe(false);
  expect(page.article()?.id).toBe(1);
});

it('lists recent articles except the one currently being read', () => {
  TestBed.configureTestingModule({
    providers: [
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '1' })) } },
      { provide: AuthService, useValue: {} },
      { provide: FavoritesService, useValue: {} },
      {
        provide: SchoolService,
        useValue: {
          newsById$: () => of({ id: 1 }),
          searchNews$: () => of({ items: [{ id: 1 }, { id: 2 }, { id: 3 }] }),
        },
      },
    ],
  });
  const page = TestBed.runInInjectionContext(() => new ArticleDetails());
  page.ngOnInit();
  expect(page.suggestions().map((article) => article.id)).toEqual([2, 3]);
  expect(page.articleImage('<img src="https://example.com/image.jpg">')).toBeNull();
  expect(page.articleImage('<img src="/api/training-images/photo.jpg">')).toBe(
    '/api/training-images/photo.jpg',
  );
});

it('allows retrying recent articles after an independent request failure', () => {
  const search = vi
    .fn()
    .mockReturnValueOnce(throwError(() => new Error('offline')))
    .mockReturnValueOnce(of({ items: [{ id: 2 }] }));
  TestBed.configureTestingModule({
    providers: [
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '1' })) } },
      { provide: AuthService, useValue: {} },
      { provide: FavoritesService, useValue: {} },
      { provide: SchoolService, useValue: { newsById$: () => of({ id: 1 }), searchNews$: search } },
    ],
  });
  const page = TestBed.runInInjectionContext(() => new ArticleDetails());
  page.ngOnInit();
  expect(page.article()?.id).toBe(1);
  expect(page.suggestionsError()).toBe(true);
  page.loadSuggestions();
  expect(page.suggestionsError()).toBe(false);
  expect(page.suggestions().map((article) => article.id)).toEqual([2]);
});
