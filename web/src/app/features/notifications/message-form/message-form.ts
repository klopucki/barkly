import {
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Modal } from '../../../shared/components/modal/modal';

@Component({
  selector: 'app-message-form',
  imports: [FormsModule, Modal],
  template: `
    <form class="space-y-3 rounded-xl border border-stone-200 p-4" (ngSubmit)="openConfirmation()">
      <label class="block font-medium" [for]="'message-' + audience() + '-' + id()">{{
        label()
      }}</label>
      <textarea
        #messageInput
        [id]="'message-' + audience() + '-' + id()"
        class="w-full rounded-lg border p-3"
        name="message"
        [(ngModel)]="message"
        [readOnly]="sending()"
        maxlength="1000"
        rows="3"
        required
      ></textarea>
      <button type="submit" class="barkly-button" [disabled]="sending() || !message.trim()">
        {{ sending() ? 'Wysyłanie…' : 'Wyślij powiadomienie' }}
      </button>
      @if (status()) {
        <p role="status">{{ status() }}</p>
      }
    </form>
    @if (confirming()) {
      <app-modal
        title="Wysłać powiadomienie?"
        [closeDisabled]="sending()"
        (closed)="closeConfirmation()"
      >
        <p class="text-stone-700">
          {{
            audience() === 'schools'
              ? 'Wiadomość trafi do subskrybentów tej szkoły.'
              : 'Wiadomość trafi do osób zapisanych na ten trening i będzie widoczna w historii treningu dla jego uczestników.'
          }}
          Wysłanej wiadomości nie można cofnąć.
        </p>
        <p class="mt-4 whitespace-pre-wrap wrap-anywhere rounded-lg bg-stone-50 p-3">
          {{ message.trim() }}
        </p>
        @if (error()) {
          <p role="alert" class="mt-3 text-red-700">{{ error() }}</p>
        }
        <div class="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            class="barkly-button aria-disabled:opacity-50"
            [attr.aria-disabled]="sending()"
            (click)="send()"
          >
            {{ sending() ? 'Wysyłanie…' : 'Tak, wyślij' }}</button
          ><button
            type="button"
            class="rounded-full border px-4 py-2"
            [disabled]="sending()"
            (click)="closeConfirmation()"
          >
            Anuluj
          </button>
        </div>
      </app-modal>
    }
  `,
})
export class MessageForm {
  audience = input.required<'schools' | 'trainings'>();
  id = input.required<number>();
  label = input.required<string>();
  sent = output<void>();
  message = '';
  sending = signal(false);
  confirming = signal(false);
  status = signal('');
  readonly error = signal('');
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly messageInput = viewChild<ElementRef<HTMLTextAreaElement>>('messageInput');

  openConfirmation(): void {
    if (!this.message.trim() || this.message.trim().length > 1000 || this.sending()) return;
    this.error.set('');
    this.confirming.set(true);
  }

  closeConfirmation(): void {
    if (!this.sending()) this.confirming.set(false);
  }

  send(): void {
    const message = this.message.trim();
    if (!this.confirming() || !message || message.length > 1000 || this.sending()) return;
    this.sending.set(true);
    this.status.set('');
    this.error.set('');
    this.http
      .post<void>(`/api/${this.audience()}/${this.id()}/messages`, { message })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.message = '';
          this.confirming.set(false);
          this.sending.set(false);
          this.status.set('Powiadomienie zostało wysłane.');
          this.messageInput()?.nativeElement.focus();
          this.sent.emit();
        },
        error: () => {
          this.sending.set(false);
          this.error.set('Nie udało się wysłać powiadomienia. Spróbuj ponownie.');
        },
      });
  }
}
