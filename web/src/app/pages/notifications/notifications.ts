import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Icon } from '../../shared/components/icon/icon';
import { RetryNotice } from '../../shared/components/retry-notice/retry-notice';
import {
  NotificationItem,
  NotificationService,
} from '../../features/notifications/notification.service';

@Component({
  selector: 'app-notifications',
  imports: [DatePipe, RouterLink, Icon, RetryNotice],
  templateUrl: './notifications.html',
  styleUrl: './notifications.css',
})
export class Notifications implements OnInit {
  readonly api = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);
  readonly items = signal<NotificationItem[]>([]);
  readonly query = signal('');
  readonly unreadOnly = signal(false);
  readonly category = signal<'all' | 'training' | 'school'>('all');
  readonly visibleItems = computed(() => {
    const query = this.query().trim().toLocaleLowerCase('pl');
    return this.items().filter(
      (item) =>
        (!this.unreadOnly() || !item.read) &&
        (this.category() === 'all' ||
          (this.category() === 'school'
            ? item.type === 'SCHOOL_MESSAGE'
            : item.type.startsWith('TRAINING_') || item.type.startsWith('BOOKING_'))) &&
        (!query || item.message.toLocaleLowerCase('pl').includes(query)),
    );
  });
  readonly loading = signal(false);
  readonly error = signal('');
  readonly failedLoad = signal<'initial' | 'older' | null>(null);
  readonly reminders = signal<boolean | null>(null);
  readonly preferencesError = signal('');
  readonly preferencesLoading = signal(false);
  readonly saving = signal(false);
  readonly hasMore = signal(false);
  readonly markingAll = signal(false);
  readonly markingIds = signal<Set<number>>(new Set());
  private page = 0;

  ngOnInit(): void {
    this.load(true);
    this.loadPreferences();
  }

  loadPreferences(): void {
    if (this.preferencesLoading()) return;
    this.preferencesLoading.set(true);
    this.preferencesError.set('');
    this.api
      .preferences$()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => {
          this.reminders.set(p.remindersEnabled);
          this.preferencesLoading.set(false);
        },
        error: () => {
          this.preferencesLoading.set(false);
          this.preferencesError.set('Nie udało się pobrać ustawień przypomnień.');
        },
      });
  }

  load(reset = false): void {
    if (this.loading() || this.markingAll() || this.markingIds().size) return;
    const page = reset ? 0 : this.page + 1;
    this.loading.set(true);
    this.failedLoad.set(null);
    this.error.set('');
    this.api
      .list$(page)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => {
          this.items.update((previous) => {
            if (reset) return items;
            const existing = new Set(previous.map((item) => item.id));
            return [...previous, ...items.filter((item) => !existing.has(item.id))];
          });
          this.page = page;
          this.hasMore.set(items.length === 30);
          this.loading.set(false);
          this.api.refresh();
        },
        error: () => {
          this.loading.set(false);
          this.failedLoad.set(reset ? 'initial' : 'older');
        },
      });
  }

  markRead(
    item: NotificationItem,
    keepAfterNavigation = false,
    focus?: { from: HTMLButtonElement; to: HTMLElement },
  ): void {
    if (item.read || this.loading() || this.markingAll() || this.markingIds().has(item.id)) return;
    this.error.set('');
    this.markingIds.update((ids) => new Set([...ids, item.id]));
    const request = this.api.read$(item.id);
    (keepAfterNavigation ? request : request.pipe(takeUntilDestroyed(this.destroyRef))).subscribe({
      next: () => {
        if (this.destroyRef.destroyed) return;
        if (focus && focus.from.ownerDocument.activeElement === focus.from) {
          focus.to.focus();
        }
        this.items.update((items) =>
          items.map((n) => (n.id === item.id ? { ...n, read: true } : n)),
        );
        this.finishMarking(item.id);
      },
      error: () => {
        if (this.destroyRef.destroyed) return;
        this.finishMarking(item.id);
        this.error.set('Nie udało się oznaczyć powiadomienia jako przeczytane.');
      },
    });
  }

  markAllRead(): void {
    if (
      this.api.unreadCount() === 0 ||
      this.loading() ||
      this.markingAll() ||
      this.markingIds().size
    )
      return;
    this.error.set('');
    this.markingAll.set(true);
    this.api
      .readAll$()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.items.update((items) => items.map((n) => ({ ...n, read: true })));
          this.markingAll.set(false);
        },
        error: () => {
          this.markingAll.set(false);
          this.error.set('Nie udało się oznaczyć powiadomień jako przeczytane.');
        },
      });
  }

  private finishMarking(id: number): void {
    this.markingIds.update((ids) => {
      const next = new Set(ids);
      next.delete(id);
      return next;
    });
  }

  toggleReminders(event: Event): void {
    event.preventDefault();
    const current = this.reminders();
    if (current === null || this.saving()) return;
    this.saving.set(true);
    this.preferencesError.set('');
    this.api
      .setPreferences$(!current)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => {
          this.reminders.set(p.remindersEnabled);
          this.saving.set(false);
        },
        error: () => {
          this.saving.set(false);
          this.preferencesError.set('Nie udało się zapisać ustawień przypomnień.');
        },
      });
  }
}
