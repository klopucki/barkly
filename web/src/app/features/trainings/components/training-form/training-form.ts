import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  OnInit,
  output,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { TrainingCreatePayload, Training } from '../../training.model';
import { LocationMap } from '../../../../shared/components/location-map/location-map';
import { Modal } from '../../../../shared/components/modal/modal';
import { AuthService } from '../../../auth/auth.service';
import { SchoolService } from '../../../schools/school.service';
import { School } from '../../../schools/school.model';
import { imageValidationError } from '../../../../shared/image-validation';

export type TrainingFormValue = TrainingCreatePayload;

export interface TrainingFormSubmission {
  training: TrainingFormValue;
  image: File | null;
}

@Component({
  selector: 'app-training-form',
  imports: [ReactiveFormsModule, LocationMap, Modal],
  templateUrl: './training-form.html',
})
export class TrainingForm implements OnInit {
  trainingSubmitted = output<TrainingFormSubmission>();
  cancelled = output<void>();
  training = input<Training | null>(null);
  schoolId = input<number | null>(null);
  initialStartAt = input<string | null>(null);
  initialTrainerName = input('');
  saving = input(false);
  saveError = input<string | null>(null);

  private readonly fb = new FormBuilder();
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly auth = inject(AuthService);
  private readonly schoolService = inject(SchoolService);
  selectedImage: File | null = null;
  imageError: string | null = null;
  schools: School[] = [];
  schoolsLoading = false;
  schoolsError = false;
  showMap = false;
  confirmNotification = false;
  repeatEnd: 'count' | 'date' = 'count';
  repeatUntil = '';
  customInterval = 1;
  customDays = new Set<number>();
  readonly weekdays = ['Pon', 'Wt', 'Śr', 'Czw', 'Pt', 'Sob', 'Nd'];

  form = this.fb.nonNullable.group({
    notifySchool: [true],
    locationAddress: ['', Validators.maxLength(500)],
    latitude: [null as number | null],
    longitude: [null as number | null],
    schoolId: [0, [Validators.required, Validators.min(1)]],
    title: [
      '',
      [
        Validators.required,
        Validators.pattern(/\S/),
        Validators.minLength(3),
        Validators.maxLength(200),
      ],
    ],
    trainerName: [
      '',
      [
        Validators.required,
        Validators.pattern(/\S/),
        Validators.minLength(2),
        Validators.maxLength(200),
      ],
    ],
    startAt: ['', [Validators.required, futureDateValidator]],
    durationMinutes: [
      60 as number | null,
      [Validators.min(5), Validators.max(1440), Validators.pattern(/^\d+$/)],
    ],
    capacity: [null as number | null, [Validators.min(1), Validators.pattern(/^\d+$/)]],
    repeatEveryWeeks: [0],
    repeatCount: [4],
    description: ['', Validators.maxLength(2000)],
    eventKind: ['TRAINING' as const],
    priceMode: ['TO_BE_AGREED' as 'PAID' | 'FREE' | 'TO_BE_AGREED'],
    price: [null as number | null],
  });

  ngOnInit(): void {
    this.form.controls.repeatEveryWeeks.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((interval) => this.updateRepeatCountValidators(interval));
    this.updateRepeatCountValidators(this.form.controls.repeatEveryWeeks.value);
    this.loadSchools();
    const training = this.training();
    if (training) {
      if (training.bookedCount > 1) {
        this.form.controls.capacity.addValidators(Validators.min(training.bookedCount));
        this.form.controls.capacity.updateValueAndValidity({ emitEvent: false });
      }
      this.form.patchValue({
        notifySchool: false,
        schoolId: training.schoolId,
        title: training.title,
        trainerName: training.trainerName,
        startAt: training.startAt.slice(0, 16),
        durationMinutes: training.durationMinutes ?? null,
        capacity: training.capacity,
        description: training.description ?? '',
        priceMode: training.priceMode ?? 'TO_BE_AGREED',
        price: training.price ?? null,
        locationAddress: training.locationAddress ?? '',
        latitude: training.latitude ?? null,
        longitude: training.longitude ?? null,
      });
    } else {
      this.form.controls.durationMinutes.addValidators(Validators.required);
      this.form.controls.durationMinutes.updateValueAndValidity({ emitEvent: false });
      if (this.initialStartAt()) this.form.controls.startAt.setValue(this.initialStartAt()!);
      this.form.controls.trainerName.setValue(
        this.initialTrainerName() || this.auth.currentUser()?.displayName || '',
      );
      if (this.schoolId() !== null) this.form.controls.schoolId.setValue(this.schoolId()!);
    }
    this.priceModeChanged();
  }

  loadSchools(): void {
    this.schoolsLoading = true;
    this.schoolsError = false;
    this.schoolService.mine$().subscribe({
      next: (schools) => {
        this.schoolsLoading = false;
        this.schools = schools;
        const fixedSchoolId = this.schoolId();
        if (!this.training() && fixedSchoolId !== null) {
          this.form.controls.schoolId.setValue(fixedSchoolId);
        } else if (!this.training() && schools.length === 1) {
          this.form.controls.schoolId.setValue(schools[0].id);
        }
      },
      error: () => {
        this.schoolsLoading = false;
        this.schoolsError = true;
      },
    });
  }

  priceModeChanged(): void {
    const price = this.form.controls.price;
    if (this.form.controls.priceMode.value === 'PAID') {
      price.setValidators([
        Validators.required,
        Validators.min(0.01),
        Validators.max(99999999.99),
        Validators.pattern(/^\d+(\.\d{1,2})?$/),
      ]);
    } else {
      price.clearValidators();
      price.setValue(null);
    }
    price.updateValueAndValidity();
  }

