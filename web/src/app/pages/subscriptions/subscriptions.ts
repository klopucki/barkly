import { HttpClient } from '@angular/common/http';
import { Component, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../features/auth/auth.service';
import { School, schoolImageUrl, schoolProfileImageKey } from '../../features/schools/school.model';
import { RetryNotice } from '../../shared/components/retry-notice/retry-notice';

@Component({
  selector: 'app-subscriptions',
  imports: [RouterLink, RetryNotice],
  templateUrl: './subscriptions.html',
  styleUrl: './subscriptions.css',
})
export class Subscriptions {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  readonly schools = signal<School[]>([]);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly busy = signal<number | null>(null);
  readonly actionError = signal('');
  readonly notice = signal('');
  private readonly reload = signal(0);
  readonly imageUrl = schoolImageUrl;
  readonly imageKey = schoolProfileImageKey;

  constructor() {
    effect((onCleanup) => {
      const user = this.auth.currentUser();
      this.reload();
      this.schools.set([]);
      this.busy.set(null);
      this.actionError.set('');
      this.notice.set('');
      this.error.set(false);
      if (!user) return;
      this.loading.set(true);
      const request = this.http.get<School[]>('/api/my/school-subscriptions').subscribe({
        next: (schools) => {
          this.schools.set(schools);
          this.loading.set(false);
        },
        error: () => {
          this.error.set(true);
          this.loading.set(false);
        },
      });
      onCleanup(() => request.unsubscribe());
    });
  }
  retry(): void {
    this.reload.update((n) => n + 1);
  }
  unsubscribe(school: School): void {
    if (this.busy() !== null) return;
    this.busy.set(school.id);
    this.actionError.set('');
    this.notice.set('');
    const userId = this.auth.currentUser()?.id;
    this.http.delete<void>(`/api/my/school-subscriptions/${school.id}`).subscribe({
      next: () => {
        if (this.auth.currentUser()?.id !== userId) return;
        this.schools.update((schools) => schools.filter((item) => item.id !== school.id));
        this.busy.set(null);
        this.notice.set(`Anulowano subskrypcję szkoły ${school.name}.`);
        queueMicrotask(() => document.getElementById('subscriptions-title')?.focus());
      },
      error: () => {
        if (this.auth.currentUser()?.id !== userId) return;
        this.busy.set(null);
        this.actionError.set('Nie udało się anulować subskrypcji. Spróbuj ponownie.');
      },
    });
  }
}
