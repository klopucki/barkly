import { NotificationBell } from './features/notifications/notification-bell';
import {
  afterNextRender,
  Component,
  effect,
  ElementRef,
  HostListener,
  inject,
  Injector,
  signal,
  ViewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService, profileImageUrl } from './features/auth/auth.service';
import { SchoolService } from './features/schools/school.service';
import { School } from './features/schools/school.model';
import { Modal } from './shared/components/modal/modal';
import { FavoritesService } from './shared/favorites.service';
import { Icon } from './shared/components/icon/icon';
import { catchError, filter, merge, of, pairwise, switchMap } from 'rxjs';

interface MobileNavItem {
  label: string;
  href?: string;
  icon: string;
}

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NotificationBell, Modal, Icon],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly auth = inject(AuthService);
  protected readonly favorites = inject(FavoritesService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  protected routerUrl(): string {
    this.navigation();
    return this.router.url;
  }

  protected loginQueryParams() {
    const url = this.routerUrl();
    if (url.split(/[?#]/, 1)[0] === '/account') return this.router.parseUrl(url).queryParams;
    return url === '/' ? null : { returnUrl: url };
  }

  protected mobileNavItems(): MobileNavItem[] {
    const path = this.router.url.split(/[?#]/, 1)[0];
    const start = { label: 'Start', href: '/', icon: 'home' };
    const community = { label: 'Społeczność', href: '/community', icon: 'people' };
    const training = { label: 'Zajęcia', href: '/trainings', icon: 'school' };
    const calendar = { label: 'Kalendarz', href: '/me/calendar', icon: 'calendar' };
    const profile = { label: 'Mój profil', href: '/me', icon: 'user' };
    const more = { label: 'Więcej', icon: 'menu' };
    const dogs = { label: 'Katalog psów', href: '/dogs', icon: 'paw' };
    const myDogs = { label: 'Moje psy', href: '/my-dogs', icon: 'paw' };
    const articles = { label: 'Artykuły', href: '/news', icon: 'article' };
    const saved = { label: 'Zapisane', href: '/saved', icon: 'heart' };
    const favorites = { label: 'Ulubione', href: '/saved', icon: 'heart' };

    if (!this.auth.currentUser()) {
      return [start, training, dogs, articles, { label: 'Konto', href: '/account', icon: 'user' }];
    }

    if (path === '/dogs' || path.startsWith('/dogs/')) {
      return [start, community, dogs, training, more];
    }
    if (path === '/my-dogs') return [start, community, myDogs, training, more];
    if (path === '/news' || path.startsWith('/news/')) {
      return [favorites, community, training, articles, more];
    }
    if (path === '/saved') return [community, training, saved, profile, more];
    if (path === '/me') return [start, community, profile, favorites, more];
    return [start, community, training, calendar, more];
  }

  protected mobileNavActive(item: MobileNavItem): boolean {
    this.navigation();
    const path = this.router.url.split(/[?#]/, 1)[0];
    if (!item.href) {
      const hasDirectLink = this.mobileNavItems().some(
        (candidate) => candidate.href && this.mobileNavLinkActive(candidate.href, path),
      );
      return this.isMobileMoreOpen() || (this.moreActive() && !hasDirectLink);
    }
    return this.mobileNavLinkActive(item.href, path);
  }

  private mobileNavLinkActive(href: string, path: string): boolean {
    if (href === '/') return path === '/';
    if (href === '/account') return path === '/account';
    if (href === '/me') return path === '/me';
    if (href === '/community') return path === '/community';
    if (href === '/trainings') return this.learningActive();
    if (href === '/saved') return this.favoritesActive();
    return path === href || path.startsWith(href + '/');
  }
  private readonly navigation = toSignal(
    this.router.events.pipe(filter((event) => event instanceof NavigationEnd)),
  );
  private readonly schoolsApi = inject(SchoolService);
  protected readonly articleSchools = signal<School[]>([]);
  private readonly articleSchoolsResolved = signal(false);
  protected readonly schoolsLoading = signal(false);
  protected readonly schoolsError = signal(false);
  protected readonly choosingArticleSchool = signal(false);
  protected readonly title = signal('barkly');
  protected readonly currentYear = new Date().getFullYear();
  protected readonly isProfileOpen = signal(false);
  protected readonly isMobileMoreOpen = signal(false);
  private readonly managesSchool = signal(false);
  @ViewChild('profileMenuButton') private profileMenuButton?: ElementRef<HTMLButtonElement>;
  @ViewChild('mobileMoreButton') private mobileMoreButton?: ElementRef<HTMLButtonElement>;
  @ViewChild('mainContent') private mainContent?: ElementRef<HTMLElement>;

  constructor() {
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        pairwise(),
        takeUntilDestroyed(),
      )
      .subscribe(([previous, next]) => {
        const path = next.urlAfterRedirects.split(/[?#]/, 1)[0];
        const previousPath = previous.urlAfterRedirects.split(/[?#]/, 1)[0];
        if (next.urlAfterRedirects.includes('#') || previousPath === path) return;
        const imperative = this.router.currentNavigation()?.trigger === 'imperative';
        if (
          path === '/account' &&
          this.router.parseUrl(next.urlAfterRedirects).queryParams['mode'] === 'register'
        )
          return;
        const scrollToTop = imperative && (previousPath === '/account' || path === '/schools');
        afterNextRender(
          () => {
            const main = this.mainContent?.nativeElement;
            if (main && !main.ownerDocument.activeElement?.closest('[role="dialog"]')) {
              main.focus({ preventScroll: scrollToTop });
              if (scrollToTop) main.ownerDocument.defaultView?.scrollTo(0, 0);
            }
          },
          { injector: this.injector },
        );
      });

    effect((onCleanup) => {
      const user = this.auth.currentUser();
      this.managesSchool.set(false);
      this.articleSchools.set([]);
      this.articleSchoolsResolved.set(false);
      this.schoolsLoading.set(false);
      this.schoolsError.set(false);
      if (!user) return;
      // Refresh after navigation so accepted invitations and school changes are reflected in the menu.
      const subscription = merge(
        of(null),
        this.router.events.pipe(filter((event) => event instanceof NavigationEnd)),
      )
        .pipe(
          switchMap(() => {
            this.schoolsLoading.set(true);
            this.schoolsError.set(false);
            return this.schoolsApi.mine$().pipe(catchError(() => of(null)));
          }),
        )
        .subscribe((schools) => {
          this.schoolsLoading.set(false);
          if (schools === null) {
            this.schoolsError.set(true);
            return;
          }
          this.managesSchool.set(schools.length > 0);
          this.articleSchools.set(schools);
          this.articleSchoolsResolved.set(true);
        });
      onCleanup(() => subscription.unsubscribe());
    });
  }

  @HostListener('document:click')
  protected closeMenus(): void {
    const activeElement = this.mainContent?.nativeElement.ownerDocument.activeElement;
    if (activeElement?.closest('#profile-menu')) {
      this.profileMenuButton?.nativeElement.focus({ preventScroll: true });
    } else if (activeElement?.closest('#mobile-more-menu')) {
      this.mobileMoreButton?.nativeElement.focus({ preventScroll: true });
    }
    this.isProfileOpen.set(false);
    this.isMobileMoreOpen.set(false);
  }

  @HostListener('document:keydown.escape')
  protected closeMenusWithEscape(): void {
    const button = this.isProfileOpen()
      ? this.profileMenuButton
      : this.isMobileMoreOpen()
        ? this.mobileMoreButton
        : null;
    if (!button) return;
    this.closeMenus();
    button.nativeElement.focus();
  }

  protected loadArticleSchools(): void {
    if (this.schoolsLoading() || this.articleSchoolsResolved()) return;
    const userId = this.auth.currentUser()?.id;
    if (!userId) return;
    this.articleSchools.set([]);
    this.schoolsError.set(false);
    this.schoolsLoading.set(true);
    this.schoolsApi.mine$().subscribe({
      next: (schools) => {
        if (this.auth.currentUser()?.id !== userId) return;
        this.articleSchools.set(schools);
        this.articleSchoolsResolved.set(true);
        this.managesSchool.set(schools.length > 0);
        this.schoolsLoading.set(false);
      },
      error: () => {
        if (this.auth.currentUser()?.id !== userId) return;
        this.schoolsLoading.set(false);
        this.schoolsError.set(true);
      },
    });
  }

  protected toggleMobileMore(): void {
    const opening = !this.isMobileMoreOpen();
    this.isMobileMoreOpen.set(opening);
    this.isProfileOpen.set(false);
    if (opening) this.loadArticleSchools();
  }

  protected toggleProfileMenu(): void {
    const opening = !this.isProfileOpen();
    this.isProfileOpen.set(opening);
    this.isMobileMoreOpen.set(false);
    if (opening) this.loadArticleSchools();
  }

  protected writeArticle(): void {
    const schools = this.articleSchools();
    this.closeMenus();
    if (schools.length === 1) this.openArticleFor(schools[0]);
    else if (schools.length > 1) this.choosingArticleSchool.set(true);
  }

  protected openArticleFor(school: School): void {
    this.choosingArticleSchool.set(false);
    this.router.navigate(['/schools', school.slug], { queryParams: { newArticle: '1' } });
  }

  protected initials(): string {
    return this.auth.currentUser()?.displayName.trim().slice(0, 1).toUpperCase() ?? '?';
  }

  protected readonly profileImageUrl = profileImageUrl;

  protected communityActive(): boolean {
    this.navigation();
    const path = this.router.url.split(/[?#]/, 1)[0];
    return path === '/community' || (path === '/' && !!this.auth.currentUser());
  }

  protected learningActive(): boolean {
    this.navigation();
    const path = this.router.url.split(/[?#]/, 1)[0];
    return (
      path === '/trainings' ||
      path.startsWith('/trainings/') ||
      path === '/schools' ||
      path.startsWith('/schools/')
    );
  }

  protected favoritesActive(): boolean {
    this.navigation();
    const url = this.router.parseUrl(this.router.url);
    const path = url.root.children['primary']?.segments.map((segment) => segment.path).join('/');
    return path === 'saved' || (path === 'me' && url.fragment === 'ulubione');
  }

  protected profileActive(): boolean {
    this.navigation();
    return this.router.url.split(/[?#]/, 1)[0] === '/me' && !this.favoritesActive();
  }

  protected moreActive(): boolean {
    this.navigation();
    const path = this.router.url.split(/[?#]/, 1)[0];
    return [
      '/me',
      '/saved',
      '/my-dogs',
      '/dogs',
      '/schools',
      '/news',
      '/school-dashboard',
      '/my-school',
      '/admin',
    ].some((root) => path === root || path.startsWith(root + '/'));
  }

  protected canManageSchools(): boolean {
    return this.canCreateSchools() || this.managesSchool();
  }

  protected canCreateSchools(): boolean {
    const role = this.auth.currentUser()?.role;
    return role === 'SCHOOL_ADMIN' || role === 'SUPER_ADMIN';
  }

  protected logout(): void {
    this.auth.logout();
    this.closeMenus();
    this.router.navigateByUrl('/');
  }
}
