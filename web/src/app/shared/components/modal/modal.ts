import {
  AfterViewInit,
  Component,
  ElementRef,
  HostListener,
  input,
  OnDestroy,
  output,
  ViewChild,
} from '@angular/core';

let nextModalId = 0;

@Component({
  selector: 'app-modal',
  imports: [],
  templateUrl: './modal.html',
})
export class Modal implements AfterViewInit, OnDestroy {
  title = input.required<string>();
  closeDisabled = input(false);
  wide = input(false);
  closed = output<void>();
  protected readonly titleId = `barkly-modal-title-${++nextModalId}`;
  @ViewChild('overlay') private overlay?: ElementRef<HTMLElement>;
  @ViewChild('dialog') private dialog?: ElementRef<HTMLElement>;
  private previousFocus: HTMLElement | null = null;

  ngAfterViewInit(): void {
    this.previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.dialog?.nativeElement.focus();
  }

  ngOnDestroy(): void {
    const previousFocus = this.previousFocus;
    const closingDialog = this.dialog?.nativeElement;
    queueMicrotask(() => {
      const active = document.activeElement;
      if (active && active !== document.body && !closingDialog?.contains(active)) return;

      if (previousFocus?.isConnected) {
        previousFocus.focus();
        if (document.activeElement === previousFocus) return;
      }

      const remainingDialogs = [
        ...document.querySelectorAll<HTMLElement>('[data-barkly-modal] [role="dialog"]'),
      ].filter((dialog) => dialog !== closingDialog);
      const fallback = remainingDialogs.at(-1) ?? document.getElementById('main-content');
      fallback?.focus({ preventScroll: true });
    });
  }

  @HostListener('document:keydown', ['$event'])
  protected onKeydown(event: KeyboardEvent): void {
    const modals = document.querySelectorAll('[data-barkly-modal]');
    if (
      modals.item(modals.length - 1) !== this.overlay?.nativeElement ||
      document.querySelector(
        'app-image-lightbox [role="dialog"], app-image-gallery [role="dialog"]',
      )
    )
      return;
    if (event.key === 'Escape') {
      if (!this.closeDisabled()) {
        event.preventDefault();
        this.close();
      }
      return;
    }
    if (event.key !== 'Tab' || !this.dialog) return;
    const elements = [
      ...this.dialog.nativeElement.querySelectorAll<HTMLElement>(
        'a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), summary, [contenteditable="true"], [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((element) => {
      if (element.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
      for (
        let ancestor: HTMLElement | null = element;
        ancestor;
        ancestor = ancestor.parentElement
      ) {
        const style = getComputedStyle(ancestor);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        if (ancestor === this.dialog?.nativeElement) break;
      }
      const closedDetails = element.closest('details:not([open])');
      return !closedDetails || !!closedDetails.querySelector(':scope > summary')?.contains(element);
    });
    if (!elements.length) {
      event.preventDefault();
      this.dialog.nativeElement.focus();
      return;
    }
    const index = elements.indexOf(document.activeElement as HTMLElement);
    if (event.shiftKey && index <= 0) {
      event.preventDefault();
      elements[elements.length - 1].focus();
    } else if (!event.shiftKey && (index === elements.length - 1 || index === -1)) {
      event.preventDefault();
      elements[0].focus();
    }
  }

  close(): void {
    if (!this.closeDisabled()) this.closed.emit();
  }
}
