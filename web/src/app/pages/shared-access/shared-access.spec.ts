import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DogService } from '../../features/dogs/dog.service';
import { SchoolService } from '../../features/schools/school.service';
import { SharedAccess } from './shared-access';
import { routes } from '../../app.routes';
import { authGuard } from '../../features/auth/auth.guard';
import { of } from 'rxjs';
import { provideRouter } from '@angular/router';

describe('SharedAccess', () => {
  it('is available at the protected shared-access address', async () => {
    const route = routes.find((item) => item.path === 'me/access');
    expect(route?.canActivate).toContain(authGuard);
    expect(await route?.loadComponent?.()).toBe(SharedAccess);
  });
  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [SharedAccess],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DogService, useValue: {} },
        { provide: SchoolService, useValue: {} },
      ],
    }),
  );

  it('ignores a late response for a previously selected profile', () => {
    const component = TestBed.createComponent(SharedAccess).componentInstance;
    const http = TestBed.inject(HttpTestingController);
    component.resourceId = 1;
    component.loadMembers();
    component.resourceId = 2;
    component.loadMembers();
    http.expectOne('/api/access/dogs/2').flush([{ id: 2, inviteeName: 'Ania' }]);
    http.expectOne('/api/access/dogs/1').flush([{ id: 1, inviteeName: 'Kasia' }]);
    expect(component.members().map((member) => member.inviteeName)).toEqual(['Ania']);
    expect(component.loadingMembers()).toBe(false);
  });

  it('sends one invitation while a request is pending and retains the email on error', () => {
    const component = TestBed.createComponent(SharedAccess).componentInstance;
    const http = TestBed.inject(HttpTestingController);
    component.resourceId = 1;
    component.email = 'ania@example.com';
    component.invite();
    component.invite();
    const request = http.expectOne('/api/access/dogs/1');
    expect(component.busy()).toBe(true);
    request.flush({}, { status: 500, statusText: 'Error' });
    expect(component.busy()).toBe(false);
    expect(component.email).toBe('ania@example.com');
    expect(component.invitationError()).toContain('Nie udało się wysłać');
    http.verify();
  });

  it('retries only the selected profile members after a failed request', () => {
    TestBed.overrideProvider(DogService, { useValue: { mine$: () => of([]) } });
    TestBed.overrideProvider(SchoolService, { useValue: { mine$: () => of([]) } });
    const fixture = TestBed.createComponent(SharedAccess);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne('/api/access/invitations').flush([]);
    fixture.componentInstance.resourceId = 1;
    fixture.componentInstance.loadMembers();
    http.expectOne('/api/access/dogs/1').flush(null, { status: 500, statusText: 'Error' });
    fixture.detectChanges();

    const page: HTMLElement = fixture.nativeElement;
    const retry = page.querySelector<HTMLButtonElement>('app-retry-notice button')!;
    expect(page.textContent).not.toContain('Nikt nie został jeszcze zaproszony');
    retry.click();
    fixture.detectChanges();
    expect(page.ownerDocument.activeElement).toBe(page.querySelector('.shared-members-heading'));
    expect(page.textContent).toContain('Ładowanie osób z dostępem');
    http.expectOne('/api/access/dogs/1').flush([]);
    fixture.detectChanges();
    expect(page.querySelector('app-retry-notice')).toBeNull();
    expect(page.textContent).toContain('Nikt nie został jeszcze zaproszony');
    http.verify();
  });

  it('rejects invalid addresses before sending an invitation', () => {
    const component = TestBed.createComponent(SharedAccess).componentInstance;
    component.resourceId = 1;
    component.email = 'not-an-email';
    component.invite();
    expect(component.invitationError()).toContain('poprawny adres');
    TestBed.inject(HttpTestingController).expectNone('/api/access/dogs/1');
  });

  it('submits the invitation through the email form', () => {
    TestBed.overrideProvider(DogService, { useValue: { mine$: () => of([]) } });
    TestBed.overrideProvider(SchoolService, { useValue: { mine$: () => of([]) } });
    const fixture = TestBed.createComponent(SharedAccess);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne('/api/access/invitations').flush([]);
    fixture.componentInstance.resourceId = 1;
    fixture.componentInstance.email = 'ania@example.com';
    fixture.detectChanges();

    const email: HTMLInputElement = fixture.nativeElement.querySelector('input[type="email"]');
    const form = email.form!;
    expect(form.querySelector('button[type="submit"]')).not.toBeNull();
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

    const request = http.expectOne('/api/access/dogs/1');
    expect(request.request.body).toEqual({ email: 'ania@example.com' });
    fixture.detectChanges();
    expect(email.readOnly).toBe(true);
    expect(email.disabled).toBe(false);
    request.flush(null, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();
    expect(email.readOnly).toBe(false);
    expect(email.getAttribute('aria-describedby')).toBe('shared-invitation-error');
    expect(form.querySelector('#shared-invitation-error')?.textContent).toContain(
      'Nie znaleziono konta',
    );

    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    http.expectOne({ method: 'POST', url: '/api/access/dogs/1' }).flush(null);
    http.expectOne('/api/access/dogs/1').flush([]);
    fixture.detectChanges();
    expect(email.hasAttribute('aria-describedby')).toBe(false);
    http.verify();
  });

  it('removes an accepted invitation even if refreshing access data fails', () => {
    TestBed.overrideProvider(DogService, { useValue: { mine$: () => of([]) } });
    TestBed.overrideProvider(SchoolService, { useValue: { mine$: () => of([]) } });
    const component = TestBed.createComponent(SharedAccess).componentInstance;
    const http = TestBed.inject(HttpTestingController);
    const invitation = {
      id: 7,
      type: 'DOG' as const,
      resourceId: 1,
      resourceName: 'Figa',
      inviteeId: 2,
      inviteeName: 'Ala',
      status: 'PENDING' as const,
    };
    component.invitations.set([invitation]);
    component.accept(invitation);
    http.expectOne('/api/access/dog-invitations/7/accept').flush(null);
    http.expectOne('/api/access/invitations').flush({}, { status: 500, statusText: 'Error' });
    expect(component.invitations()).toEqual([]);
    expect(component.error()).toContain('Nie udało się pobrać');
    http.verify();
  });
});
