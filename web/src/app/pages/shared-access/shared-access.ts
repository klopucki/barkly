import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { DogService } from '../../features/dogs/dog.service';
import { SchoolService } from '../../features/schools/school.service';
import { Dog } from '../../features/dogs/dog.model';
import { School } from '../../features/schools/school.model';
import { RouterLink } from '@angular/router';
import { Icon } from '../../shared/components/icon/icon';
import { RetryNotice } from '../../shared/components/retry-notice/retry-notice';

interface Invitation {
  id: number;
  type: 'SCHOOL' | 'DOG';
  resourceId: number;
  resourceName: string;
  inviteeId: number;
  inviteeName: string;
  status: 'PENDING' | 'ACCEPTED';
}

@Component({
  selector: 'app-shared-access',
  imports: [FormsModule, RouterLink, Icon, RetryNotice],
  templateUrl: './shared-access.html',
  styleUrl: './shared-access.css',
})
export class SharedAccess implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly dogService = inject(DogService);
  private readonly schoolService = inject(SchoolService);
  private readonly destroyRef = inject(DestroyRef);
  readonly dogs = signal<Dog[]>([]);
  readonly ownedDogs = computed(() => this.dogs().filter((dog) => dog.owner));
  readonly schools = signal<School[]>([]);
  readonly invitations = signal<Invitation[]>([]);
  readonly members = signal<Invitation[]>([]);
  readonly error = signal('');
  readonly invitationError = signal('');
  readonly membersError = signal('');
  readonly message = signal('');
  readonly loading = signal(false);
  readonly loadingMembers = signal(false);
  readonly busy = signal(false);
  private membersVersion = 0;
  type: 'DOG' | 'SCHOOL' = 'DOG';
  resourceId: number | null = null;
  email = '';

  ngOnInit(): void {
    this.refresh();
  }

  refresh(): void {
    if (this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    forkJoin({
      dogs: this.dogService.mine$(),
      schools: this.schoolService.mine$(),
      invitations: this.http.get<Invitation[]>('/api/access/invitations'),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.dogs.set(result.dogs);
          this.schools.set(result.schools);
          this.invitations.set(result.invitations);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.error.set('Nie udało się pobrać danych dostępu. Spróbuj ponownie.');
        },
      });
  }

  loadMembers(): void {
    const version = ++this.membersVersion;
    this.members.set([]);
    this.membersError.set('');
    this.loadingMembers.set(false);
    if (!this.resourceId) return;
    this.loadingMembers.set(true);
    const resource = this.type === 'DOG' ? 'dogs' : 'schools';
    this.http
      .get<Invitation[]>(`/api/access/${resource}/${this.resourceId}`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (value) => {
          if (version !== this.membersVersion) return;
          this.members.set(value);
          this.loadingMembers.set(false);
        },
        error: () => {
          if (version !== this.membersVersion) return;
          this.loadingMembers.set(false);
          this.membersError.set('Nie udało się pobrać listy osób z dostępem.');
        },
      });
  }

  invite(): void {
    if (!this.resourceId || !this.email.trim() || this.busy() || this.loading()) return;
    this.message.set('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email.trim())) {
      this.invitationError.set('Podaj poprawny adres e-mail.');
      return;
    }
    this.busy.set(true);
    const resource = this.type === 'DOG' ? 'dogs' : 'schools';
    this.invitationError.set('');
    this.http
      .post(`/api/access/${resource}/${this.resourceId}`, { email: this.email.trim() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.email = '';
          this.message.set('Zaproszenie zostało wysłane w aplikacji.');
          this.loadMembers();
        },
        error: (error) => {
          this.busy.set(false);
          this.invitationError.set(
            error.status === 404
              ? 'Nie znaleziono konta z tym adresem e-mail.'
              : error.status === 409
                ? 'Ta osoba ma już dostęp lub oczekuje na zaproszenie.'
                : 'Nie udało się wysłać zaproszenia. Sprawdź adres i uprawnienia.',
          );
        },
      });
  }

  accept(invitation: Invitation, trigger?: HTMLButtonElement, heading?: HTMLElement): void {
    if (this.busy() || this.loading()) return;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    const kind = invitation.type === 'DOG' ? 'dog' : 'school';
    this.http
      .post(`/api/access/${kind}-invitations/${invitation.id}/accept`, {})
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.removeInvitation(invitation, trigger, heading);
          this.message.set('Zaproszenie zostało przyjęte.');
          this.refresh();
        },
        error: () => {
          this.busy.set(false);
          this.error.set('Nie udało się przyjąć zaproszenia.');
        },
      });
  }

  revoke(invitation: Invitation, trigger?: HTMLButtonElement, heading?: HTMLElement): void {
    if (this.busy() || this.loading()) return;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    const kind = invitation.type === 'DOG' ? 'dog' : 'school';
    this.http
      .delete(`/api/access/${kind}-invitations/${invitation.id}`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.removeInvitation(invitation, trigger, heading);
          this.members.update((items) =>
            items.filter((item) => item.type !== invitation.type || item.id !== invitation.id),
          );
          this.message.set('Dostęp lub zaproszenie zostało cofnięte.');
          this.loadMembers();
          this.refresh();
        },
        error: () => {
          this.busy.set(false);
          this.error.set('Nie udało się cofnąć dostępu.');
        },
      });
  }

  private removeInvitation(
    invitation: Invitation,
    trigger?: HTMLButtonElement,
    heading?: HTMLElement,
  ): void {
    if (trigger && trigger.ownerDocument.activeElement === trigger) heading?.focus();
    this.invitations.update((items) =>
      items.filter((item) => item.type !== invitation.type || item.id !== invitation.id),
    );
  }
}
