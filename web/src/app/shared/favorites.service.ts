import { effect, Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../features/auth/auth.service';

export type FavoriteKind = 'school' | 'training' | 'article';

@Injectable({ providedIn: 'root' })
export class FavoritesService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly keys = signal<string[]>([]);
  private readonly pending = new Set<string>();
  private loading = false;
  private ready = false;
  readonly loaded = signal(false);
  readonly error = signal('');

  constructor() {
    effect(() => {
      const user = this.auth.currentUser();
      this.keys.set([]);
      this.pending.clear();
      this.ready = false;
      this.loaded.set(false);
      this.error.set('');
      if (user) this.load(user.id);
      else {
        this.loading = false;
      }
    });
  }

  has(kind: FavoriteKind, id: number): boolean {
    return this.keys().includes(this.key(kind, id));
  }

  toggle(kind: FavoriteKind, id: number, onSaved?: () => void): void {
    const userId = this.auth.currentUser()?.id;
    if (!userId) return;
    if (this.loading) {
      this.error.set('Trwa ładowanie ulubionych. Spróbuj ponownie za chwilę.');
      return;
    }
    if (!this.ready) {
      this.error.set('Nie udało się pobrać ulubionych. Spróbuj ponownie.');
      return;
    }
    this.error.set('');
    const key = this.key(kind, id);
    if (this.pending.has(key)) return;
    this.pending.add(key);
    const wasFavorite = this.keys().includes(key);
    this.keys.update((keys) =>
      wasFavorite ? keys.filter((item) => item !== key) : [...keys, key],
    );
    const request = wasFavorite
      ? this.http.delete(`/api/favorites/${kind}/${id}`)
      : this.http.put(`/api/favorites/${kind}/${id}`, {});
    request.subscribe({
      next: () => {
        if (this.auth.currentUser()?.id === userId) {
          this.pending.delete(key);
          onSaved?.();
        }
      },
      error: () => {
        if (this.auth.currentUser()?.id !== userId) return;
        this.pending.delete(key);
        this.keys.update((keys) =>
          wasFavorite ? [...keys, key] : keys.filter((item) => item !== key),
        );
        this.error.set('Nie udało się zmienić ulubionych. Spróbuj ponownie.');
      },
    });
  }

  private key(kind: FavoriteKind, id: number): string {
    return `${kind}:${id}`;
  }

  retry(): void {
    const userId = this.auth.currentUser()?.id;
    if (!userId || this.loading || this.ready) return;
    this.error.set('');
    this.load(userId);
  }

  private load(userId: number): void {
    this.loading = true;
    this.http.get<{ type: FavoriteKind; id: number }[]>('/api/favorites').subscribe({
      next: (items) => {
        if (this.auth.currentUser()?.id !== userId) return;
        this.keys.set(items.map((item) => this.key(item.type, item.id)));
        this.loading = false;
        this.ready = true;
        this.loaded.set(true);
      },
      error: () => {
        if (this.auth.currentUser()?.id !== userId) return;
        this.loading = false;
        this.keys.set([]);
        this.error.set('Nie udało się pobrać ulubionych. Spróbuj ponownie.');
      },
    });
  }
}
