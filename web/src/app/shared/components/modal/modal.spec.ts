import { TestBed } from '@angular/core/testing';
import { Modal } from './modal';

describe('Modal', () => {
  it('names the dialog and closes only the topmost modal with Escape', async () => {
    await TestBed.configureTestingModule({ imports: [Modal] }).compileComponents();
    const first = TestBed.createComponent(Modal);
    first.componentRef.setInput('title', 'Pierwsze okno');
    first.detectChanges();
    const second = TestBed.createComponent(Modal);
    second.componentRef.setInput('title', 'Drugie okno');
    second.detectChanges();
    const closeFirst = vi.fn();
    const closeSecond = vi.fn();
    first.componentInstance.closed.subscribe(closeFirst);
    second.componentInstance.closed.subscribe(closeSecond);
    const dialog = second.nativeElement.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.getElementById(dialog.getAttribute('aria-labelledby')!)?.textContent).toContain(
      'Drugie okno',
    );
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closeFirst).not.toHaveBeenCalled();
    expect(closeSecond).toHaveBeenCalledOnce();
  });

  it('does not close when saving blocks dismissal', async () => {
    await TestBed.configureTestingModule({ imports: [Modal] }).compileComponents();
    const fixture = TestBed.createComponent(Modal);
    fixture.componentRef.setInput('title', 'Zapisywanie');
    fixture.componentRef.setInput('closeDisabled', true);
    fixture.detectChanges();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect((fixture.nativeElement.querySelector('button') as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(closed).not.toHaveBeenCalled();
  });

  it('restores focus to the button that opened the dialog', async () => {
    const opener = document.body.appendChild(document.createElement('button'));
    try {
      opener.focus();
      const fixture = TestBed.createComponent(Modal);
      fixture.componentRef.setInput('title', 'Formularz');
      fixture.detectChanges();
      fixture.destroy();
      await Promise.resolve();
      expect(document.activeElement).toBe(opener);
    } finally {
      opener.remove();
    }
  });

  it('returns focus to the main area when the opening button was removed', async () => {
    const main = document.body.appendChild(document.createElement('main'));
    main.id = 'main-content';
    main.tabIndex = -1;
    const opener = main.appendChild(document.createElement('button'));
    try {
      opener.focus();
      const fixture = TestBed.createComponent(Modal);
      fixture.componentRef.setInput('title', 'Usuń');
      fixture.detectChanges();
      fixture.destroy();
      opener.remove();
      await Promise.resolve();
      expect(document.activeElement).toBe(main);
    } finally {
      main.remove();
    }
  });

  it('keeps keyboard focus inside the open dialog', async () => {
    await TestBed.configureTestingModule({ imports: [Modal] }).compileComponents();
    const fixture = TestBed.createComponent(Modal);
    fixture.componentRef.setInput('title', 'Formularz');
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector('[role="dialog"]') as HTMLElement;
    const close = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    dialog.focus();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', cancelable: true }));
    expect(document.activeElement).toBe(close);
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, cancelable: true }),
    );
    expect(document.activeElement).toBe(close);
  });

  it('skips controls inside a visually hidden section when wrapping focus', async () => {
    await TestBed.configureTestingModule({ imports: [Modal] }).compileComponents();
    const fixture = TestBed.createComponent(Modal);
    fixture.componentRef.setInput('title', 'Formularz');
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector('[role="dialog"]') as HTMLElement;
    const close = dialog.querySelector('button') as HTMLButtonElement;
    const hiddenSection = document.createElement('div');
    hiddenSection.style.display = 'none';
    hiddenSection.innerHTML = '<button>Ukryty przycisk</button>';
    dialog.append(hiddenSection);
    close.focus();
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, cancelable: true }),
    );
    expect(document.activeElement).toBe(close);
  });
});
