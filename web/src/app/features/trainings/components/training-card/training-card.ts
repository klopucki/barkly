import { Component, inject, input, output, signal } from '@angular/core';
import { Training, trainingImageUrl, trainingPriceLabel } from '../../training.model';
import { Params, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { AuthService } from '../../../auth/auth.service';
import { School } from '../../../schools/school.model';
import { Icon } from '../../../../shared/components/icon/icon';

@Component({
  selector: 'app-training-card',
  imports: [DatePipe, RouterLink, Icon],
  templateUrl: './training-card.html',
  styleUrl: './training-card.css',
})
export class TrainingCard {
  protected readonly auth = inject(AuthService);
  protected readonly trainingImageUrl = trainingImageUrl;
  protected readonly trainingPriceLabel = trainingPriceLabel;
  protected readonly failedImageKey = signal<string | null>(null);

  training = input.required<Training>();
  detailParams = input<Params | null>(null);
  favorite = input(false);
  favoriteReady = input(true);
  school = input<School | null>(null);
  showManagementActions = input(false);

  deleteClicked = output<number>();
  editClicked = output<Training>();
  favoriteClicked = output<Training>();

  protected isCapacityLow(): boolean {
    const { capacity, bookedCount } = this.training();
    return capacity !== null && capacity - bookedCount > 0 && capacity - bookedCount <= 2;
  }

  protected isFull(): boolean {
    const { capacity, bookedCount } = this.training();
    return capacity !== null && capacity - bookedCount <= 0;
  }

  protected isPast(): boolean {
    return new Date(this.training().startAt) <= new Date();
  }

  protected locationMapUrl(): string {
    return `https://www.openstreetmap.org/search?query=${encodeURIComponent(this.training().locationAddress ?? '')}`;
  }

  protected capacityLabel(): string {
    const { capacity, bookedCount } = this.training();
    return capacity === null
      ? 'Bez limitu miejsc'
      : capacity - bookedCount <= 0
        ? 'Brak wolnych miejsc'
        : `Wolne miejsca: ${capacity - bookedCount} z ${capacity}`;
  }
}
