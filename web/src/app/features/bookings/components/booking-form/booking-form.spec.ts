import { ComponentFixture, TestBed } from '@angular/core/testing';

import { BookingForm } from './booking-form';

describe('BookingForm', () => {
  let component: BookingForm;
  let fixture: ComponentFixture<BookingForm>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BookingForm],
    }).compileComponents();

    fixture = TestBed.createComponent(BookingForm);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('does not submit an invalid booking', () => {
    const emit = vi.spyOn(component.bookingSubmitted, 'emit');

    component.bookingForm.setValue({
      ownerName: 'A',
      email: 'invalid',
      dogName: '',
      notes: '',
    });
    component.submitBooking();

    expect(emit).not.toHaveBeenCalled();
    expect(component.bookingForm.touched).toBe(true);
    fixture.detectChanges();
    const ownerName = fixture.nativeElement.querySelector('[formControlName="ownerName"]');
    expect(document.activeElement).toBe(ownerName);
    const email = fixture.nativeElement.querySelector(
      '[formControlName="email"]',
    ) as HTMLInputElement;
    expect(email.getAttribute('aria-invalid')).toBe('true');
    expect(email.getAttribute('aria-describedby')).toBe('booking-email-error');
    expect(fixture.nativeElement.querySelector('#booking-email-error')?.textContent).toContain(
      'poprawny adres',
    );
    component.bookingForm.controls.email.setValue('jan@example.com');
    fixture.detectChanges();
    expect(email.getAttribute('aria-invalid')).toBe('false');
    expect(email.hasAttribute('aria-describedby')).toBe(false);
  });

  it('submits a valid booking', () => {
    const emit = vi.spyOn(component.bookingSubmitted, 'emit');
    const booking = {
      ownerName: 'Jan Kowalski',
      email: 'jan@example.com',
      dogName: 'Burek',
      notes: '',
    };

    component.bookingForm.setValue(booking);
    component.submitBooking();

    expect(emit).toHaveBeenCalledWith(booking);
    expect(component.bookingForm.getRawValue()).toEqual(booking);
    fixture.componentRef.setInput('saving', true);
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('fieldset') as HTMLFieldSetElement).disabled).toBe(
      true,
    );
    component.submitBooking();
    expect(emit).toHaveBeenCalledTimes(1);
  });

  it('trims contact details before validating and submitting', () => {
    const emit = vi.spyOn(component.bookingSubmitted, 'emit');
    component.bookingForm.setValue({
      ownerName: '  A ',
      email: ' a@example.com ',
      dogName: ' Figa ',
      notes: '',
    });
    component.submitBooking();
    expect(emit).not.toHaveBeenCalled();
    expect(component.bookingForm.controls.ownerName.hasError('minlength')).toBe(true);
    component.bookingForm.controls.ownerName.setValue(' Ala ');
    component.submitBooking();
    expect(emit).toHaveBeenCalledWith({
      ownerName: 'Ala',
      email: 'a@example.com',
      dogName: 'Figa',
      notes: '',
    });
  });
});
