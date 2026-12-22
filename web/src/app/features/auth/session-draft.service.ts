import { DestroyRef, Injectable, inject } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class SessionDraftService {
  private readonly readers = new Set<() => { scope: string; value: unknown } | undefined>();
  // Keep the draft in this tab's memory while the user signs back in.
  private saved?: { userId: number; scope: string; value: unknown };

  watch<T>(read: () => { scope: string; value: T } | undefined): void {
    this.readers.add(read);
    inject(DestroyRef).onDestroy(() => this.readers.delete(read));
  }

  capture(userId: number): void {
    this.discardForDifferentUser(userId);
    for (const read of this.readers) {
      const draft = read();
      if (draft) {
        this.saved = { userId, ...draft };
        break;
      }
    }
  }

  take<T>(userId: number, scope: string): T | undefined {
    if (this.saved?.userId !== userId || this.saved.scope !== scope) return undefined;
    const value = this.saved.value as T;
    this.clear();
    return value;
  }

  discardForDifferentUser(userId: number): void {
    if (this.saved && this.saved.userId !== userId) this.clear();
  }

  clear(): void {
    this.saved = undefined;
  }
}
