import {
  afterNextRender,
  Component,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  output,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

export interface BookingFormValue {
  ownerName: string;
  email: string;
  dogName: string;
  notes: string;
}

@Component({
  selector: 'app-booking-form',
  imports: [ReactiveFormsModule],
  templateUrl: './booking-form.html',
})
export class BookingForm {
  bookingSubmitted = output<BookingFormValue>();
  cancelled = output<void>();
  saving = input(false);
  ownerName = input('');
  email = input('');
  initialValue = input<BookingFormValue>();

  private readonly fb = new FormBuilder();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  bookingForm = this.fb.nonNullable.group({
    ownerName: [
      '',
      [
        Validators.required,
        Validators.pattern(/\S/),
        Validators.minLength(2),
        Validators.maxLength(200),
      ],
    ],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(320)]],
    dogName: [
      '',
      [
        Validators.required,
        Validators.pattern(/\S/),
        Validators.minLength(2),
        Validators.maxLength(200),
      ],
    ],
    notes: ['', [Validators.maxLength(1000)]],
  });

  constructor() {
    effect(() => {
      const initialValue = this.initialValue();
      if (initialValue) {
        this.bookingForm.setValue(initialValue);
        this.bookingForm.markAsDirty();
        return;
      }
      const ownerName = this.bookingForm.controls.ownerName;
      const email = this.bookingForm.controls.email;
      if (ownerName.pristine && this.ownerName()) ownerName.setValue(this.ownerName());
      if (email.pristine && this.email()) email.setValue(this.email());
    });
  }

  submitBooking(): void {
    if (this.saving()) return;
    const { ownerName, email, dogName } = this.bookingForm.getRawValue();
    this.bookingForm.patchValue({
      ownerName: ownerName.trim(),
      email: email.trim(),
      dogName: dogName.trim(),
    });
    if (this.bookingForm.invalid) {
      this.bookingForm.markAllAsTouched();
      afterNextRender(
        () => this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
        { injector: this.injector },
      );
      return;
    }

    this.bookingSubmitted.emit(this.bookingForm.getRawValue());
  }

  hasError(controlName: string, errorCode: string): boolean {
    const control = this.bookingForm.get(controlName);
    return !!control && control.touched && control.hasError(errorCode);
  }

  invalid(controlName: 'ownerName' | 'email' | 'dogName' | 'notes'): boolean {
    const control = this.bookingForm.controls[controlName];
    return control.touched && control.invalid;
  }

  cancel(): void {
    this.cancelled.emit();
  }
}
