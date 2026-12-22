import { TestBed } from '@angular/core/testing';
import { ImageLightbox } from './image-lightbox';

describe('ImageLightbox', () => {
  it('shows an image and closes on Escape', () => {
    const fixture = TestBed.createComponent(ImageLightbox);
    fixture.componentRef.setInput('src', '/api/training-images/photo.jpg');
    fixture.componentRef.setInput('alt', 'Szkoła');
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('img').getAttribute('src')).toBe(
      '/api/training-images/photo.jpg',
    );
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closed).toHaveBeenCalledOnce();
  });

  it('keeps focus in the lightbox and restores it when closed', () => {
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();
    const fixture = TestBed.createComponent(ImageLightbox);
    document.body.appendChild(fixture.nativeElement);
    try {
      fixture.componentRef.setInput('src', '/api/training-images/photo.jpg');
      fixture.detectChanges();
      const close = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
      expect(document.activeElement).toBe(close);
      const tab = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true });
      document.dispatchEvent(tab);
      expect(tab.defaultPrevented).toBe(true);
      fixture.componentRef.setInput('src', null);
      fixture.detectChanges();
      expect(document.activeElement).toBe(trigger);
    } finally {
      fixture.destroy();
      fixture.nativeElement.remove();
      trigger.remove();
    }
  });
});
