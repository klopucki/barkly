import { Component, computed, DestroyRef, effect, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, of, startWith, Subject, switchMap } from 'rxjs';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Dog, DogPost, dogImageUrl, dogPostImageUrl } from '../../features/dogs/dog.model';
import { DogService } from '../../features/dogs/dog.service';
import { AuthService } from '../../features/auth/auth.service';
import { GalleryImage, ImageGallery } from '../../shared/components/image-gallery/image-gallery';
import { DatePipe } from '@angular/common';
import { Icon } from '../../shared/components/icon/icon';
import { commentCountLabel } from '../../shared/comment-count';
import { RetryNotice } from '../../shared/components/retry-notice/retry-notice';

@Component({
  selector: 'app-dog-details',
  imports: [RouterLink, ImageGallery, DatePipe, Icon, RetryNotice],
  templateUrl: './dog-details.html',
  styleUrl: './dog-details.css',
})
export class DogDetails implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(DogService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly auth = inject(AuthService);

  readonly dog = signal<Dog | null>(null);
  readonly shareMessage = signal('');
  readonly imageUrl = dogImageUrl;
  readonly error = signal('');
  readonly canRetry = signal(false);
  readonly heroFailed = signal(false);
  readonly posts = signal<DogPost[]>([]);
  readonly postsLoading = signal(false);
  readonly postsError = signal(false);
  readonly managedDogIds = signal<Set<number>>(new Set());
  private readonly postsRetry = signal(0);
  readonly postImageUrl = dogPostImageUrl;
  readonly commentCountLabel = commentCountLabel;
  private readonly retryRequests = new Subject<void>();

  constructor() {
    effect((onCleanup) => {
      const user = this.auth.currentUser();
      this.managedDogIds.set(new Set());
      if (!user) return;
      const request = this.api.mine$().subscribe({
        next: (dogs) => this.managedDogIds.set(new Set(dogs.map((dog) => dog.id))),
        error: () => this.managedDogIds.set(new Set()),
      });
      onCleanup(() => request.unsubscribe());
    });
    effect((onCleanup) => {
      const dog = this.dog();
      const user = this.auth.currentUser();
      this.postsRetry();
      this.posts.set([]);
      this.postsError.set(false);
      if (!dog || !user) {
        this.postsLoading.set(false);
        return;
      }
      this.postsLoading.set(true);
      const request = this.api.posts$(dog.id).subscribe({
        next: (posts) => {
          this.posts.set(posts);
          this.postsLoading.set(false);
        },
        error: () => {
          this.postsError.set(true);
          this.postsLoading.set(false);
        },
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  retryPosts(): void {
    this.postsRetry.update((value) => value + 1);
  }

  canManageDog(dog: Dog): boolean {
    return dog.owner || this.managedDogIds().has(dog.id);
  }

  retry(): void {
    this.retryRequests.next();
  }

  async shareDog(dog: Dog): Promise<void> {
    if (dog.visibility !== 'PUBLIC') return;
    const url = new URL('/dogs/' + dog.id, window.location.origin).href;
    this.shareMessage.set('');
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Profil psa ${dog.name}`,
          text: `Poznaj psa ${dog.name} w Barkly`,
          url,
        });
        if (this.dog()?.id === dog.id) this.shareMessage.set('Profil psa został udostępniony.');
        return;
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') return;
        if (this.dog()?.id !== dog.id) return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      if (this.dog()?.id === dog.id)
        this.shareMessage.set('Link do profilu psa został skopiowany.');
    } catch {
      if (this.dog()?.id === dog.id)
        this.shareMessage.set('Nie udało się skopiować linku. Skopiuj adres z paska przeglądarki.');
    }
  }
  readonly galleryImages = computed<GalleryImage[]>(
    () =>
      this.dog()?.images.map((image) => ({ src: dogImageUrl(image.id), alt: this.dog()!.name })) ??
      [],
  );

  ngOnInit(): void {
    this.route.paramMap
      .pipe(
        switchMap((params) => {
          return this.retryRequests.pipe(
            startWith(undefined),
            switchMap(() => {
              this.dog.set(null);
              this.shareMessage.set('');
              this.heroFailed.set(false);
              this.error.set('');
              this.canRetry.set(false);
              return this.api.one$(Number(params.get('id'))).pipe(
                catchError((error) => {
                  this.canRetry.set(error.status !== 404);
                  this.error.set(
                    error.status === 404
                      ? 'Ten profil nie jest dostępny.'
                      : 'Nie udało się pobrać profilu psa.',
                  );
                  return of(null);
                }),
              );
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((dog) => this.dog.set(dog));
  }
}
