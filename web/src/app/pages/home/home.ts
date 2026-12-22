import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../features/auth/auth.service';
import { Training } from '../../features/trainings/training.model';
import { TrainingService } from '../../features/trainings/training.service';
import { GuestHome } from './guest-home/guest-home';
import { Community } from '../community/community';
import { Icon } from '../../shared/components/icon/icon';
import { RetryNotice } from '../../shared/components/retry-notice/retry-notice';

interface HomeSummary {
  managesSchools: boolean;
  pendingInvitations: number;
}

@Component({
  selector: 'app-home',
  imports: [RouterLink, DatePipe, GuestHome, Community, Icon, RetryNotice],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {
  protected readonly isCommunityRoute =
    inject(ActivatedRoute).snapshot.routeConfig?.path === 'community';
  protected readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly trainingsApi = inject(TrainingService);
  readonly summary = signal<HomeSummary | null>(null);
  readonly upcomingTrainings = signal<Training[]>([]);
  readonly loading = signal(false);
  readonly upcomingLoading = signal(false);
  readonly summaryError = signal(false);
  readonly upcomingError = signal(false);
  private readonly summaryRetry = signal(0);
  private readonly upcomingRetry = signal(0);

  constructor() {
    effect((onCleanup) => {
      const user = this.auth.currentUser();
      this.summaryRetry();
      this.summary.set(null);
      this.summaryError.set(false);
      this.loading.set(!!user);
      if (!user) return;

      const request = this.http.get<HomeSummary>('/api/my/home').subscribe({
        next: (value) => {
          this.summary.set(value);
          this.loading.set(false);
        },
        error: () => {
          this.summaryError.set(true);
          this.loading.set(false);
        },
      });
      onCleanup(() => request.unsubscribe());
    });

    effect((onCleanup) => {
      const user = this.auth.currentUser();
      this.upcomingRetry();
      this.upcomingTrainings.set([]);
      this.upcomingError.set(false);
      this.upcomingLoading.set(!!user);
      if (!user) return;

      const request = this.trainingsApi.search$('', 0, 4, false, false, false, true).subscribe({
        next: (value) => {
          this.upcomingTrainings.set(value.items);
          this.upcomingLoading.set(false);
        },
        error: () => {
          this.upcomingError.set(true);
          this.upcomingLoading.set(false);
        },
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  retrySummary(): void {
    this.summaryRetry.update((value) => value + 1);
  }

  retryUpcoming(): void {
    this.upcomingRetry.update((value) => value + 1);
  }
}
