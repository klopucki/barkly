import { configureCardTests, Fixtures } from './testing/card-fixtures';
import { Assertions } from './testing/card-assertions';

describe('TrainingCard', () => {
  beforeEach(configureCardTests);

  it('creates the card', () => {
    const fixture = Fixtures.trainingCard();
    fixture.detectChanges();
    Assertions.created(fixture);
  });

  it('shows all price modes without an image or description', () => {
    const fixture = Fixtures.trainingCard();
    fixture.detectChanges();
    Assertions.priceToBeAgreed(fixture);

    fixture.componentRef.setInput('training', {
      ...fixture.componentInstance.training(),
      priceMode: 'PAID',
      price: 80.5,
    });
    fixture.detectChanges();
    Assertions.paidPrice(fixture);

    fixture.componentRef.setInput('training', {
      ...fixture.componentInstance.training(),
      priceMode: 'FREE',
      price: null,
    });
    fixture.detectChanges();
    Assertions.freePrice(fixture);
  });

  it('shows remaining capacity', () => {
    const fixture = Fixtures.trainingCard();
    fixture.detectChanges();
    Assertions.remainingCapacity(fixture);
  });

  it('shows the event location when one is provided', () => {
    const fixture = Fixtures.trainingCard();
    fixture.componentRef.setInput('training', {
      ...fixture.componentInstance.training(),
      locationAddress: 'Warszawa, Park Leśny',
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.training-location')?.textContent).toContain(
      'Warszawa, Park Leśny',
    );
  });

  it('hides an unavailable photo and displays a replacement image', () => {
    const fixture = Fixtures.trainingCard();
    fixture.componentRef.setInput('training', {
      ...fixture.componentInstance.training(),
      imageKey: 'first.jpg',
    });
    fixture.detectChanges();
    const image = fixture.nativeElement.querySelector('.training-image') as HTMLImageElement;
    expect(image.getAttribute('src')).toContain('first.jpg');
    image.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.training-image')).toBeNull();
    fixture.componentRef.setInput('training', {
      ...fixture.componentInstance.training(),
      imageKey: 'second.jpg',
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.training-image')?.getAttribute('src')).toContain(
      'second.jpg',
    );
  });
});
