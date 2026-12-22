import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Dog, dogImageUrl } from '../../features/dogs/dog.model';
import { DogService } from '../../features/dogs/dog.service';
import { AuthService } from '../../features/auth/auth.service';
import { Icon } from '../../shared/components/icon/icon';
import { SchoolService } from '../../features/schools/school.service';
import { SchoolNews } from '../../features/schools/school.model';
import { RetryNotice } from '../../shared/components/retry-notice/retry-notice';

@Component({
  selector: 'app-dogs',
  imports: [RouterLink, FormsModule, Icon, RetryNotice],
  templateUrl: './dogs.html',
  styleUrl: './dogs.css',
})
export class Dogs implements OnInit {
  private readonly api = inject(DogService);
  private readonly schools = inject(SchoolService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly pluralRules = new Intl.PluralRules('pl');
  protected readonly auth = inject(AuthService);
  readonly dogs = signal<Dog[]>([]);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly imageUrl = dogImageUrl;
  readonly query = signal('');
  readonly breed = signal('');
  readonly sex = signal('');
  readonly age = signal<'all' | 'under-one' | 'one-to-seven' | 'eight-plus'>('all');
  readonly filtersOpen = signal(false);
  readonly breeds = computed(() => this.optionsFor('breed'));
  readonly sexes = computed(() => this.optionsFor('sex'));
  readonly failedImages = signal<Set<number>>(new Set());
  readonly articles = signal<SchoolNews[]>([]);
  readonly articlesLoading = signal(false);
  readonly articlesError = signal(false);
  readonly profileCountLabel = (count: number): string => {
    const category = this.pluralRules.select(count);
    return category === 'one' ? 'profil' : category === 'few' ? 'profile' : 'profili';
  };
  readonly filteredDogs = computed(() => {
    const query = this.query().trim().toLocaleLowerCase('pl');
    return this.dogs().filter(
      (dog) =>
        (!query ||
          [dog.name, dog.breed].some((value) => value?.toLocaleLowerCase('pl').includes(query))) &&
        (!this.breed() || dog.breed?.trim() === this.breed()) &&
        (!this.sex() || dog.sex?.trim() === this.sex()) &&
        this.matchesAge(dog.birthDate),
    );
  });
  private optionsFor(field: 'breed' | 'sex'): string[] {
    return [
      ...new Set(
        this.dogs()
          .map((dog) => dog[field]?.trim())
          .filter((value): value is string => !!value),
      ),
    ].sort((a, b) => a.localeCompare(b, 'pl'));
  }
  clearFilters(): void {
    this.query.set('');
    this.breed.set('');
    this.sex.set('');
    this.age.set('all');
  }
  private matchesAge(birthDate: string | null): boolean {
    const filter = this.age();
    if (filter === 'all') return true;
    const years = this.ageInYears(birthDate);
    if (years === null) return false;
    return filter === 'under-one'
      ? years < 1
      : filter === 'one-to-seven'
        ? years >= 1 && years < 8
        : years >= 8;
  }
  ageLabel(birthDate: string | null): string | null {
    const years = this.ageInYears(birthDate);
    if (years === null) return null;
    if (years === 0) return 'Poniżej roku';
    const category = this.pluralRules.select(years);
    return `${years} ${category === 'one' ? 'rok' : category === 'few' ? 'lata' : 'lat'}`;
  }
  private ageInYears(birthDate: string | null): number | null {
    if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null;
    const [year, month, day] = birthDate.split('-').map(Number);
    const birth = new Date(year, month - 1, day);
    if (birth.getFullYear() !== year || birth.getMonth() !== month - 1 || birth.getDate() !== day)
      return null;
    const now = new Date();
    if (birth > now) return null;
    let years = now.getFullYear() - year;
    if (now.getMonth() + 1 < month || (now.getMonth() + 1 === month && now.getDate() < day))
      years--;
    return years;
  }
  ngOnInit(): void {
    this.load();
    this.loadArticles();
  }
  loadArticles(): void {
    if (this.articlesLoading()) return;
    this.articlesLoading.set(true);
    this.articlesError.set(false);
    this.schools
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
  load(): void {
    if (this.loading() && this.started) return;
    this.started = true;
    this.loading.set(true);
    this.error.set(false);
    this.api
      .all$()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (dogs) => {
          this.dogs.set(dogs);
          this.failedImages.set(new Set());
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.error.set(true);
        },
      });
  }
  private started = false;

  imageFailed(id: number): void {
    this.failedImages.update((failed) => new Set([...failed, id]));
  }
}
