import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, of, Subject, startWith, switchMap } from 'rxjs';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { SchoolNews } from '../../features/schools/school.model';
import { SchoolService } from '../../features/schools/school.service';
import { ImageLightbox } from '../../shared/components/image-lightbox/image-lightbox';
import { AuthService } from '../../features/auth/auth.service';
import { FavoritesService } from '../../shared/favorites.service';
import { Icon } from '../../shared/components/icon/icon';
import { articleReadingMinutes } from '../../shared/article-text';
import { RetryNotice } from '../../shared/components/retry-notice/retry-notice';

@Component({
  selector: 'app-article-details',
  imports: [RouterLink, DatePipe, ImageLightbox, Icon, RetryNotice],
  templateUrl: './article-details.html',
  styleUrl: './article-details.css',
})
export class ArticleDetails implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly schools = inject(SchoolService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly auth = inject(AuthService);
  protected readonly favorites = inject(FavoritesService);
  readonly article = signal<SchoolNews | null>(null);
  readonly readingMinutes = computed(() => {
    const article = this.article();
    return article ? articleReadingMinutes(article.content) : null;
  });
  readonly notFound = signal(false);
  readonly loadError = signal(false);
  readonly enlargedImage = signal<string | null>(null);
  readonly latestArticles = signal<SchoolNews[]>([]);
  readonly suggestionsLoading = signal(false);
  readonly suggestionsError = signal(false);
  readonly failedSuggestionImages = signal<Set<number>>(new Set());
  readonly shareMessage = signal('');
  readonly suggestions = computed(() =>
    this.latestArticles()
      .filter((item) => item.id !== this.article()?.id)
      .slice(0, 3),
  );

  articleImage(content: string): string | null {
    return (
      content?.match(
        /<img\b[^>]*?\bsrc\s*=\s*["'](\/api\/training-images\/[a-z0-9_-]+\.(?:jpg|jpeg|png|webp))["']/i,
      )?.[1] ?? null
    );
  }

  suggestionImageFailed(id: number): void {
    this.failedSuggestionImages.update((ids) => new Set([...ids, id]));
  }
  private readonly retryRequests = new Subject<void>();

  retry(): void {
    this.retryRequests.next();
  }

  loadSuggestions(): void {
    if (this.suggestionsLoading()) return;
    this.suggestionsLoading.set(true);
    this.suggestionsError.set(false);
    this.schools
      .searchNews$('', 0, 4)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.latestArticles.set(result.items);
          this.suggestionsLoading.set(false);
        },
        error: () => {
          this.suggestionsError.set(true);
          this.suggestionsLoading.set(false);
        },
      });
  }

  async copyLink(): Promise<void> {
    const article = this.article();
    if (!article) return;
    this.shareMessage.set('');
    try {
      await navigator.clipboard.writeText(
        new URL('/news/' + article.id, window.location.origin).href,
      );
      if (this.article()?.id === article.id)
        this.shareMessage.set('Link do artykułu został skopiowany.');
    } catch {
      if (this.article()?.id === article.id)
        this.shareMessage.set('Nie udało się skopiować linku. Skopiuj adres z paska przeglądarki.');
    }
  }

  async shareArticle(): Promise<void> {
    const article = this.article();
    if (!article) return;
    if (typeof navigator.share !== 'function') {
      await this.copyLink();
      return;
    }

    this.shareMessage.set('');
    try {
      await navigator.share({
        title: article.title,
        text: `Artykuł szkoły ${article.schoolName}`,
        url: new URL('/news/' + article.id, window.location.origin).href,
      });
      if (this.article()?.id === article.id) this.shareMessage.set('Artykuł został udostępniony.');
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      if (this.article()?.id !== article.id) return;
      await this.copyLink();
    }
  }

  openImage(event: MouseEvent): void {
    const target = event.target;
    if (target instanceof HTMLImageElement) this.enlargedImage.set(target.src);
  }

  ngOnInit(): void {
    this.loadSuggestions();
    this.route.paramMap
      .pipe(
        switchMap((params) => {
          this.enlargedImage.set(null);
          this.shareMessage.set('');
          return this.retryRequests.pipe(
            startWith(undefined),
            switchMap(() => {
              this.article.set(null);
              this.notFound.set(false);
              this.loadError.set(false);
              return this.schools.newsById$(Number(params.get('id'))).pipe(
                catchError((error) => {
                  if (error.status === 404) this.notFound.set(true);
                  else this.loadError.set(true);
                  return of(null);
                }),
              );
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((article) => this.article.set(article));
  }
}
