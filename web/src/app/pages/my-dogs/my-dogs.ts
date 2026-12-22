import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Dog, dogImageUrl, DogPayload, DogVisibility } from '../../features/dogs/dog.model';
import { DogService } from '../../features/dogs/dog.service';
import { Modal } from '../../shared/components/modal/modal';
import { ManageAccess } from '../../features/access/manage-access';
import { ImageLightbox } from '../../shared/components/image-lightbox/image-lightbox';
import { Icon } from '../../shared/components/icon/icon';
import { DatePipe } from '@angular/common';
import { Subscription } from 'rxjs';
import { SchoolService } from '../../features/schools/school.service';
import { SchoolNews } from '../../features/schools/school.model';
import { imageValidationError } from '../../shared/image-validation';
import { ConfirmDialog } from '../../shared/components/confirm-dialog/confirm-dialog';
import { RetryNotice } from '../../shared/components/retry-notice/retry-notice';

const empty = (): DogPayload => ({
  name: '',
  breed: null,
  birthDate: null,
  sex: null,
  description: '',
  visibility: 'MEMBERS',
});

@Component({
  selector: 'app-my-dogs',
  imports: [
    FormsModule,
    RouterLink,
    Modal,
    ManageAccess,
    ImageLightbox,
    Icon,
    DatePipe,
    ConfirmDialog,
    RetryNotice,
  ],
  templateUrl: './my-dogs.html',
  styleUrl: './my-dogs.css',
})
export class MyDogs implements OnInit {
  private readonly dogsApi = inject(DogService);
  private readonly schoolsApi = inject(SchoolService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('dogName');
  private readonly birthDateInput = viewChild<ElementRef<HTMLInputElement>>('dogBirthDate');
  private listRequest?: Subscription;
  private pendingEditId: number | null = null;
  private returnToTraining: string | null = null;
  readonly dogs = signal<Dog[]>([]);
  readonly loading = signal(true);
  readonly failedImages = signal<Set<number>>(new Set());
  readonly uploadingDogIds = signal<Set<number>>(new Set());
  readonly deletingImageIds = signal<Set<number>>(new Set());
  readonly deletingDogIds = signal<Set<number>>(new Set());
  readonly listError = signal(false);
  readonly saving = signal(false);
  readonly enlargedImage = signal<string | null>(null);
  readonly editing = signal<Dog | null>(null);
  readonly accessDog = signal<Dog | null>(null);
  readonly pendingDeletion = signal<
    { kind: 'dog'; dog: Dog } | { kind: 'image'; imageId: number; dogName: string } | null
  >(null);
  readonly deletionBusy = signal(false);
  readonly deletionError = signal('');
  readonly isFormOpen = signal(false);
  readonly form = signal<DogPayload>(empty());
  readonly error = signal('');
  protected readonly invalidField = signal<'name' | 'birthDate' | null>(null);
  readonly imageUrl = dogImageUrl;
  readonly articles = signal<SchoolNews[]>([]);
  readonly articlesLoading = signal(false);
  readonly articlesError = signal(false);
  readonly failedArticleImages = signal<Set<number>>(new Set());

  articleImageFailed(id: number): void {
    this.failedArticleImages.update((ids) => new Set([...ids, id]));
  }

  articleImage(content: string): string | null {
    return (
      content?.match(
        /<img\b[^>]*?\bsrc\s*=\s*["'](\/api\/training-images\/[a-z0-9_-]+\.(?:jpg|jpeg|png|webp))["']/i,
      )?.[1] ?? null
    );
  }

  loadArticles(): void {
    if (this.articlesLoading()) return;
    this.articlesLoading.set(true);
    this.articlesError.set(false);
    this.schoolsApi
      .searchNews$('', 0, 3)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.articles.set(result.items);
          this.articlesLoading.set(false);
        },
        error: () => {
          this.articlesError.set(true);
          this.articlesLoading.set(false);
        },
      });
  }
  imageFailed(id: number): void {
    this.failedImages.update((ids) => new Set([...ids, id]));
  }
  retryImage(id: number): void {
    this.failedImages.update((ids) => {
      const next = new Set(ids);
      next.delete(id);
      return next;
    });
  }
  ngOnInit(): void {
    this.refresh();
    this.loadArticles();
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const editId = params.get('edit');
      if (editId && /^[1-9]\d*$/.test(editId)) {
        this.pendingEditId = Number(editId);
        this.openPendingEdit();
        return;
      }
      this.pendingEditId = null;
      if (params.get('new') !== '1') return;
      if (!this.saving()) {
        this.add();
        const returnUrl = params.get('returnUrl');
        if (returnUrl && /^\/trainings\/[1-9]\d*$/.test(returnUrl)) {
          this.returnToTraining = returnUrl;
        }
      }
      this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { new: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });
  }
  refresh(): void {
    this.listRequest?.unsubscribe();
    this.loading.set(true);
    this.listError.set(false);
    this.error.set('');
    this.listRequest = this.dogsApi
      .mine$()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (dogs) => {
          this.dogs.set(dogs);
          this.loading.set(false);
          this.openPendingEdit();
        },
        error: () => {
          this.loading.set(false);
          this.listError.set(true);
        },
      });
  }
  private openPendingEdit(): void {
    if (this.pendingEditId === null || this.loading() || this.listError()) return;
    const dog = this.dogs().find((item) => item.id === this.pendingEditId);
    this.pendingEditId = null;
    if (dog) this.edit(dog);
    else this.error.set('Nie znaleziono psa na liście Twoich profili.');
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { edit: null, new: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
  add(): void {
    this.returnToTraining = null;
    this.editing.set(null);
    this.form.set(empty());
    this.invalidField.set(null);
    this.error.set('');
    this.isFormOpen.set(true);
  }
  edit(dog: Dog): void {
    this.editing.set(dog);
    this.form.set({
      name: dog.name,
      breed: dog.breed,
      birthDate: dog.birthDate,
      sex: dog.sex,
      description: dog.description,
      visibility: dog.visibility,
    });
    this.invalidField.set(null);
    this.error.set('');
    this.isFormOpen.set(true);
  }
  cancel(): void {
    this.returnToTraining = null;
    this.editing.set(null);
    this.form.set(empty());
    this.invalidField.set(null);
    this.error.set('');
    this.isFormOpen.set(false);
  }
  save(): void {
    if (this.saving()) return;
    const value = this.form();
    const name = value.name.trim();
    if (!name || name.length > 100) {
      this.invalidField.set('name');
      this.error.set(name ? 'Imię psa może mieć maksymalnie 100 znaków.' : 'Podaj imię psa.');
      afterNextRender(() => this.nameInput()?.nativeElement.focus(), { injector: this.injector });
      return;
    }
    if (value.birthDate && value.birthDate > this.maxBirthDate()) {
      this.invalidField.set('birthDate');
      this.error.set('Data urodzenia nie może przypadać w przyszłości.');
      afterNextRender(() => this.birthDateInput()?.nativeElement.focus(), {
        injector: this.injector,
      });
      return;
    }
    const request = {
      ...value,
      name,
      breed: value.breed?.trim() || null,
      sex: value.sex?.trim() || null,
    };
    const current = this.editing();
    const action = current
      ? this.dogsApi.update$(current.id, request)
      : this.dogsApi.create$(request);
    this.error.set('');
    this.invalidField.set(null);
    this.saving.set(true);
    action.subscribe({
      next: () => {
        this.saving.set(false);
        const returnUrl = this.returnToTraining;
        if (!current && returnUrl) {
          this.cancel();
          this.router.navigateByUrl(returnUrl);
          return;
        }
        this.refresh();
        this.cancel();
      },
      error: (e) => {
        this.saving.set(false);
        this.error.set(e.error?.message ?? 'Nie udało się zapisać profilu.');
      },
    });
  }
  delete(dog: Dog): void {
    if (this.deletingDogIds().has(dog.id) || this.deletionBusy()) return;
    this.deletionError.set('');
    this.pendingDeletion.set({ kind: 'dog', dog });
  }
  deleteImage(id: number, dogName: string): void {
    if (this.deletingImageIds().has(id) || this.deletionBusy()) return;
    this.deletionError.set('');
    this.pendingDeletion.set({ kind: 'image', imageId: id, dogName });
  }
  cancelDeletion(): void {
    if (this.deletionBusy()) return;
    this.pendingDeletion.set(null);
    this.deletionError.set('');
  }
  confirmDeletion(): void {
    const target = this.pendingDeletion();
    if (!target || this.deletionBusy()) return;
    this.deletionBusy.set(true);
    this.deletionError.set('');
    if (target.kind === 'dog') {
      this.deletingDogIds.update((ids) => new Set([...ids, target.dog.id]));
      this.dogsApi.delete$(target.dog.id).subscribe({
        next: () => {
          this.deletingDogIds.update((ids) => without(ids, target.dog.id));
          this.deletionBusy.set(false);
          this.pendingDeletion.set(null);
          this.refresh();
        },
        error: () => {
          this.deletingDogIds.update((ids) => without(ids, target.dog.id));
          this.deletionBusy.set(false);
          this.deletionError.set('Nie udało się usunąć profilu. Spróbuj ponownie.');
        },
      });
      return;
    }
    this.deletingImageIds.update((ids) => new Set([...ids, target.imageId]));
    this.dogsApi.deleteImage$(target.imageId).subscribe({
      next: () => {
        this.deletingImageIds.update((ids) => without(ids, target.imageId));
        this.deletionBusy.set(false);
        this.pendingDeletion.set(null);
        this.refresh();
      },
      error: () => {
        this.deletingImageIds.update((ids) => without(ids, target.imageId));
        this.deletionBusy.set(false);
        this.deletionError.set(
          `Nie udało się usunąć zdjęcia psa ${target.dogName}. Spróbuj ponownie.`,
        );
      },
    });
  }
  upload(event: Event, dog: Dog): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.uploadingDogIds().has(dog.id)) return;
    const validationError = imageValidationError(file);
    if (validationError) {
      this.error.set(validationError);
      return;
    }
    this.error.set('');
    this.uploadingDogIds.update((ids) => new Set([...ids, dog.id]));
    this.dogsApi.uploadImage$(dog.id, file, dog.visibility).subscribe({
      next: () => {
        this.uploadingDogIds.update((ids) => without(ids, dog.id));
        this.refresh();
      },
      error: (e) => {
        this.uploadingDogIds.update((ids) => without(ids, dog.id));
        this.error.set(e.error?.message ?? 'Nie udało się przesłać zdjęcia.');
      },
    });
  }
  set<K extends keyof DogPayload>(key: K, value: DogPayload[K]): void {
    if (this.invalidField() === key) {
      this.invalidField.set(null);
      this.error.set('');
    }
    this.form.update((current) => ({ ...current, [key]: value }));
  }
  visibilityLabel(visibility: DogVisibility): string {
    return { PRIVATE: 'Prywatny', MEMBERS: 'Dla użytkowników Barkly', PUBLIC: 'Publiczny' }[
      visibility
    ];
  }
  maxBirthDate(): string {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
      today.getDate(),
    ).padStart(2, '0')}`;
  }
  deletionMessage(): string {
    const target = this.pendingDeletion();
    if (!target) return '';
    return target.kind === 'dog'
      ? `Usunąć profil psa ${target.dog.name} wraz ze wszystkimi jego zdjęciami? Tej czynności nie można cofnąć.`
      : `Usunąć to zdjęcie z profilu psa ${target.dogName}? Tej czynności nie można cofnąć.`;
  }
  deletionConfirmLabel(): string {
    return this.pendingDeletion()?.kind === 'dog' ? 'Usuń profil i zdjęcia' : 'Usuń zdjęcie';
  }
}

function without(ids: Set<number>, id: number): Set<number> {
  const result = new Set(ids);
  result.delete(id);
  return result;
}
