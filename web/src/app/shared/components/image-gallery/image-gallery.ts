import {
  Component,
  computed,
  ElementRef,
  HostListener,
  input,
  signal,
  ViewChild,
} from '@angular/core';

export interface GalleryImage {
  src: string;
  alt: string;
}

@Component({
  selector: 'app-image-gallery',
  templateUrl: './image-gallery.html',
})
export class ImageGallery {
  private previousFocus: HTMLElement | null = null;
  @ViewChild('galleryClose') set galleryClose(button: ElementRef<HTMLButtonElement> | undefined) {
    button?.nativeElement.focus();
  }
  @ViewChild('galleryDialog') private galleryDialog?: ElementRef<HTMLElement>;
  @ViewChild('galleryPreview') private galleryPreview?: ElementRef<HTMLElement>;
  images = input.required<GalleryImage[]>();
  readonly currentIndex = signal(0);
  readonly isOpen = signal(false);
  readonly failedImages = signal<Set<string>>(new Set());
  readonly selectedIndex = computed(() =>
    Math.min(this.currentIndex(), Math.max(0, this.images().length - 1)),
  );
  readonly current = computed(() => this.images()[this.selectedIndex()] ?? null);

  markFailed(src: string): void {
    this.failedImages.update((images) => new Set([...images, src]));
  }

  retry(src: string): void {
    this.failedImages.update((images) => {
      const next = new Set(images);
      next.delete(src);
      return next;
    });
  }

  select(index: number): void {
    this.currentIndex.set(index);
  }

  open(index = this.selectedIndex()): void {
    this.previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.select(index);
    this.isOpen.set(true);
  }

  close(): void {
    this.isOpen.set(false);
    if (this.previousFocus?.isConnected) this.previousFocus.focus();
    if (document.activeElement !== this.previousFocus) this.galleryPreview?.nativeElement.focus();
    this.previousFocus = null;
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (!this.isOpen()) return;
    if (event.key === 'Tab' && this.galleryDialog) {
      const buttons = [
        ...this.galleryDialog.nativeElement.querySelectorAll<HTMLButtonElement>(
          'button:not(:disabled)',
        ),
      ];
      const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
      if (buttons.length && event.shiftKey && index <= 0) {
        event.preventDefault();
        buttons[buttons.length - 1].focus();
      } else if (
        buttons.length &&
        !event.shiftKey &&
        (index === buttons.length - 1 || index === -1)
      ) {
        event.preventDefault();
        buttons[0].focus();
      }
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.previous();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.next();
    }
  }

  previous(): void {
    if (this.images().length)
      this.currentIndex.set(
        (this.selectedIndex() - 1 + this.images().length) % this.images().length,
      );
  }

  next(): void {
    if (this.images().length)
      this.currentIndex.set((this.selectedIndex() + 1) % this.images().length);
  }
}
