import {
  Component,
  ElementRef,
  HostListener,
  input,
  OnDestroy,
  output,
  ViewChild,
} from '@angular/core';

@Component({
  selector: 'app-image-lightbox',
  template: `
    @if (src(); as image) {
      <div
        class="fixed inset-0 z-[100] flex items-center justify-center bg-stone-950/90 p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Powiększone zdjęcie"
        (click)="closed.emit()"
      >
        <img
          class="max-h-[85vh] max-w-full rounded-xl object-contain"
          [src]="image"
          [alt]="alt()"
          (click)="$event.stopPropagation()"
        />
        <button
          #closeButton
          type="button"
          class="absolute right-4 top-4 rounded-full bg-white px-4 py-2 text-xl text-stone-900"
          aria-label="Zamknij zdjęcie"
          (click)="closed.emit()"
        >
          ×
        </button>
      </div>
    }
  `,
})
export class ImageLightbox implements OnDestroy {
  readonly src = input<string | null>(null);
  readonly alt = input('');
  readonly closed = output<void>();
  private previousFocus: HTMLElement | null = null;
  private closeElement: HTMLElement | null = null;

  @ViewChild('closeButton')
  set closeButton(button: ElementRef<HTMLElement> | undefined) {
    this.closeElement = button?.nativeElement ?? null;
    if (this.closeElement) {
      this.previousFocus =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      this.closeElement.focus();
    } else {
      this.restoreFocus();
    }
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (!this.src()) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closed.emit();
    } else if (event.key === 'Tab' && this.closeElement) {
      event.preventDefault();
      this.closeElement.focus();
    }
  }

  ngOnDestroy(): void {
    this.restoreFocus();
  }

  private restoreFocus(): void {
    if (this.previousFocus?.isConnected) this.previousFocus.focus();
    this.previousFocus = null;
  }
}
