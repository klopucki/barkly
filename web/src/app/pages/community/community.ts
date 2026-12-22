import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { AuthService, profileImageUrl } from '../../features/auth/auth.service';
import {
  Dog,
  DogPost,
  DogPostComment,
  PostReactionType,
  dogPostImageUrl,
} from '../../features/dogs/dog.model';
import { DogService } from '../../features/dogs/dog.service';
import { GalleryImage, ImageGallery } from '../../shared/components/image-gallery/image-gallery';
import { Icon } from '../../shared/components/icon/icon';
import { catchError, from, map, mergeMap, of, Subscription, switchMap, toArray } from 'rxjs';
import { dogImageUrl } from '../../features/dogs/dog.model';
import { commentCountLabel } from '../../shared/comment-count';
import { imageValidationError } from '../../shared/image-validation';
import { TrainingService } from '../../features/trainings/training.service';
import { SchoolService } from '../../features/schools/school.service';
import { SchoolNews } from '../../features/schools/school.model';
import { articlePlainText } from '../../shared/article-text';
import { ConfirmDialog } from '../../shared/components/confirm-dialog/confirm-dialog';
import { RetryNotice } from '../../shared/components/retry-notice/retry-notice';

interface CourseUpdate {
  id: number;
  trainingId: number;
  trainingTitle: string;
  trainerName: string;
  startAt: string;
  message: string;
  createdAt: string;
}

function appendUniqueById<T extends { id: number }>(current: T[], next: T[]): T[] {
  const items = new Map(current.map((item) => [item.id, item]));
  for (const item of next) items.set(item.id, item);
  return [...items.values()];
}

type CommunityFeedItem =
  | { kind: 'post'; key: string; timestamp: number; post: DogPost }
  | { kind: 'update'; key: string; timestamp: number; update: CourseUpdate }
  | { kind: 'article'; key: string; timestamp: number; article: SchoolNews };

