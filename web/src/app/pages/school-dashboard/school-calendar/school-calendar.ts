import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
  ElementRef,
  afterRenderEffect,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../features/auth/auth.service';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { School } from '../../../features/schools/school.model';
import { Training } from '../../../features/trainings/training.model';
import { TrainingService } from '../../../features/trainings/training.service';
import {
  TrainingForm,
  TrainingFormSubmission,
} from '../../../features/trainings/components/training-form/training-form';
import { Modal } from '../../../shared/components/modal/modal';
import { RetryNotice } from '../../../shared/components/retry-notice/retry-notice';

type View = 'day' | 'week' | 'month';
type CalendarEntry = Pick<
  Training,
  | 'id'
  | 'schoolId'
  | 'title'
  | 'trainerName'
  | 'startAt'
  | 'durationMinutes'
  | 'bookedCount'
  | 'capacity'
> & { block?: boolean };
type ScheduleBlock = Pick<
  CalendarEntry,
  'id' | 'schoolId' | 'title' | 'trainerName' | 'startAt' | 'durationMinutes'
>;
interface CalendarEvent {
  training: CalendarEntry;
  start: number;
  end: number;
  lane: number;
  lanes: number;
}

@Component({
  selector: 'app-school-calendar',
  imports: [DatePipe, RouterLink, Modal, TrainingForm, RetryNotice, FormsModule],
  templateUrl: './school-calendar.html',
  styleUrl: './school-calendar.css',
})
export class SchoolCalendar {
  schools = input.required<School[]>();
  schoolId = input<number | null>(null);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);
  private readonly api = inject(TrainingService);
  private readonly auth = inject(AuthService);
  private readonly timeline = viewChild<ElementRef<HTMLElement>>('timeline');
  readonly selected = signal(parseDate(this.route.snapshot.queryParamMap.get('date')));
  readonly view = signal<View>(this.initialView());
  readonly trainer = signal('');
  readonly entries = signal<CalendarEntry[]>([]);
  readonly entryMode = signal<'training' | 'block'>('training');
  readonly editingBlock = signal<CalendarEntry | null>(null);
  readonly confirmBlockDelete = signal(false);
  blockForm = { schoolId: 0, title: '', trainerName: '', startAt: '', durationMinutes: 60 };
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly newStart = signal<string | null>(null);
  readonly saving = signal(false);
  readonly saveError = signal<string | null>(null);
  readonly notice = signal('');
  private readonly refresh = signal(0);
  readonly hours = Array.from({ length: 24 }, (_, i) => i);
  readonly weekdays = ['Pon', 'Wt', 'Śr', 'Czw', 'Pt', 'Sob', 'Nd'];
  readonly days = computed(() => {
    const chosen = this.selected();
    if (this.view() === 'day') return [chosen];
    const start =
      this.view() === 'month' ? new Date(chosen.getFullYear(), chosen.getMonth(), 1) : chosen;
    const monday = addDays(start, -(start.getDay() + 6) % 7);
    return Array.from({ length: this.view() === 'month' ? 42 : 7 }, (_, i) => addDays(monday, i));
  });
  readonly trainers = computed(() =>
    [
      ...new Set([...this.entries().map((t) => t.trainerName), this.trainer()].filter(Boolean)),
    ].sort((a, b) => a.localeCompare(b, 'pl')),
  );
  readonly visible = computed(() =>
    this.entries().filter((t) => !this.trainer() || t.trainerName === this.trainer()),
  );
  readonly schoolNames = computed(() => new Map(this.schools().map((s) => [s.id, s.name])));
  readonly effectiveSchoolId = computed(
    () => this.schoolId() ?? (this.schools().length === 1 ? this.schools()[0].id : null),
  );

  constructor() {
    effect((onCleanup) => {
      this.refresh();
      const days = this.days();
      const ids =
        this.effectiveSchoolId() === null
          ? this.schools().map((s) => s.id)
          : [this.effectiveSchoolId()!];
      this.entries.set([]);
      this.error.set(false);
      if (!ids.length) return;
      this.loading.set(true);
      const params = {
        from: dateKey(days[0]) + 'T00:00:00',
        to: dateKey(addDays(days[days.length - 1], 1)) + 'T00:00:00',
      };
      const request = forkJoin(
        ids.map((id) =>
          forkJoin({
            trainings: this.http.get<Training[]>(`/api/my/schools/${id}/schedule`, { params }),
            blocks: this.http.get<ScheduleBlock[]>(`/api/my/schools/${id}/schedule-blocks`, {
              params,
            }),
          }),
        ),
      ).subscribe({
        next: (result) => {
          this.entries.set(
            result.flatMap(({ trainings, blocks }) => [
              ...trainings,
              ...blocks.map((block) => ({
                ...block,
                id: -block.id,
                block: true,
                bookedCount: 0,
                capacity: null,
              })),
            ]),
          );
          this.loading.set(false);
        },
        error: () => {
          this.error.set(true);
          this.loading.set(false);
        },
      });
      onCleanup(() => request.unsubscribe());
    });
    afterRenderEffect(() => {
      const timeline = this.timeline()?.nativeElement;
      if (!timeline) return;
      const starts = this.entries().map((t) => new Date(t.startAt).getHours());
      timeline.scrollTop = Math.max(0, Math.min(7, ...starts) - 1) * 60;
    });
  }

  private initialView(): View {
    const requested = this.route.snapshot.queryParamMap.get('view');
    if (requested === 'day' || requested === 'week' || requested === 'month') return requested;
    return matchMedia('(max-width: 640px)').matches ? 'day' : 'week';
  }

  setView(view: View): void {
    this.view.set(view);
    this.updateUrl();
  }
  move(offset: number): void {
    const date = this.selected();
    this.selected.set(
      this.view() === 'month'
        ? new Date(date.getFullYear(), date.getMonth() + offset, 1)
        : addDays(date, offset * (this.view() === 'week' ? 7 : 1)),
    );
    this.updateUrl();
  }
  today(): void {
    this.selected.set(parseDate(null));
    this.updateUrl();
  }
  selectDay(day: Date): void {
    this.selected.set(day);
    this.setView('day');
  }
  private updateUrl(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParamsHandling: 'merge',
      replaceUrl: true,
      queryParams: { calendar: '1', date: dateKey(this.selected()), view: this.view() },
    });
  }
  returnParams(): Record<string, string | number | null> {
    return {
      from: 'school-calendar',
      schoolId: this.schoolId(),
      date: dateKey(this.selected()),
      view: this.view(),
    };
  }
  isToday(day: Date): boolean {
    return dateKey(day) === dateKey(new Date());
  }
  events(day: Date): CalendarEvent[] {
    const start = dateKey(day);
    const next = dateKey(addDays(day, 1));
    const entries = this.visible()
      .filter((t) => {
        const end = endDate(t);
        return (
          t.startAt.slice(0, 10) === start ||
          (t.startAt.slice(0, 10) < start && end !== null && end > day)
        );
      })
      .map((training) => {
        const date = new Date(training.startAt);
        const end = endDate(training);
        const startMinute =
          training.startAt.slice(0, 10) < start ? 0 : date.getHours() * 60 + date.getMinutes();
        const endMinute =
          end && dateKey(end) >= next
            ? 1440
            : end
              ? end.getHours() * 60 + end.getMinutes()
              : startMinute + 30;
        return {
          training,
          start: startMinute,
          end: Math.min(1440, Math.max(startMinute + 30, endMinute)),
          lane: 0,
          lanes: 1,
        };
      })
      .sort((a, b) => a.start - b.start || a.end - b.end);
    let group: CalendarEvent[] = [];
    let laneEnds: number[] = [];
    for (const event of entries) {
      if (group.length && event.start >= Math.max(...laneEnds)) {
        group.forEach((e) => (e.lanes = laneEnds.length));
        group = [];
        laneEnds = [];
      }
      const free = laneEnds.findIndex((end) => end <= event.start);
      event.lane = free < 0 ? laneEnds.length : free;
      laneEnds[event.lane] = event.end;
      group.push(event);
    }
    group.forEach((e) => (e.lanes = laneEnds.length));
    return entries;
  }
  timeLabel(t: CalendarEntry): string {
    const start = t.startAt.slice(11, 16);
    const end = endDate(t);
    return end
      ? start +
          '–' +
          String(end.getHours()).padStart(2, '0') +
          ':' +
          String(end.getMinutes()).padStart(2, '0')
      : start;
  }
  capacityLabel(t: CalendarEntry): string {
    if (t.block) return 'Zarezerwowany czas';
    if (t.capacity === null) return `${t.bookedCount} zapisów · bez limitu`;
    const free = Math.max(0, t.capacity - t.bookedCount);
    return free === 0 ? 'Brak miejsc' : `Wolne ${free}/${t.capacity}`;
  }
  canAdd(day: Date, hour: number): boolean {
    return new Date(dateKey(day) + 'T' + String(hour).padStart(2, '0') + ':00') > new Date();
  }
  addNext(): void {
    const date = this.selected();
    if (this.canAdd(date, 9)) this.add(date, 9);
    else {
      const next = new Date();
      next.setHours(next.getHours() + 1, 0, 0, 0);
      this.add(next, next.getHours());
    }
  }
  add(day: Date, hour: number): void {
    this.notice.set('');
    this.saveError.set(null);
    const startAt = dateKey(day) + 'T' + String(hour).padStart(2, '0') + ':00';
    this.entryMode.set('training');
    this.editingBlock.set(null);
    this.confirmBlockDelete.set(false);
    this.blockForm = {
      schoolId: this.effectiveSchoolId() ?? 0,
      title: '',
      trainerName: this.trainer() || this.auth.currentUser()?.displayName || '',
      startAt,
      durationMinutes: 60,
    };
    this.newStart.set(startAt);
  }
  editBlock(block: CalendarEntry): void {
    this.entryMode.set('block');
    this.editingBlock.set(block);
    this.confirmBlockDelete.set(false);
    this.saveError.set(null);
    this.blockForm = {
      schoolId: block.schoolId,
      title: block.title,
      trainerName: block.trainerName,
      startAt: block.startAt.slice(0, 16),
      durationMinutes: block.durationMinutes ?? 60,
    };
    this.newStart.set(this.blockForm.startAt);
  }
  saveBlock(): void {
    if (this.saving()) return;
    const { schoolId, title, trainerName, startAt, durationMinutes } = this.blockForm;
    if (
      !schoolId ||
      !title.trim() ||
      !trainerName.trim() ||
      !startAt ||
      !Number.isInteger(durationMinutes) ||
      durationMinutes < 5 ||
      durationMinutes > 1440
    ) {
      this.saveError.set('Uzupełnij wszystkie pola i popraw czas trwania.');
      return;
    }
    const block = this.editingBlock();
    const url = `/api/my/schools/${schoolId}/schedule-blocks`;
    const body = { title, trainerName, startAt, durationMinutes };
    const request = block ? this.http.put(`${url}/${-block.id}`, body) : this.http.post(url, body);
    this.saving.set(true);
    this.saveError.set(null);
    request.subscribe({
      next: () => this.finish('Zapisano blokadę czasu.'),
      error: () => {
        this.saving.set(false);
        this.saveError.set('Nie udało się zapisać blokady. Spróbuj ponownie.');
      },
    });
  }
  deleteBlock(): void {
    const block = this.editingBlock();
    if (!block || this.saving()) return;
    this.saving.set(true);
    this.http.delete(`/api/my/schools/${block.schoolId}/schedule-blocks/${-block.id}`).subscribe({
      next: () => this.finish('Usunięto blokadę czasu.'),
      error: () => {
        this.saving.set(false);
        this.saveError.set('Nie udało się usunąć blokady. Spróbuj ponownie.');
      },
    });
  }
  close(): void {
    if (!this.saving()) this.newStart.set(null);
  }
  reload(): void {
    this.refresh.update((n) => n + 1);
  }
  save(submission: TrainingFormSubmission): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.saveError.set(null);
    this.api.addTraining$(submission.training).subscribe({
      next: (training) => {
        if (submission.image) {
          this.api.uploadTrainingImage$(training.id, submission.image).subscribe({
            next: () => this.finish('Zajęcia zostały dodane.'),
            error: () =>
              this.finish(
                'Zajęcia dodane. Nie udało się przesłać zdjęcia; możesz dodać je w szczegółach.',
              ),
          });
        } else this.finish('Zajęcia zostały dodane.');
      },
      error: () => {
        this.saving.set(false);
        this.saveError.set('Nie udało się dodać zajęć. Spróbuj ponownie.');
      },
    });
  }
  private finish(message: string): void {
    this.saving.set(false);
    this.newStart.set(null);
    this.notice.set(message);
    this.reload();
  }
}

function endDate(t: CalendarEntry): Date | null {
  return t.durationMinutes == null
    ? null
    : new Date(new Date(t.startAt).getTime() + t.durationMinutes * 60000);
}
function dateKey(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}
function parseDate(value: string | null): Date {
  const date =
    value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value + 'T00:00:00') : new Date();
  const valid = Number.isFinite(date.getTime()) ? date : new Date();
  return new Date(valid.getFullYear(), valid.getMonth(), valid.getDate());
}
function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}
