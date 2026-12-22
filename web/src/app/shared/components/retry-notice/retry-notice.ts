import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-retry-notice',
  host: { class: 'block' },
  template: `
    <div class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
      <p role="alert">{{ message() }}</p>
      <button
        type="button"
        class="mt-1 min-h-11 font-semibold underline underline-offset-2 disabled:opacity-50"
        [disabled]="retryDisabled()"
        (click)="retry.emit()"
      >
        Spróbuj ponownie
      </button>
    </div>
  `,
})
export class RetryNotice {
  readonly message = input.required<string>();
  readonly retryDisabled = input(false);
  readonly retry = output<void>();
}
