import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ManageAccess } from './manage-access';

describe('contextual access management', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('lets the user retry a failed member list', () => {
    const fixture = TestBed.createComponent(ManageAccess);
    fixture.componentRef.setInput('type', 'DOG');
    fixture.componentRef.setInput('resourceId', 42);
    fixture.detectChanges();
    http.expectOne('/api/access/dogs/42').flush({}, { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nie udało się pobrać listy osób');
    (fixture.nativeElement.querySelector('[role="alert"] button') as HTMLButtonElement).click();
    http.expectOne('/api/access/dogs/42').flush([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Brak zaproszonych osób');
  });

  it('validates the email before sending an invitation', () => {
    const fixture = TestBed.createComponent(ManageAccess);
    fixture.componentRef.setInput('type', 'DOG');
    fixture.componentRef.setInput('resourceId', 42);
    fixture.detectChanges();
    http.expectOne('/api/access/dogs/42').flush([]);
    fixture.componentInstance.email = 'niepoprawny';
    fixture.componentInstance.invite();
    expect(fixture.componentInstance.error()).toContain('poprawny adres');
    http.expectNone('/api/access/dogs/42');
  });

  it('removes a revoked person even if refreshing the list fails', () => {
    const fixture = TestBed.createComponent(ManageAccess);
    fixture.componentRef.setInput('type', 'DOG');
    fixture.componentRef.setInput('resourceId', 42);
    fixture.detectChanges();
    const member = {
      id: 7,
      type: 'DOG' as const,
      resourceId: 42,
      resourceName: 'Figa',
      inviteeId: 3,
      inviteeName: 'Ala',
      status: 'ACCEPTED' as const,
    };
    http.expectOne('/api/access/dogs/42').flush([member]);
    fixture.componentInstance.revoke(member);
    http.expectOne('/api/access/dog-invitations/7').flush(null);
    http.expectOne('/api/access/dogs/42').flush({}, { status: 500, statusText: 'Error' });
    expect(fixture.componentInstance.members()).toEqual([]);
    expect(fixture.componentInstance.loadError()).toBe(true);
  });

  it.each([
    ['DOG', 'dogs'],
    ['SCHOOL', 'schools'],
  ] as const)('invites and revokes access for the selected %s', (type, path) => {
    const fixture = TestBed.createComponent(ManageAccess);
    fixture.componentRef.setInput('type', type);
    fixture.componentRef.setInput('resourceId', 42);
    fixture.detectChanges();
    http.expectOne(`/api/access/${path}/42`).flush([]);
    fixture.componentInstance.email = ' user@example.com ';
    fixture.componentInstance.invite();
    const invite = http.expectOne(`/api/access/${path}/42`);
    expect(invite.request.body).toEqual({ email: 'user@example.com' });
    invite.flush(null);
    const member = {
      id: 7,
      type,
      resourceId: 42,
      resourceName: 'Profil',
      inviteeId: 3,
      inviteeName: 'User',
      status: 'PENDING' as const,
    };
    http.expectOne(`/api/access/${path}/42`).flush([member]);
    fixture.componentInstance.revoke(member);
    http.expectOne(`/api/access/${type === 'DOG' ? 'dog' : 'school'}-invitations/7`).flush(null);
    http.expectOne(`/api/access/${path}/42`).flush([]);
    expect(fixture.componentInstance.members()).toEqual([]);
  });
});
