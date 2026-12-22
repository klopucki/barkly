import { TestBed } from '@angular/core/testing';
import { ImageGallery } from './image-gallery';

describe('ImageGallery', () => {
  it('shows an explicit message when an image cannot be loaded', () => {
    const fixture = TestBed.createComponent(ImageGallery);
    fixture.componentRef.setInput('images', [{ src: '/missing.jpg', alt: 'Pies' }]);
    fixture.detectChanges();
    fixture.nativeElement.querySelector('img').dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nie udało się wyświetlić zdjęcia');
    expect(fixture.nativeElement.querySelector('button').disabled).toBe(true);
  });
  it('keeps the last remaining photo visible after the selected photo is removed', () => {
    const fixture = TestBed.createComponent(ImageGallery);
    fixture.componentRef.setInput('images', [
      { src: '/one.jpg', alt: 'One' },
      { src: '/two.jpg', alt: 'Two' },
    ]);
    fixture.detectChanges();
    fixture.componentInstance.select(1);
    fixture.detectChanges();
    expect(fixture.componentInstance.current()?.src).toBe('/two.jpg');
    fixture.componentRef.setInput('images', [{ src: '/one.jpg', alt: 'One' }]);
    fixture.detectChanges();
    expect(fixture.componentInstance.current()?.src).toBe('/one.jpg');
    expect(fixture.componentInstance.selectedIndex()).toBe(0);
  });

  it('labels thumbnails and offers a retry for an unavailable image', () => {
    const fixture = TestBed.createComponent(ImageGallery);
    fixture.componentRef.setInput('images', [
      { src: '/one.jpg', alt: 'One' },
      { src: '/two.jpg', alt: 'Two' },
    ]);
    fixture.detectChanges();
    const second = fixture.nativeElement.querySelector(
      '[aria-label="Pokaż zdjęcie 2 z 2"]',
    ) as HTMLButtonElement;
    second.querySelector('img')!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(second.textContent).toContain('Brak zdjęcia');
    second.click();
    fixture.detectChanges();
    expect(second.getAttribute('aria-pressed')).toBe('true');
    expect(fixture.nativeElement.textContent).toContain('Spróbuj ponownie');
  });

  it('navigates and closes an enlarged gallery with the keyboard', () => {
    const fixture = TestBed.createComponent(ImageGallery);
    fixture.componentRef.setInput('images', [
      { src: '/one.jpg', alt: 'One' },
      { src: '/two.jpg', alt: 'Two' },
    ]);
    fixture.detectChanges();
    fixture.componentInstance.open();
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(fixture.componentInstance.current()?.src).toBe('/two.jpg');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    expect(fixture.componentInstance.current()?.src).toBe('/one.jpg');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(fixture.componentInstance.isOpen()).toBe(false);
  });

  it('can retry an image that fails in the enlarged gallery', () => {
    const fixture = TestBed.createComponent(ImageGallery);
    fixture.componentRef.setInput('images', [{ src: '/dog.jpg', alt: 'Pies' }]);
    fixture.detectChanges();
    fixture.componentInstance.open();
    fixture.detectChanges();
    fixture.nativeElement.querySelector('[role="dialog"] img').dispatchEvent(new Event('error'));
    fixture.detectChanges();
    const retry = fixture.nativeElement.querySelector(
      '[role="dialog"] [role="alert"] button',
    ) as HTMLButtonElement;
    expect(retry).toBeTruthy();
    retry.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="dialog"] img')).toBeTruthy();
  });

  it('keeps focus in the enlarged gallery and restores it on close', () => {
    const fixture = TestBed.createComponent(ImageGallery);
    fixture.componentRef.setInput('images', [
      { src: '/one.jpg', alt: 'One' },
      { src: '/two.jpg', alt: 'Two' },
    ]);
    fixture.detectChanges();
    const opener = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    opener.focus();
    opener.click();
    fixture.detectChanges();
    const close = fixture.nativeElement.querySelector('[aria-label="Zamknij galerię"]');
    expect(document.activeElement).toBe(close);
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, cancelable: true }),
    );
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Następne zdjęcie');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(document.activeElement).toBe(opener);
  });
});