@Component({
  selector: 'app-community',
  imports: [DatePipe, FormsModule, RouterLink, ImageGallery, Icon, ConfirmDialog, RetryNotice],
  templateUrl: './community.html',
})
export class Community {
  private readonly dogsApi = inject(DogService);
  private readonly trainingsApi = inject(TrainingService);
  private readonly schoolsApi = inject(SchoolService);
  private readonly fragment = toSignal(inject(ActivatedRoute).fragment, { initialValue: null });
  private readonly queryParams = toSignal(inject(ActivatedRoute).queryParamMap);
  private avatarRequests = new Subscription();
  private postsRequest?: Subscription;
  private dogsRequest?: Subscription;
  private schoolFeedRequests = new Subscription();
  private lastScrolledFragment: string | null = null;
  protected readonly auth = inject(AuthService);
  readonly profileImageUrl = profileImageUrl;
  readonly posts = signal<DogPost[]>([]);
  readonly articles = signal<SchoolNews[]>([]);
  readonly courseUpdates = signal<CourseUpdate[]>([]);
  readonly courseUpdatesLoading = signal(false);
  readonly courseUpdatesError = signal(false);
  readonly commentCountLabel = commentCountLabel;
  readonly composerOpen = signal(false);
  readonly feedFilter = signal<'all' | 'mine'>('all');
  readonly feedQuery = signal('');
  readonly visiblePosts = computed(() => {
    const query = this.feedQuery().trim().toLocaleLowerCase('pl');
    return this.posts().filter(
      (post) =>
        (this.feedFilter() === 'all' || post.mine) &&
        (!query ||
          [post.content, post.dogName, post.ownerDisplayName].some((value) =>
            value.toLocaleLowerCase('pl').includes(query),
          )),
    );
  });
  readonly visibleCourseUpdates = computed(() => {
    const query = this.feedQuery().trim().toLocaleLowerCase('pl');
    return this.courseUpdates().filter(
      (update) =>
        !query ||
        [update.message, update.trainingTitle, update.trainerName].some((value) =>
          value.toLocaleLowerCase('pl').includes(query),
        ),
    );
  });
  readonly visibleArticles = computed(() => {
    const query = this.feedQuery().trim().toLocaleLowerCase('pl');
    if (this.feedFilter() !== 'all') return [];
    return this.articles().filter(
      (article) =>
        !query ||
        [article.title, article.schoolName, articlePlainText(article.content)].some((value) =>
          value.toLocaleLowerCase('pl').includes(query),
        ),
    );
  });
  readonly visibleFeedItems = computed<CommunityFeedItem[]>(() => {
    const posts = this.visiblePosts().map((post) => ({
      kind: 'post' as const,
      key: `post-${post.id}`,
      timestamp: new Date(post.publishedAt).getTime(),
      post,
    }));
    const updates =
      this.feedFilter() === 'all'
        ? this.visibleCourseUpdates().map((update) => ({
            kind: 'update' as const,
            key: `update-${update.id}`,
            timestamp: new Date(update.createdAt).getTime(),
            update,
          }))
        : [];
    const articles = this.visibleArticles().map((article) => ({
      kind: 'article' as const,
      key: `article-${article.id}`,
      timestamp: new Date(article.publishedAt).getTime(),
      article,
    }));
    return [...posts, ...updates, ...articles].sort(
      (left, right) => right.timestamp - left.timestamp,
    );
  });
  articleImage(article: SchoolNews): string | null {
    return (
      article.content.match(
        /<img\b[^>]*?\bsrc\s*=\s*["'](\/api\/training-images\/[a-z0-9_-]+\.(?:jpg|jpeg|png|webp))["']/i,
      )?.[1] ?? null
    );
  }

  articleExcerpt(article: SchoolNews): string {
    const text = articlePlainText(article.content);
    return text.length > 200 ? `${text.slice(0, 197).trimEnd()}…` : text;
  }

  articleImageFailed(id: number): void {
    this.failedArticleImages.update((ids) => new Set([...ids, id]));
  }

  readonly dogs = signal<Dog[]>([]);
  readonly dogsLoading = signal(false);
  readonly dogsError = signal(false);
  readonly postsLoading = signal(false);
  readonly postsLoadingMore = signal(false);
  readonly postsHasMore = signal(false);
  readonly postsPage = signal(-1);
  readonly articleFeedPage = signal(-1);
  readonly articleFeedTotalPages = signal(0);
  readonly articleFeedLoading = signal(false);
  readonly articleFeedLoadingMore = signal(false);
  readonly feedLoadingMore = computed(
    () => this.postsLoadingMore() || this.articleFeedLoadingMore(),
  );
  readonly articleFeedError = signal(false);
  readonly failedArticleImages = signal<Set<number>>(new Set());
  readonly feedHasMore = computed(
    () =>
      (this.postsHasMore() && !this.postsError()) ||
      (this.feedFilter() === 'all' &&
        !this.articleFeedError() &&
        this.articleFeedPage() + 1 < this.articleFeedTotalPages()),
  );
  private readonly feedSentinel = viewChild<ElementRef<HTMLDivElement>>('feedSentinel');
  private readonly infiniteFeedObserver = effect((onCleanup) => {
    const sentinel = this.feedSentinel()?.nativeElement;
    if (
      !sentinel ||
      !this.feedHasMore() ||
      this.feedLoadingMore() ||
      typeof IntersectionObserver === 'undefined'
    )
      return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) this.loadMoreFeed();
      },
      { rootMargin: '480px 0px' },
    );
    observer.observe(sentinel);
    onCleanup(() => observer.disconnect());
  });
  readonly postsError = signal(false);
  readonly publishMessage = signal('');
  readonly composerError = signal('');
  readonly deletingPosts = signal<Set<number>>(new Set());
  readonly pendingDeletePost = signal<DogPost | null>(null);
  readonly deletePostError = signal('');
  readonly dogAvatars = signal<Record<number, string>>({});
  selectedDogId: number | null = null;
  content = '';
  image: File | null = null;
  error = '';
  saving = false;
  readonly commentsByPost = signal<Record<number, DogPostComment[]>>({});
  readonly expandedComments = signal<Set<number>>(new Set());
  readonly commentDrafts = signal<Record<number, string>>({});
  readonly commentErrors = signal<Partial<Record<number, string>>>({});
  readonly sendingCommentFor = signal<number | null>(null);
  readonly reactingTo = signal<Set<number>>(new Set());
  readonly loadingCommentsFor = signal<Set<number>>(new Set());
  readonly deletingComments = signal<Set<number>>(new Set());
  readonly pendingDeleteComment = signal<{ post: DogPost; comment: DogPostComment } | null>(null);
  readonly deleteCommentError = signal('');
  readonly reactionPeople = signal<
    { displayName: string; reactionType: PostReactionType }[] | null
  >(null);
  readonly reactionPostId = signal<number | null>(null);
  readonly reactionPeopleLoading = signal(false);
  private reactionPeopleVersion = 0;

  closeReactionPeople(): void {
    this.reactionPeopleVersion++;
    this.reactionPostId.set(null);
    this.reactionPeople.set(null);
    this.reactionPeopleLoading.set(false);
  }

  showReactionPeople(post: DogPost): void {
    const userId = this.auth.currentUser()?.id;
    if (!userId) return;
    if (this.reactionPostId() === post.id) {
      this.closeReactionPeople();
      return;
    }
    const version = ++this.reactionPeopleVersion;
    this.reactionPostId.set(post.id);
    this.reactionPeople.set(null);
    this.reactionPeopleLoading.set(true);
    this.dogsApi.reactionPeople$(post.id).subscribe({
      next: (people) => {
        if (
          this.auth.currentUser()?.id !== userId ||
          this.reactionPostId() !== post.id ||
          version !== this.reactionPeopleVersion
        )
          return;
        this.reactionPeople.set(people);
        this.reactionPeopleLoading.set(false);
      },
      error: () => {
        if (
          this.auth.currentUser()?.id !== userId ||
          this.reactionPostId() !== post.id ||
          version !== this.reactionPeopleVersion
        )
          return;
        this.reactionPeopleLoading.set(false);
        this.reactionPostId.set(null);
        this.error = 'Nie udało się pobrać reakcji.';
      },
    });
  }

  constructor() {
    effect((onCleanup) => {
      if (!this.auth.currentUser()) {
        this.composerOpen.set(false);
        return;
      }
      if (this.fragment() !== 'nowa-historia') return;
      if (this.dogsLoading() || !this.dogs().length) return;
      const requestedDog = this.queryParams()?.get('dog');
      if (requestedDog && /^\d+$/.test(requestedDog)) {
        const dog = this.dogs().find((item) => item.id === Number(requestedDog));
        if (dog) this.selectedDogId = dog.id;
      }
      this.composerOpen.set(true);
      const timer = setTimeout(
        () => document.getElementById('nowa-historia')?.scrollIntoView?.(),
        0,
      );
      onCleanup(() => clearTimeout(timer));
    });
    effect((onCleanup) => {
      const fragment = this.fragment();
      if (!fragment) {
        this.lastScrolledFragment = null;
        return;
      }
      if (fragment === this.lastScrolledFragment) return;
      if (!this.posts().some((post) => 'post-' + post.id === fragment)) return;
      const timer = setTimeout(() => {
        const element = document.getElementById(fragment);
        if (!element) return;
        element.scrollIntoView();
        this.lastScrolledFragment = fragment;
      }, 0);
      onCleanup(() => clearTimeout(timer));
    });
    effect((onCleanup) => {
      this.avatarRequests.unsubscribe();
      this.avatarRequests = new Subscription();
      this.reactionPeopleVersion++;
      this.reactionPostId.set(null);
      this.posts.set([]);
      this.articles.set([]);
      this.articleFeedLoading.set(false);
      this.articleFeedLoadingMore.set(false);
      this.articleFeedError.set(false);
      this.articleFeedPage.set(-1);
      this.articleFeedTotalPages.set(0);
      this.failedArticleImages.set(new Set());
      this.courseUpdates.set([]);
      this.courseUpdatesLoading.set(false);
      this.courseUpdatesError.set(false);
      this.feedFilter.set('all');
      this.feedQuery.set('');
      this.dogs.set([]);
      this.reactingTo.set(new Set());
      this.deletingPosts.set(new Set());
      this.pendingDeletePost.set(null);
      this.deletePostError.set('');
      this.postsError.set(false);
      this.postsLoading.set(false);
      this.postsHasMore.set(false);
      this.postsPage.set(-1);
      this.postsLoadingMore.set(false);
      this.loadingCommentsFor.set(new Set());
      this.deletingComments.set(new Set());
      this.pendingDeleteComment.set(null);
      this.deleteCommentError.set('');
      this.sendingCommentFor.set(null);
      this.dogAvatars.set({});
      this.reactionPeople.set(null);
      this.expandedComments.set(new Set());
      this.commentsByPost.set({});
      this.commentDrafts.set({});
      this.commentErrors.set({});
      this.selectedDogId = null;
      this.content = '';
      this.image = null;
      this.error = '';
      this.publishMessage.set('');
      this.composerError.set('');
      this.saving = false;
      if (this.auth.currentUser()) {
        this.loadPosts();
        this.loadDogs();
        this.schoolFeedRequests = new Subscription();
        untracked(() => {
          this.loadArticlePage(0);
          this.loadCourseUpdates();
        });
        onCleanup(() => {
          this.postsRequest?.unsubscribe();
          this.dogsRequest?.unsubscribe();
          this.schoolFeedRequests.unsubscribe();
          this.avatarRequests.unsubscribe();
        });
      } else {
        this.posts.set([]);
        this.dogs.set([]);
        this.dogsLoading.set(false);
        this.postsLoading.set(false);
      }
    });
  }

  loadCourseUpdates(): void {
    if (this.courseUpdatesLoading()) return;
    this.courseUpdatesLoading.set(true);
    this.courseUpdatesError.set(false);
    this.schoolFeedRequests.add(
      this.trainingsApi
        .getMyBookings$()
        .pipe(
          switchMap((bookings) => {
            const now = Date.now();
            const completed = [
              ...new Map(
                bookings
                  .filter((booking) => new Date(booking.startAt).getTime() < now)
                  .sort((left, right) => right.startAt.localeCompare(left.startAt))
                  .map((booking) => [booking.trainingId, booking]),
              ).values(),
            ].slice(0, 5);
            return from(completed).pipe(
              mergeMap(
                (booking) =>
                  this.trainingsApi.getTrainingMessages$(booking.trainingId).pipe(
                    map((messages) =>
                      messages.map((message) => ({
                        ...message,
                        trainingId: booking.trainingId,
                        trainingTitle: booking.trainingTitle,
                        trainerName: booking.trainerName,
                        startAt: booking.startAt,
                      })),
                    ),
                    catchError(() => {
                      this.courseUpdatesError.set(true);
                      return of([] as CourseUpdate[]);
                    }),
                  ),
                3,
              ),
              toArray(),
              map((groups) =>
                groups
                  .flat()
                  .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
                  .slice(0, 12),
              ),
            );
          }),
        )
        .subscribe({
          next: (updates) => {
            this.courseUpdates.set(updates);
            this.courseUpdatesLoading.set(false);
          },
          error: () => {
            this.courseUpdatesLoading.set(false);
            this.courseUpdatesError.set(true);
          },
        }),
    );
  }

  loadMoreFeed(): void {
    if (this.feedLoadingMore()) return;
    if (this.postsHasMore() && !this.postsError()) this.loadPosts(true);
    if (this.feedFilter() !== 'all') return;

    const articlePage = this.articleFeedPage() + 1;
    if (!this.articleFeedError() && articlePage < this.articleFeedTotalPages()) {
      this.loadArticlePage(articlePage);
    }
  }

  retryPosts(): void {
    this.loadPosts(this.postsPage() >= 0 && this.postsHasMore());
  }

  retryArticles(): void {
    this.loadArticlePage(this.articleFeedPage() + 1);
  }

  private loadArticlePage(page: number): void {
    const loading = page === 0 ? this.articleFeedLoading : this.articleFeedLoadingMore;
    if (loading()) return;
    loading.set(true);
    this.articleFeedError.set(false);
    this.schoolFeedRequests.add(
      this.schoolsApi.searchNews$('', page, 6).subscribe({
        next: (result) => {
          this.articles.update((items) => appendUniqueById(items, result.items));
          this.articleFeedPage.set(result.page);
          this.articleFeedTotalPages.set(result.totalPages);
          loading.set(false);
        },
        error: () => {
          loading.set(false);
          this.articleFeedError.set(true);
        },
      }),
    );
  }

  loadPosts(loadMore = false) {
    const userId = this.auth.currentUser()?.id;
    if (
      !userId ||
      (loadMore && (this.postsLoading() || this.postsLoadingMore() || !this.postsHasMore()))
    )
      return;
    const page = loadMore ? this.postsPage() + 1 : 0;
    const previousPostIds = loadMore ? null : new Set(untracked(this.posts).map((post) => post.id));
    if (!loadMore) this.postsRequest?.unsubscribe();
    if (!loadMore) {
      this.avatarRequests.unsubscribe();
      this.avatarRequests = new Subscription();
    }
    if (loadMore) this.postsLoadingMore.set(true);
    else this.postsLoading.set(true);
    this.postsError.set(false);
    this.error = '';
    this.postsRequest = this.dogsApi.postFeedPage$(page).subscribe({
      next: (result) => {
        if (this.auth.currentUser()?.id !== userId) return;
        const posts = result.items;
        this.posts.update((current) => {
          const retained = previousPostIds
            ? current.filter((post) => !previousPostIds.has(post.id))
            : current;
          return appendUniqueById(retained, posts);
        });
        this.postsPage.set(result.page);
        this.postsHasMore.set(result.hasMore);
        this.postsLoading.set(false);
        this.postsLoadingMore.set(false);
        this.loadDogAvatars(posts);
      },
      error: () => {
        if (this.auth.currentUser()?.id !== userId) return;
        this.error = 'Nie udało się pobrać aktualności.';
        this.postsError.set(true);
        this.postsLoading.set(false);
        this.postsLoadingMore.set(false);
      },
    });
  }

  private loadDogAvatars(posts: DogPost[]): void {
    const userId = this.auth.currentUser()?.id;
    if (!userId) return;
    this.avatarRequests.add(
      from([...new Set(posts.map((post) => post.dogId))])
        .pipe(mergeMap((id) => this.dogsApi.one$(id).pipe(catchError(() => of(null))), 6))
        .subscribe((dog) => {
          if (this.auth.currentUser()?.id !== userId || !dog?.images?.length) return;
          this.dogAvatars.update((avatars) => ({
            ...avatars,
            [dog.id]: dogImageUrl(dog.images[0].id),
          }));
        }),
    );
  }

  removeDogAvatar(id: number): void {
    this.dogAvatars.update((avatars) => {
      const next = { ...avatars };
      delete next[id];
      return next;
    });
  }

  loadDogs() {
    const userId = this.auth.currentUser()?.id;
    this.dogsRequest?.unsubscribe();
    this.dogsLoading.set(true);
    this.dogsError.set(false);
    this.dogsRequest = this.dogsApi.mine$().subscribe({
      next: (dogs) => {
        if (this.auth.currentUser()?.id !== userId) return;
        this.dogs.set(dogs);
        this.dogsLoading.set(false);
      },
      error: () => {
        if (this.auth.currentUser()?.id !== userId) return;
        this.dogsError.set(true);
        this.dogsLoading.set(false);
      },
    });
  }

  selectImage(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const validationError = imageValidationError(file);
    if (validationError) {
      this.composerError.set(validationError);
      return;
    }
    this.composerError.set('');
    this.image = file;
  }

  galleryImages(post: DogPost): GalleryImage[] {
    return post.hasImage
      ? [{ src: dogPostImageUrl(post.id), alt: `Zdjęcie psa ${post.dogName}` }]
      : [];
  }

  publish(): void {
    const userId = this.auth.currentUser()?.id;
    if (!userId || this.saving) return;
    if (!this.selectedDogId || !this.content.trim()) {
      this.composerError.set('Wybierz psa i napisz krótką aktualność.');
      return;
    }
    this.saving = true;
    this.composerError.set('');
    this.publishMessage.set('');
    this.dogsApi.createPost$(this.selectedDogId, this.content.trim(), this.image).subscribe({
      next: (post) => {
        if (this.auth.currentUser()?.id !== userId) return;
        this.posts.update((posts) => appendUniqueById(posts, [post]));
        this.loadDogAvatars([post]);
        this.content = '';
        this.image = null;
        this.saving = false;
        this.publishMessage.set('Twoja publikacja pojawiła się w społeczności.');
      },
      error: (e) => {
        if (this.auth.currentUser()?.id !== userId) return;
        this.composerError.set(e.error?.message ?? 'Nie udało się opublikować aktualności.');
        this.saving = false;
      },
    });
  }

  deletePost(post: DogPost): void {
    const userId = this.auth.currentUser()?.id;
    if (!userId || this.deletingPosts().has(post.id)) return;
    this.deletePostError.set('');
    this.pendingDeletePost.set(post);
  }

  cancelDeletePost(): void {
    const pending = this.pendingDeletePost();
    if (pending && this.deletingPosts().has(pending.id)) return;
    this.pendingDeletePost.set(null);
    this.deletePostError.set('');
  }

  confirmDeletePost(): void {
    const post = this.pendingDeletePost();
    const userId = this.auth.currentUser()?.id;
    if (!post || !userId || this.deletingPosts().has(post.id)) return;
    this.deletingPosts.update((ids) => new Set([...ids, post.id]));
    this.dogsApi.deletePost$(post.id).subscribe({
      next: () => {
        if (this.auth.currentUser()?.id !== userId) return;
        this.finishDeletingPost(post.id);
        this.pendingDeletePost.set(null);
        this.posts.update((posts) => posts.filter((item) => item.id !== post.id));
      },
      error: () => {
        if (this.auth.currentUser()?.id !== userId) return;
        this.finishDeletingPost(post.id);
        this.deletePostError.set('Nie udało się usunąć aktualności. Spróbuj ponownie.');
      },
    });
  }

  private finishDeletingPost(id: number): void {
    this.deletingPosts.update((ids) => {
      const next = new Set(ids);
      next.delete(id);
      return next;
    });
  }

  reactionCount(post: DogPost, type: PostReactionType): number {
    return post.reactions.find((reaction) => reaction.reactionType === type)?.count ?? 0;
  }

  react(post: DogPost, reactionType: PostReactionType): void {
    const userId = this.auth.currentUser()?.id;
    if (!userId || this.reactingTo().has(post.id)) return;
    this.reactingTo.update((ids) => new Set([...ids, post.id]));
    this.dogsApi.reactToPost$(post.id, reactionType).subscribe({
      next: (updated) => {
        if (this.auth.currentUser()?.id !== userId) return;
        this.finishReaction(post.id);
        this.posts.update((posts) =>
          posts.map((item) => (item.id === updated.id ? updated : item)),
        );
        if (this.reactionPostId() === post.id) this.closeReactionPeople();
      },
      error: () => {
        if (this.auth.currentUser()?.id !== userId) return;
        this.finishReaction(post.id);
        this.error = 'Nie udało się zapisać reakcji.';
      },
    });
  }

  private finishReaction(postId: number): void {
    this.reactingTo.update((ids) => {
      const next = new Set(ids);
      next.delete(postId);
      return next;
    });
  }

  toggleComments(post: DogPost): void {
    const userId = this.auth.currentUser()?.id;
    if (!userId || this.loadingCommentsFor().has(post.id)) return;
    if (this.expandedComments().has(post.id)) {
      this.expandedComments.update((ids) => {
        const next = new Set(ids);
        next.delete(post.id);
        return next;
      });
      return;
    }
    this.loadingCommentsFor.update((ids) => new Set([...ids, post.id]));
    this.setCommentError(post.id);
    this.dogsApi.comments$(post.id).subscribe({
      next: (comments) => {
        if (this.auth.currentUser()?.id !== userId) return;
        this.loadingCommentsFor.update((ids) => {
          const next = new Set(ids);
          next.delete(post.id);
          return next;
        });
        this.commentsByPost.update((all) => ({ ...all, [post.id]: comments }));
        this.expandedComments.update((ids) => new Set([...ids, post.id]));
      },
      error: () => {
        if (this.auth.currentUser()?.id !== userId) return;
        this.loadingCommentsFor.update((ids) => {
          const next = new Set(ids);
          next.delete(post.id);
          return next;
        });
        this.setCommentError(post.id, 'Nie udało się pobrać komentarzy. Spróbuj ponownie.');
      },
    });
  }

  setCommentDraft(postId: number, content: string): void {
    this.commentDrafts.update((drafts) => ({ ...drafts, [postId]: content }));
  }

  private setCommentError(postId: number, message?: string): void {
    this.commentErrors.update((errors) => ({ ...errors, [postId]: message }));
  }

  addComment(post: DogPost): void {
    const content = this.commentDrafts()[post.id]?.trim();
    const userId = this.auth.currentUser()?.id;
    if (!content || !userId || this.sendingCommentFor() !== null) return;
    this.sendingCommentFor.set(post.id);
    this.setCommentError(post.id);
    this.dogsApi.addComment$(post.id, content).subscribe({
      next: (comment) => {
        if (this.auth.currentUser()?.id !== userId) return;
        this.commentsByPost.update((all) => ({
          ...all,
          [post.id]: [...(all[post.id] ?? []), comment],
        }));
        this.commentDrafts.update((drafts) => ({ ...drafts, [post.id]: '' }));
        this.posts.update((posts) =>
          posts.map((item) =>
            item.id === post.id ? { ...item, commentCount: item.commentCount + 1 } : item,
          ),
        );
        this.sendingCommentFor.set(null);
      },
      error: () => {
        if (this.auth.currentUser()?.id !== userId) return;
        this.setCommentError(post.id, 'Nie udało się dodać komentarza. Spróbuj ponownie.');
        this.sendingCommentFor.set(null);
      },
    });
  }

  deleteComment(post: DogPost, comment: DogPostComment): void {
    if (this.deletingComments().has(comment.id)) return;
    this.deleteCommentError.set('');
    this.pendingDeleteComment.set({ post, comment });
  }

  cancelDeleteComment(): void {
    const pending = this.pendingDeleteComment();
    if (pending && this.deletingComments().has(pending.comment.id)) return;
    this.pendingDeleteComment.set(null);
    this.deleteCommentError.set('');
  }

  confirmDeleteComment(): void {
    const pending = this.pendingDeleteComment();
    if (!pending) return;
    const { post, comment } = pending;
    const userId = this.auth.currentUser()?.id;
    if (!userId || this.deletingComments().has(comment.id)) return;
    this.deletingComments.update((ids) => new Set([...ids, comment.id]));
    this.dogsApi.deleteComment$(comment.id).subscribe({
      next: () => {
        if (this.auth.currentUser()?.id !== userId) return;
        this.finishDeletingComment(comment.id);
        this.pendingDeleteComment.set(null);
        this.deleteCommentError.set('');
        this.commentsByPost.update((all) => ({
          ...all,
          [post.id]: (all[post.id] ?? []).filter((item) => item.id !== comment.id),
        }));
        this.posts.update((posts) =>
          posts.map((item) =>
            item.id === post.id
              ? { ...item, commentCount: Math.max(0, item.commentCount - 1) }
              : item,
          ),
        );
      },
      error: () => {
        if (this.auth.currentUser()?.id !== userId) return;
        this.finishDeletingComment(comment.id);
        this.deleteCommentError.set('Nie udało się usunąć komentarza. Spróbuj ponownie.');
      },
    });
  }

  private finishDeletingComment(commentId: number): void {
    this.deletingComments.update((ids) => {
      const next = new Set(ids);
      next.delete(commentId);
      return next;
    });
  }
}
