import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AuthService, CurrentUser } from '../../features/auth/auth.service';
import { DogService } from '../../features/dogs/dog.service';
import { DogPost, DogPostFeedPage } from '../../features/dogs/dog.model';
import { TrainingService } from '../../features/trainings/training.service';
import { SchoolService } from '../../features/schools/school.service';
import { SchoolNews } from '../../features/schools/school.model';
import { PageResult } from '../../shared/page-result';
import { Community } from './community';

describe('Community', () => {
  const currentUser = signal<CurrentUser | null>(null);
  const postFeedPage = vi.fn((): import('rxjs').Observable<DogPostFeedPage> =>
    of({ items: [], page: 0, size: 20, hasMore: false }),
  );
  const mine = vi.fn(() => of([]));
  const people = vi.fn(() => of([{ displayName: 'Ola', reactionType: 'PAW' }]));
  const createPost = vi.fn(() => of({} as DogPost));
  const searchTrainings = vi.fn(() =>
    of({ items: [], page: 0, size: 6, totalItems: 0, totalPages: 0 }),
  );
  const communityTrainings = vi.fn(() =>
    of({ items: [], page: 0, size: 6, totalItems: 0, totalPages: 0 }),
  );
  const myBookings = vi.fn(() => of([]));
  const searchSchoolNews = vi.fn((): import('rxjs').Observable<PageResult<SchoolNews>> =>
    of({ items: [], page: 0, size: 6, totalItems: 0, totalPages: 0 }),
  );
  let fixture: ComponentFixture<Community>;

  beforeEach(async () => {
    currentUser.set(null);
    postFeedPage.mockClear();
    mine.mockClear();
    people.mockClear();
    createPost.mockReset();
    searchTrainings.mockClear();
    communityTrainings.mockClear();
    myBookings.mockClear();
    searchSchoolNews.mockReset();
    searchSchoolNews.mockReturnValue(
      of({ items: [], page: 0, size: 6, totalItems: 0, totalPages: 0 }),
    );
    await TestBed.configureTestingModule({
      imports: [Community],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { currentUser } },
        {
          provide: DogService,
          useValue: {
            postFeedPage$: postFeedPage,
            mine$: mine,
            one$: () => of(null),
            reactionPeople$: people,
            createPost$: createPost,
          },
        },
        {
          provide: TrainingService,
          useValue: {
            search$: searchTrainings,
            communityFeed$: communityTrainings,
            getMyBookings$: myBookings,
            getTrainingMessages$: () => of([]),
          },
        },
        {
          provide: SchoolService,
          useValue: {
            all$: () => of([]),
            searchNews$: searchSchoolNews,
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Community);
  });

  it('reveals who reacted only when requested', () => {
    currentUser.set({ id: 1, displayName: 'Ala', email: 'a@example.com', role: 'USER' });
    fixture.detectChanges();
    fixture.componentInstance.posts.set([
      {
        id: 1,
        dogId: 2,
        dogName: 'Azor',
        ownerDisplayName: 'Ala',
        content: 'Spacer',
        hasImage: false,
        publishedAt: '2030-01-01T10:00:00',
        reactions: [{ reactionType: 'PAW', count: 1 }],
        myReaction: null,
        commentCount: 0,
        mine: false,
      },
    ]);
    fixture.detectChanges();
    expect(people).not.toHaveBeenCalled();
    const button = [...fixture.nativeElement.querySelectorAll('button')].find((item: any) =>
      item.textContent.includes('Kto zareagował'),
    ) as HTMLButtonElement;
    button.dispatchEvent(new Event('mouseenter'));
    fixture.detectChanges();
    expect(people).not.toHaveBeenCalled();
    button.click();
    fixture.detectChanges();
    expect(people).toHaveBeenCalledWith(1);
    expect(fixture.nativeElement.textContent).toContain('Ola');
    button.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.reactionPostId()).toBeNull();
  });

  it('ignores an old reaction list after closing and reopening it', () => {
    const first = new Subject<{ displayName: string; reactionType: 'PAW' }[]>();
    const second = new Subject<{ displayName: string; reactionType: 'PAW' }[]>();
    people.mockReturnValueOnce(first).mockReturnValueOnce(second);
    currentUser.set({ id: 1, displayName: 'Ala', email: 'a@example.com', role: 'USER' });
    fixture.detectChanges();
    const post = { id: 1 } as DogPost;
    fixture.componentInstance.showReactionPeople(post);
    fixture.componentInstance.closeReactionPeople();
    fixture.componentInstance.showReactionPeople(post);
    second.next([{ displayName: 'Nowa', reactionType: 'PAW' }]);
    first.next([{ displayName: 'Stara', reactionType: 'PAW' }]);
    expect(fixture.componentInstance.reactionPeople()?.[0].displayName).toBe('Nowa');
  });

  it('only enables sending a comment containing text', () => {
    currentUser.set({ id: 1, displayName: 'Ala', email: 'a@example.com', role: 'USER' });
    fixture.detectChanges();
    fixture.componentInstance.posts.set([
      {
        id: 1,
        dogId: 2,
        dogName: 'Azor',
        ownerDisplayName: 'Ala',
        content: 'Spacer',
        hasImage: false,
        publishedAt: '2030-01-01',
        reactions: [],
        myReaction: null,
        commentCount: 0,
        mine: false,
      },
    ]);
    fixture.componentInstance.expandedComments.set(new Set([1]));
    fixture.detectChanges();
    const send = fixture.nativeElement.querySelector(
      '#comments-1 button[type="submit"]',
    ) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    fixture.componentInstance.setCommentDraft(1, '  Dziękuję  ');
    fixture.detectChanges();
    expect(send.disabled).toBe(false);
  });

  it('invites guests to sign in without loading the feed, then loads it after sign-in', () => {
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Zaloguj się');
    expect(postFeedPage).not.toHaveBeenCalled();
    currentUser.set({ id: 1, displayName: 'Ala', email: 'a@example.com', role: 'USER' });
    fixture.detectChanges();
    expect(postFeedPage).toHaveBeenCalledOnce();
    expect(mine).toHaveBeenCalledOnce();
    expect(fixture.nativeElement.textContent).toContain('Zacznij rozmowę');
  });

  it('does not send a post twice or show its response after switching accounts', () => {
    const pending = new Subject<DogPost>();
    createPost.mockReturnValue(pending.asObservable());
    currentUser.set({ id: 1, displayName: 'Ala', email: 'a@example.com', role: 'USER' });
    fixture.detectChanges();
    fixture.componentInstance.selectedDogId = 2;
    fixture.componentInstance.content = 'Spacer';
    fixture.componentInstance.publish();
    fixture.componentInstance.publish();
    expect(createPost).toHaveBeenCalledTimes(1);
    currentUser.set({ id: 2, displayName: 'Ola', email: 'b@example.com', role: 'USER' });
    fixture.detectChanges();
    pending.next({ id: 1, dogId: 2 } as DogPost);
    expect(fixture.componentInstance.posts()).toEqual([]);
  });

  it('rejects unsupported images before publishing', () => {
    const component = fixture.componentInstance;
    const input = document.createElement('input');
    Object.defineProperty(input, 'files', {
      value: [new File(['x'], 'plik.gif', { type: 'image/gif' })],
    });
    component.selectImage({ target: input } as unknown as Event);
    expect(component.image).toBeNull();
    expect(component.composerError()).toContain('JPG lub PNG');
  });

  it('lets the user retry loading the feed after an error', () => {
    postFeedPage.mockReturnValueOnce(throwError(() => new Error('offline')));
    currentUser.set({ id: 1, displayName: 'Ala', email: 'a@example.com', role: 'USER' });
    fixture.detectChanges();
    expect(fixture.componentInstance.postsError()).toBe(true);
    const retry = [...fixture.nativeElement.querySelectorAll('button')].find((item: any) =>
      item.textContent.includes('Spróbuj ponownie'),
    ) as HTMLButtonElement;
    retry.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.postsError()).toBe(false);
    expect(postFeedPage).toHaveBeenCalledTimes(2);
  });

  it('filters stories by author and search without changing the source feed', () => {
    currentUser.set({ id: 1, displayName: 'Ala', email: 'a@example.com', role: 'USER' });
    fixture.detectChanges();
    const base = {
      hasImage: false,
      publishedAt: '2030-01-01T10:00:00',
      reactions: [],
      myReaction: null,
      commentCount: 0,
    };
    fixture.componentInstance.posts.set([
      {
        ...base,
        id: 1,
        dogId: 1,
        dogName: 'Figa',
        ownerDisplayName: 'Ala',
        content: 'Spacer w lesie',
        mine: true,
      },
      {
        ...base,
        id: 2,
        dogId: 2,
        dogName: 'Azor',
        ownerDisplayName: 'Ola',
        content: 'Trening',
        mine: false,
      },
    ]);
    fixture.componentInstance.feedFilter.set('mine');
    fixture.componentInstance.feedQuery.set('FIGA');
    fixture.detectChanges();
    expect(fixture.componentInstance.visiblePosts().map((post) => post.id)).toEqual([1]);
    expect(fixture.nativeElement.textContent).not.toContain('Trening');
    fixture.componentInstance.feedQuery.set('Ola');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nie znaleźliśmy pasujących historii');
    expect(fixture.componentInstance.posts()).toHaveLength(2);
    (fixture.nativeElement.querySelector('.community-search-clear') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.visiblePosts().map((post) => post.id)).toEqual([1]);
  });

  it('ignores a previous feed response after refreshing', () => {
    const first = new Subject<{ items: DogPost[]; page: number; size: number; hasMore: boolean }>();
    const second = new Subject<{
      items: DogPost[];
      page: number;
      size: number;
      hasMore: boolean;
    }>();
    postFeedPage.mockReturnValueOnce(first).mockReturnValueOnce(second);
    currentUser.set({ id: 1, displayName: 'Ala', email: 'a@example.com', role: 'USER' });
    fixture.detectChanges();
    fixture.componentInstance.loadPosts();
    second.next({ items: [], page: 0, size: 20, hasMore: false });
    first.next({ items: [{ id: 1 } as DogPost], page: 0, size: 20, hasMore: false });
    expect(fixture.componentInstance.posts()).toEqual([]);
    expect(fixture.componentInstance.postsLoading()).toBe(false);
  });

  it('keeps a just-published post when the initial feed returns an older snapshot', () => {
    const initialFeed = new Subject<DogPostFeedPage>();
    postFeedPage.mockReturnValueOnce(initialFeed);
    const post = { id: 1, dogId: 2, content: 'Nowy wpis' } as DogPost;
    createPost.mockReturnValue(of(post));
    currentUser.set({ id: 1, displayName: 'Ala', email: 'a@example.com', role: 'USER' });
    fixture.detectChanges();

    const community = fixture.componentInstance;
    community.selectedDogId = 2;
    community.content = 'Nowy wpis';
    community.publish();
    initialFeed.next({ items: [], page: 0, size: 20, hasMore: false });
    initialFeed.complete();

    expect(community.posts()).toEqual([post]);
  });

  it('observes the end again after loading a page without leaving the viewport', () => {
    const callbacks: IntersectionObserverCallback[] = [];
    const observer = { observe: vi.fn(), disconnect: vi.fn() };
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: IntersectionObserverCallback) {
          callbacks.push(callback);
        }
        observe = observer.observe;
        disconnect = observer.disconnect;
      },
    );
    try {
      const next = new Subject<DogPostFeedPage>();
      postFeedPage
        .mockReturnValueOnce(of({ items: [], page: 0, size: 20, hasMore: true }))
        .mockReturnValueOnce(next);
      currentUser.set({ id: 1, displayName: 'Ala', email: 'a@example.com', role: 'USER' });
      fixture.detectChanges();
      const firstObserver = callbacks.at(-1)!;
      firstObserver(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
      fixture.detectChanges();
      expect(postFeedPage).toHaveBeenLastCalledWith(1);
      expect(observer.disconnect).toHaveBeenCalled();

      next.next({ items: [], page: 1, size: 20, hasMore: true });
      next.complete();
      fixture.detectChanges();
      expect(callbacks.at(-1)).not.toBe(firstObserver);
      callbacks.at(-1)!(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
      expect(postFeedPage).toHaveBeenLastCalledWith(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('deduplicates posts that overlap at a page boundary', () => {
    currentUser.set({ id: 1, displayName: 'Ala', email: 'a@example.com', role: 'USER' });
    fixture.detectChanges();
    const first = { id: 1, content: 'Starsza treść' } as DogPost;
    const refreshed = { id: 1, content: 'Nowsza treść' } as DogPost;
    fixture.componentInstance.posts.set([first]);
    fixture.componentInstance.postsPage.set(0);
    fixture.componentInstance.postsHasMore.set(true);
    postFeedPage.mockReturnValueOnce(of({ items: [refreshed], page: 1, size: 20, hasMore: false }));

    fixture.componentInstance.loadPosts(true);

    expect(fixture.componentInstance.posts()).toEqual([refreshed]);
    expect(fixture.componentInstance.postsPage()).toBe(1);
  });

  it('interleaves posts and school articles by publication time', () => {
    const community = fixture.componentInstance;
    community.posts.set([
      { id: 1, publishedAt: '2026-03-01T10:00:00Z' } as DogPost,
      { id: 2, publishedAt: '2026-03-03T10:00:00Z' } as DogPost,
    ]);
    community.articles.set([{ id: 4, publishedAt: '2026-03-04T10:00:00Z' } as any]);

    expect(community.visibleFeedItems().map((item) => item.key)).toEqual([
      'article-4',
      'post-2',
      'post-1',
    ]);
  });

  it('retries the first articles page after the initial request fails', () => {
    const article: SchoolNews = {
      id: 8,
      schoolId: 7,
      schoolName: 'Psia Przystań',
      authorId: 5,
      authorDisplayName: 'Ola',
      title: 'Pierwszy artykuł',
      content: '<p>Treść artykułu</p>',
      active: true,
      publishedAt: '2026-12-15T10:00:00Z',
    };
    searchSchoolNews
      .mockReturnValueOnce(throwError(() => new Error('offline')))
      .mockReturnValueOnce(
        of({ items: [article], page: 0, size: 6, totalItems: 1, totalPages: 1 }),
      );
    currentUser.set({ id: 1, displayName: 'Ala', email: 'a@example.com', role: 'USER' });
    fixture.detectChanges();
    const community = fixture.componentInstance;

    expect(community.articleFeedError()).toBe(true);
    community.retryArticles();

    expect(searchSchoolNews).toHaveBeenNthCalledWith(2, '', 0, 6);
    expect(community.articleFeedError()).toBe(false);
    expect(community.articles()).toEqual([article]);
  });

  it('keeps articles visible while course updates are pending without fetching training announcements', () => {
    const pendingBookings = new Subject<never[]>();
    myBookings.mockReturnValueOnce(pendingBookings);
    const article: SchoolNews = {
      id: 8,
      schoolId: 7,
      schoolName: 'Psia Przystań',
      authorId: 5,
      authorDisplayName: 'Ola',
      title: 'Artykuł ze szkoły',
      content: 'Treść artykułu',
      active: true,
      publishedAt: '2026-12-15T10:00:00Z',
    };
    searchSchoolNews.mockReturnValueOnce(
      of({ items: [article], page: 0, size: 6, totalItems: 1, totalPages: 1 }),
    );
    currentUser.set({ id: 1, displayName: 'Ala', email: 'a@example.com', role: 'USER' });
    fixture.detectChanges();
    const community = fixture.componentInstance;

    expect(community.courseUpdatesLoading()).toBe(true);
    expect(community.articles()).toEqual([article]);
    fixture.detectChanges();

    expect(communityTrainings).not.toHaveBeenCalled();
    expect(searchSchoolNews).toHaveBeenCalledOnce();
    expect(myBookings).toHaveBeenCalledOnce();
    expect(community.articles()).toEqual([article]);
    pendingBookings.complete();
  });
});

it('scrolls to a linked story after the feed has loaded', () => {
  const pending = new Subject<{ items: DogPost[]; page: number; size: number; hasMore: boolean }>();
  const scroll = vi.fn();
  vi.useFakeTimers();
  try {
    TestBed.configureTestingModule({
      imports: [Community],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { fragment: of('post-7'), queryParamMap: of(convertToParamMap({})) },
        },
        { provide: AuthService, useValue: { currentUser: signal({ id: 1, displayName: 'Ala' }) } },
        {
          provide: DogService,
          useValue: {
            postFeedPage$: () => pending,
            mine$: () => of([]),
            one$: () => of(null),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(Community);
    fixture.detectChanges();
    pending.next({
      items: [
        {
          id: 7,
          dogId: 1,
          dogName: 'Figa',
          ownerDisplayName: 'Ala',
          content: 'Spacer',
          hasImage: false,
          publishedAt: '2030-01-01',
          reactions: [],
          myReaction: null,
          commentCount: 0,
          mine: true,
        },
      ],
      page: 0,
      size: 20,
      hasMore: false,
    });
    fixture.detectChanges();
    const item = fixture.nativeElement.querySelector('#post-7') as HTMLElement;
    item.scrollIntoView = scroll;
    vi.spyOn(document, 'getElementById').mockReturnValue(item);
    vi.advanceTimersByTime(1);
    expect(scroll).toHaveBeenCalledOnce();
  } finally {
    vi.restoreAllMocks();
    vi.useRealTimers();
  }
});

it('opens the composer after a linked dog list finishes loading', () => {
  const dogs = new Subject<any[]>();
  TestBed.configureTestingModule({
    imports: [Community],
    providers: [
      provideRouter([]),
      {
        provide: ActivatedRoute,
        useValue: {
          fragment: of('nowa-historia'),
          queryParamMap: of(convertToParamMap({ dog: '1' })),
        },
      },
      { provide: AuthService, useValue: { currentUser: signal({ id: 1, displayName: 'Ala' }) } },
      {
        provide: DogService,
        useValue: {
          postFeedPage$: () => of({ items: [], page: 0, size: 20, hasMore: false }),
          mine$: () => dogs,
          one$: () => of(null),
        },
      },
      {
        provide: TrainingService,
        useValue: {
          communityFeed$: () => of({ items: [], page: 0, size: 6, totalItems: 0, totalPages: 0 }),
          getMyBookings$: () => of([]),
          getTrainingMessages$: () => of([]),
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
  const fixture = TestBed.createComponent(Community);
  fixture.detectChanges();
  dogs.next([{ id: 1, name: 'Figa', images: [] }]);
  fixture.detectChanges();
  expect(fixture.nativeElement.querySelector('details#nowa-historia')?.open).toBe(true);
  expect(fixture.componentInstance.selectedDogId).toBe(1);
  fixture.destroy();
});

it('does not preselect a dog outside the user’s accessible profiles', () => {
  TestBed.configureTestingModule({
    imports: [Community],
    providers: [
      provideRouter([]),
      {
        provide: ActivatedRoute,
        useValue: {
          fragment: of('nowa-historia'),
          queryParamMap: of(convertToParamMap({ dog: '9' })),
        },
      },
      { provide: AuthService, useValue: { currentUser: signal({ id: 1, displayName: 'Ala' }) } },
      {
        provide: DogService,
        useValue: {
          postFeedPage$: () => of({ items: [], page: 0, size: 20, hasMore: false }),
          mine$: () => of([{ id: 1, name: 'Figa', images: [] }]),
          one$: () => of(null),
        },
      },
      {
        provide: TrainingService,
        useValue: {
          communityFeed$: () => of({ items: [], page: 0, size: 6, totalItems: 0, totalPages: 0 }),
          getMyBookings$: () => of([]),
          getTrainingMessages$: () => of([]),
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
  const fixture = TestBed.createComponent(Community);
  fixture.detectChanges();
  expect(fixture.componentInstance.composerOpen()).toBe(true);
  expect(fixture.componentInstance.selectedDogId).toBeNull();
  fixture.destroy();
});
