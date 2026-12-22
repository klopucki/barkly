import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { AuthService } from '../../features/auth/auth.service';
import { School, schoolImageUrl } from '../../features/schools/school.model';
import { SchoolService } from '../../features/schools/school.service';
import { Icon } from '../../shared/components/icon/icon';
import { SchoolCalendar } from './school-calendar/school-calendar';
import { RetryNotice } from '../../shared/components/retry-notice/retry-notice';

interface SchoolActivity {
  managesSchools: boolean;
  schoolTrainings: {
    trainingId: number;
    title: string;
    startAt: string;
    capacity: number | null;
    bookedCount: number;
    schoolId: number;
    schoolName: string;
  }[];
  recentRegistrations: {
    trainingId: number;
    trainingTitle: string;
    schoolId: number;
    schoolName: string;
    ownerName: string;
    dogName: string;
    createdAt: string;
  }[];
}

@Component({
  selector: 'app-school-dashboard',
  imports: [RouterLink, DatePipe, Icon, RetryNotice, SchoolCalendar],
  templateUrl: './school-dashboard.html',
  styleUrl: './school-dashboard.css',
})
export class SchoolDashboard {
  readonly schoolImageUrl = schoolImageUrl;
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly schoolsApi = inject(SchoolService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly schoolSelection = viewChild<ElementRef<HTMLSelectElement>>('schoolSelection');
  private readonly dashboardTitle = viewChild<ElementRef<HTMLHeadingElement>>('dashboardTitle');
  private readonly registrationPluralRules = new Intl.PluralRules('pl');
  readonly calendarOpen = signal(this.route.snapshot.queryParamMap.get('calendar') === '1');
  readonly activity = signal<SchoolActivity | null>(null);
  readonly schools = signal<School[]>([]);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly selectedSchoolId = signal<number | null>(null);
  readonly selectedSchool = computed(() => {
    const schools = this.schools();
    return (
      schools.find((school) => school.id === this.selectedSchoolId()) ??
      (schools.length === 1 ? schools[0] : null)
    );
  });
  private readonly reload = signal(0);
  private selectionRequest?: Subscription;
  readonly trainings = computed(() =>
    (this.activity()?.schoolTrainings ?? []).filter(
      (t) => this.selectedSchoolId() === null || t.schoolId === this.selectedSchoolId(),
    ),
  );
  readonly registrations = computed(() =>
    (this.activity()?.recentRegistrations ?? []).filter(
      (r) => this.selectedSchoolId() === null || r.schoolId === this.selectedSchoolId(),
    ),
  );
  readonly registrationCountLabel = (count: number): string => {
    const category = this.registrationPluralRules.select(count);
    return category === 'one' ? 'zapis' : category === 'few' ? 'zapisy' : 'zapisów';
  };

  constructor() {
    effect((onCleanup) => {
      const user = this.auth.currentUser();
      this.reload();
      this.activity.set(null);
      this.schools.set([]);
      this.selectedSchoolId.set(null);
      this.error.set(false);
      if (!user) {
        this.loading.set(false);
        return;
      }
      this.loading.set(true);
      const requests = new Subscription();
      requests.add(
        this.http.get<SchoolActivity>('/api/my/home').subscribe({
          next: (activity) => {
            this.activity.set(activity);
            if (!activity.managesSchools) {
              this.loading.set(false);
              return;
            }
            requests.add(
              this.schoolsApi.mine$().subscribe({
                next: (schools) => {
                  this.schools.set(schools);
                  this.loading.set(false);
                  const requested = this.route.snapshot.queryParamMap.get('schoolId');
                  if (requested && /^[1-9]\d*$/.test(requested)) {
                    const school = schools.find((item) => item.id === Number(requested));
                    if (school) this.selectSchool(school.id);
                  }
                },
                error: () => {
                  this.error.set(true);
                  this.loading.set(false);
                },
              }),
            );
          },
          error: () => {
            this.error.set(true);
            this.loading.set(false);
          },
        }),
      );
      onCleanup(() => {
        requests.unsubscribe();
        this.selectionRequest?.unsubscribe();
      });
    });
  }
  toggleCalendar(open: boolean): void {
    this.calendarOpen.set(open);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParamsHandling: 'merge',
      replaceUrl: true,
      queryParams: { calendar: open ? '1' : null },
    });
  }

  retry(): void {
    if (this.schools().length) {
      this.selectSchool(this.selectedSchoolId());
    } else {
      this.reload.update((value) => value + 1);
    }
    afterNextRender(
      () => (this.schoolSelection() ?? this.dashboardTitle())?.nativeElement.focus(),
      { injector: this.injector },
    );
  }

  selectSchool(schoolId: number | null): void {
    this.selectionRequest?.unsubscribe();
    this.selectedSchoolId.set(schoolId);
    this.activity.set(null);
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { schoolId },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
    this.loading.set(true);
    this.error.set(false);
    const params: Record<string, number> = schoolId === null ? {} : { schoolId };
    this.selectionRequest = this.http.get<SchoolActivity>('/api/my/home', { params }).subscribe({
      next: (activity) => {
        this.activity.set(activity);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }
}
