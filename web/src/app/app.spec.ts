import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { signal } from '@angular/core';
import { App } from './app';
import { AuthService, CurrentUser } from './features/auth/auth.service';
import { NotificationService } from './features/notifications/notification.service';
import { SchoolService } from './features/schools/school.service';
import { of, Subject } from 'rxjs';
import { School } from './features/schools/school.model';
import { FavoritesService } from './shared/favorites.service';

describe('App', () => {
  const currentUser = signal<CurrentUser | null>(null);
  let schools: School[] = [];

  beforeEach(async () => {
    currentUser.set(null);
    schools = [];
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        { provide: SchoolService, useValue: { mine$: () => of(schools) } },
        { provide: AuthService, useValue: { currentUser, logout: vi.fn() } },
        { provide: NotificationService, useValue: { unreadCount: signal(0) } },
        { provide: FavoritesService, useValue: { error: signal('') } },
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render the Barkly brand', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Barkly');
  });

  it('marks schools as part of the learning section and community routes as active', () => {
    const url = vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/schools/moja');
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const learning = fixture.nativeElement.querySelector('a[href="/trainings"]') as HTMLElement;
    const community = fixture.nativeElement.querySelector(
      '.app-primary-nav a[href="/community"]',
    ) as HTMLElement;
    expect(learning.getAttribute('aria-current')).toBe('page');
    expect(community.getAttribute('aria-current')).toBeNull();
    url.mockReturnValue('/community');
    expect((fixture.componentInstance as any).learningActive()).toBe(false);
    expect((fixture.componentInstance as any).communityActive()).toBe(true);
  });

  it('closes dropdowns when clicking outside them', () => {
    currentUser.set({ id: 1, displayName: 'Test', email: 'test@example.com', role: 'USER' });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector(
      'button[aria-label^="Otwórz menu profilu"]',
    ) as HTMLButtonElement;

    button.click();
    fixture.detectChanges();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(fixture.nativeElement.querySelector('#profile-menu')).toBeTruthy();

    document.body.click();
    fixture.detectChanges();
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(fixture.nativeElement.querySelector('#profile-menu')).toBeNull();
  });

  it('closes the profile menu with Escape and returns focus to its button', () => {
    currentUser.set({ id: 1, displayName: 'Test', email: 'test@example.com', role: 'USER' });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector(
      'button[aria-label^="Otwórz menu profilu"]',
    ) as HTMLButtonElement;
    button.click();
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button);
  });

  it('opens the article editor directly for a co-manager of one school', async () => {
    currentUser.set({ id: 1, displayName: 'Test', email: 'test@example.com', role: 'USER' });
    schools = [{ id: 4, name: 'Szkoła A', slug: 'szkola-a' } as School];
    const fixture = TestBed.createComponent(App);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('a[href="/school-dashboard"]')).toBeTruthy();
    (
      fixture.nativeElement.querySelector(
        'button[aria-label^="Otwórz menu profilu"]',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).not.toContain('Dodaj szkołę');
    const write = [...fixture.nativeElement.querySelectorAll('button')].find((button: any) =>
      button.textContent.includes('Artykuł szkoły'),
    ) as HTMLButtonElement;
    expect(write).toBeTruthy();
    write.click();
    expect(navigate).toHaveBeenCalledWith(['/schools', 'szkola-a'], {
      queryParams: { newArticle: '1' },
    });
  });

  it('asks which school to use when there are multiple schools', async () => {
    currentUser.set({ id: 1, displayName: 'Test', email: 'test@example.com', role: 'USER' });
    schools = [
      { id: 1, name: 'Szkoła A', slug: 'a' } as School,
      { id: 2, name: 'Szkoła B', slug: 'b' } as School,
    ];
    const fixture = TestBed.createComponent(App);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.detectChanges();
    await fixture.whenStable();
    (
      fixture.nativeElement.querySelector(
        'button[aria-label^="Otwórz menu profilu"]',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    await fixture.whenStable();
    (
      [...fixture.nativeElement.querySelectorAll('button')].find((button: any) =>
        button.textContent.includes('Artykuł szkoły'),
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(navigate).not.toHaveBeenCalled();
    (
      [...fixture.nativeElement.querySelectorAll('button')].find((button: any) =>
        button.textContent.includes('Szkoła B'),
      ) as HTMLButtonElement
    ).click();
    expect(navigate).toHaveBeenCalledWith(['/schools', 'b'], { queryParams: { newArticle: '1' } });
  });

  it('shows the admin navigation only to super administrators', () => {
    const fixture = TestBed.createComponent(App);
    const link = () => fixture.nativeElement.querySelector('a[href="/admin/users"]');
    fixture.detectChanges();
    expect(link()).toBeNull();

    const user: CurrentUser = {
      id: 1,
      displayName: 'Test',
      email: 'test@example.com',
      role: 'USER',
    };
    currentUser.set(user);
    fixture.detectChanges();
    expect(link()).toBeNull();

    currentUser.set({ ...user, role: 'SCHOOL_ADMIN' });
    fixture.detectChanges();
    expect(link()).toBeNull();

    currentUser.set({ ...user, role: 'SUPER_ADMIN' });
    fixture.detectChanges();
    expect(link()?.textContent).toContain('Administracja');
  });

  it('does not show a previous user’s managed school after an account switch', () => {
    const pending = new Subject<School[]>();
    vi.spyOn(TestBed.inject(SchoolService), 'mine$')
      .mockReturnValueOnce(pending.asObservable())
      .mockReturnValue(of([]));
    currentUser.set({ id: 1, displayName: 'Pierwszy', email: 'a@example.com', role: 'USER' });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    currentUser.set({ id: 2, displayName: 'Drugi', email: 'b@example.com', role: 'USER' });
    fixture.detectChanges();
    pending.next([{ id: 4, name: 'Szkoła', slug: 'szkola' } as School]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a[href="/school-dashboard"]')).toBeNull();
  });
});