  private updateRepeatCountValidators(intervalWeeks: number): void {
    const repeatCount = this.form.controls.repeatCount;
    if (intervalWeeks !== 0 && this.repeatEnd === 'count') {
      repeatCount.setValidators([
        Validators.min(2),
        Validators.max(52),
        Validators.pattern(/^\d+$/),
      ]);
    } else {
      repeatCount.clearValidators();
    }
    repeatCount.updateValueAndValidity({ emitEvent: false });
  }

  changeRepeatEnd(value: 'count' | 'date'): void {
    this.repeatEnd = value;
    this.updateRepeatCountValidators(this.form.controls.repeatEveryWeeks.value);
  }

  toggleWeekday(day: number): void {
    if (this.customDays.has(day)) this.customDays.delete(day);
    else this.customDays.add(day);
  }

  get recurrenceDates(): string[] {
    const { startAt, repeatEveryWeeks: mode, repeatCount } = this.form.getRawValue();
    if (!startAt || mode === 0) return [];
    const start = new Date(startAt);
    if (!Number.isFinite(start.getTime())) return [];
    const interval = mode === -3 ? this.customInterval : 1;
    if (!Number.isInteger(interval) || interval < 1 || interval > 52) return [];
    const count = this.repeatEnd === 'count' ? repeatCount : 53;
    if (!Number.isInteger(count) || count < 2 || count > 53) return [];
    const end = this.repeatEnd === 'date' ? this.repeatUntil : '9999-12-31';
    if (!end) return [];
    const selected = this.customDays.size ? this.customDays : new Set([(start.getDay() + 6) % 7]);
    const dates: string[] = [];
    for (let step = 1; dates.length < count - 1 && step <= 52 * 7 * 53; step++) {
      const next = new Date(start);
      if (mode === -2) {
        next.setDate(1);
        next.setMonth(start.getMonth() + step);
        const last = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
        next.setDate(Math.min(start.getDate(), last));
      } else {
        next.setDate(start.getDate() + step * (mode > 0 ? mode * 7 : 1));
      }
      const date = localDateTime(next).slice(0, 10);
      if (date > end) break;
      if (mode === -3) {
        const elapsedDays = step + ((start.getDay() + 6) % 7);
        if (Math.floor(elapsedDays / 7) % interval !== 0 || !selected.has((next.getDay() + 6) % 7))
          continue;
      }
      dates.push(date + startAt.slice(10));
    }
    return dates;
  }

  get endTimeLabel(): string {
    const { startAt, durationMinutes } = this.form.getRawValue();
    if (!startAt || !durationMinutes) return '';
    const end = new Date(new Date(startAt).getTime() + durationMinutes * 60000);
    if (!Number.isFinite(end.getTime())) return '';
    const formatted = localDateTime(end);
    return formatted.slice(0, 10) === startAt.slice(0, 10)
      ? formatted.slice(11)
      : formatted.replace('T', ' ');
  }

  get recurrenceInvalid(): boolean {
    if (this.editing || this.form.controls.repeatEveryWeeks.value === 0) return false;
    const count = this.recurrenceDates.length;
    return count < 1 || count > 51;
  }

  get editing(): boolean {
    return this.training() !== null;
  }

  submit(): void {
    if (this.saving()) return;
    if (this.form.invalid || this.imageError || this.recurrenceInvalid) {
      this.form.markAllAsTouched();
      afterNextRender(
        () =>
          this.host.nativeElement
            .querySelector<HTMLElement>('[formControlName].ng-invalid')
            ?.focus(),
        { injector: this.injector },
      );
      return;
    }

    if (!this.editing && this.form.controls.notifySchool.value) {
      this.confirmNotification = true;
      return;
    }
    this.emitTraining();
  }

  emitTraining(): void {
    if (this.saving() || this.form.invalid || this.recurrenceInvalid) return;
    this.confirmNotification = false;
    const value = this.form.getRawValue();
    const explicitDates =
      !this.editing && (value.repeatEveryWeeks < 0 || this.repeatEnd === 'date')
        ? this.recurrenceDates
        : [];
    this.trainingSubmitted.emit({
      training: {
        ...value,
        repeatEveryWeeks: this.editing || explicitDates.length ? 0 : value.repeatEveryWeeks,
        repeatCount:
          this.editing || explicitDates.length || value.repeatEveryWeeks === 0
            ? 1
            : value.repeatCount,
        ...(explicitDates.length ? { additionalStarts: explicitDates } : {}),
      },
      image: this.selectedImage,
    });
  }

  selectLocation(point: { latitude: number; longitude: number }): void {
    this.form.patchValue(point);
  }

  clearLocation(): void {
    this.form.patchValue({ latitude: null, longitude: null });
    this.showMap = false;
  }

  cancel(): void {
    this.cancelled.emit();
  }

  hasError(controlName: string, errorCode: string): boolean {
    const control = this.form.get(controlName);
    return !!control && control.touched && control.hasError(errorCode);
  }

  selectImage(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (!file) return;
    const invalid = imageValidationError(file);
    if (invalid) {
      this.selectedImage = null;
      this.imageError = invalid;
      input.value = '';
      return;
    }
    this.selectedImage = file;
    this.imageError = null;
  }
}

function futureDateValidator(control: AbstractControl<string>): ValidationErrors | null {
  if (!control.value) {
    return null;
  }

  const date = new Date(control.value);
  return Number.isNaN(date.getTime()) || date.getTime() <= Date.now() ? { futureDate: true } : null;
}

function localDateTime(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
