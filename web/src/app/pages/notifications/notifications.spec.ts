import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { of, Subject, throwError } from 'rxjs';
import { NotificationService } from '../../features/notifications/notification.service';
import { Notifications } from './notifications';

describe('Notifications', () => {
  it('retries the failed list page without dropping loaded notifications', () => {
    const items = Array.from({ length: 30 }, (_, id) => ({
      id,
      type: 'SCHOOL_MESSAGE',
      message: 'Aktualność ze szkoły',
      link: '/schools',
      createdAt: '2026-01-01T10:00:00Z',
      read: true,
    }));
    const list = vi
      .fn()
      .mockReturnValueOnce(of(items))
      .mockReturnValueOnce(throwError(() => new Error('offline')))
      .mockReturnValueOnce(of([]));
    TestBed.configureTestingModule({
      imports: [Notifications],
      providers: [
        provideRouter([]),
        {
          provide: NotificationService,
          useValue: {
            unreadCount: signal(0),
            list$: list,
            preferences$: () => of({ remindersEnabled: true }),
            refresh: () => {},
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(Notifications);
    fixture.detectChanges();
    fixture.componentInstance.load();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain(
      'Nie udało się pobrać powiadomień',
    );
    (fixture.nativeElement.querySelector('[role="alert"] + button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(list.mock.calls).toEqual([[0], [1], [1]]);
    expect(fixture.componentInstance.items()).toEqual(items);
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
  });

  it('searches loaded notifications and explains that older pages are not searched yet', () => {
    const items = Array.from({ length: 30 }, (_, id) => ({
      id,
      type: 'SCHOOL_MESSAGE',
      message: id === 0 ? 'Nowości ze szkoły' : 'Przypomnienie o zajęciach',
      link: '/schools',
      createdAt: '2026-01-01T10:00:00Z',
      read: true,
    }));
    TestBed.configureTestingModule({
      imports: [Notifications],
      providers: [
        provideRouter([]),
        {
          provide: NotificationService,
          useValue: {
            unreadCount: signal(0),
            list$: () => of(items),
            preferences$: () => of({ remindersEnabled: true }),
            refresh: () => {},
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(Notifications);
    fixture.detectChanges();
    const search = fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement;
    search.value = 'SZKOŁY';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('li')).toHaveLength(1);
    expect(fixture.nativeElement.textContent).toContain('załadowane powiadomienia');
    search.value = 'brak';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nie znaleziono pasujących powiadomień');
  });

  it('filters unread notifications and removes an item after it is marked read', () => {
    TestBed.configureTestingModule({
      imports: [Notifications],
      providers: [
        provideRouter([]),
        {
          provide: NotificationService,
          useValue: {
            unreadCount: signal(1),
            list$: () =>
              of([
                {
                  id: 1,
                  type: '',
                  message: 'Nowe',
                  link: '/',
                  createdAt: '2026-01-01',
                  read: false,
                },
                {
                  id: 2,
                  type: '',
                  message: 'Starsze',
                  link: '/',
                  createdAt: '2026-01-01',
                  read: true,
                },
              ]),
            preferences$: () => of({ remindersEnabled: true }),
            read$: () => of(undefined),
            refresh: () => {},
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(Notifications);
    fixture.detectChanges();
    fixture.componentInstance.unreadOnly.set(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('li')).toHaveLength(1);
    fixture.componentInstance.markRead(fixture.componentInstance.items()[0]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nie znaleziono pasujących powiadomień');
  });

  it('lets the user retry reminder settings independently of the notification list', () => {
    const preferences = vi
      .fn()
      .mockReturnValueOnce(throwError(() => new Error('offline')))
      .mockReturnValueOnce(of({ remindersEnabled: true }));
    TestBed.configureTestingModule({
      imports: [Notifications],
      providers: [
        provideRouter([]),
        {
          provide: NotificationService,
          useValue: {
            unreadCount: signal(0),
            list$: () => of([]),
            preferences$: preferences,
            refresh: () => {},
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(Notifications);
    fixture.detectChanges();
    fixture.componentInstance.load(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nie udało się pobrać ustawień');
    (
      fixture.nativeElement.querySelector(
        '.notifications-settings [role="alert"] button',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(
      (fixture.nativeElement.querySelector('input[type="checkbox"]') as HTMLInputElement).checked,
    ).toBe(true);
    expect(fixture.nativeElement.textContent).not.toContain('Nie udało się pobrać ustawień');
  });
  it('restores the reminder setting when saving fails', () => {
    const api = {
      unreadCount: signal(0),
      list$: () => of([]),
      preferences$: () => of({ remindersEnabled: true }),
      setPreferences$: () => throwError(() => new Error('offline')),
      refresh: () => {},
    };
    TestBed.configureTestingModule({
      imports: [Notifications],
      providers: [provideRouter([]), { provide: NotificationService, useValue: api }],
    });
    const fixture = TestBed.createComponent(Notifications);
    fixture.detectChanges();
    const checkbox = fixture.nativeElement.querySelector(
      'input[type="checkbox"]',
    ) as HTMLInputElement;
    expect(checkbox.checked).toBe(true);
    checkbox.click();
    fixture.detectChanges();
    expect(checkbox.checked).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Nie udało się zapisać ustawień');
  });

  it('prevents duplicate read requests and permits retry after failure', () => {
    const request = new Subject<void>();
    const read = vi.fn(() => request);
    TestBed.configureTestingModule({
      imports: [Notifications],
      providers: [
        provideRouter([]),
        { provide: NotificationService, useValue: { read$: read, unreadCount: signal(1) } },
      ],
    });
    const component = TestBed.createComponent(Notifications).componentInstance;
    const item = { id: 1, type: '', message: '', link: '', createdAt: '', read: false };
    component.markRead(item);
    component.markRead(item);
    expect(read).toHaveBeenCalledTimes(1);
    request.error(new Error('offline'));
    expect(component.markingIds().size).toBe(0);
    component.markRead(item);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('keeps marking a notification as read after navigating away', () => {
    const request = new Subject<void>();
    TestBed.configureTestingModule({
      imports: [Notifications],
      providers: [
        provideRouter([]),
        {
          provide: NotificationService,
          useValue: { read$: () => request, unreadCount: signal(1) },
        },
      ],
    });
    const fixture = TestBed.createComponent(Notifications);
    fixture.componentInstance.markRead(
      { id: 1, type: '', message: '', link: '/me/calendar', createdAt: '', read: false },
      true,
    );
    fixture.destroy();
    expect(request.observed).toBe(true);
    request.next();
    request.complete();
  });

  it('clears a read error after a successful retry', () => {
    const readAll = vi
      .fn()
      .mockReturnValueOnce(throwError(() => new Error('offline')))
      .mockReturnValueOnce(of(undefined));
    TestBed.configureTestingModule({
      imports: [Notifications],
      providers: [
        provideRouter([]),
        { provide: NotificationService, useValue: { readAll$: readAll, unreadCount: signal(1) } },
      ],
    });
    const component = TestBed.createComponent(Notifications).componentInstance;
    component.markAllRead();
    expect(component.error()).toContain('Nie udało się');
    component.markAllRead();
    expect(component.error()).toBe('');
  });

  it('does not reload older notification data while a read action is pending', () => {
    const request = new Subject<void>();
    const list = vi.fn(() => of([]));
    TestBed.configureTestingModule({
      imports: [Notifications],
      providers: [
        provideRouter([]),
        {
          provide: NotificationService,
          useValue: {
            read$: () => request,
            list$: list,
            unreadCount: signal(1),
            refresh: () => {},
          },
        },
      ],
    });
    const component = TestBed.createComponent(Notifications).componentInstance;
    const item = { id: 1, type: '', message: '', link: '', createdAt: '', read: false };
    component.markRead(item);
    component.load(true);
    expect(list).not.toHaveBeenCalled();
    request.next();
    component.load(true);
    expect(list).toHaveBeenCalledOnce();
  });
});
