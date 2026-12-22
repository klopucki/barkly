import { inject, Injectable } from '@angular/core';
import { Training, TrainingCreatePayload } from './training.model';
import { Booking, MyTrainingBooking } from '../bookings/components/booking-form/booking.model';
import { Observable, tap } from 'rxjs';
import { NotificationService } from '../notifications/notification.service';
import { HttpClient } from '@angular/common/http';
import { PageResult } from '../../shared/page-result';

@Injectable({
  providedIn: 'root',
})
export class TrainingService {
  private readonly http = inject(HttpClient);
  private readonly notifications = inject(NotificationService);
  private readonly apiUrl = '/api/trainings';
  private readonly bookingApiUrl = '/api/booking';

  getTrainings$(): Observable<Training[]> {
    return this.http.get<Training[]>(this.apiUrl);
  }

  search$(
    query: string,
    page = 0,
    size = 20,
    favoritesOnly = false,
    favoriteSchoolsOnly = false,
    subscribedSchoolsOnly = false,
    upcomingOnly = false,
  ): Observable<PageResult<Training>> {
    return this.http.get<PageResult<Training>>('/api/query/trainings', {
      params: {
        query,
        page,
        size,
        favoritesOnly,
        favoriteSchoolsOnly,
        subscribedSchoolsOnly,
        upcomingOnly,
      },
    });
  }

  communityFeed$(page = 0, size = 6): Observable<PageResult<Training>> {
    return this.http.get<PageResult<Training>>('/api/community/trainings', {
      params: { page, size },
    });
  }

  getTrainingById$(id: number): Observable<Training> {
    return this.http.get<Training>(`${this.apiUrl}/${id}`);
  }

  addTraining$(training: TrainingCreatePayload): Observable<Training> {
    return this.http.post<Training>(this.apiUrl, training);
  }

  updateTraining$(
    id: number,
    training: TrainingCreatePayload,
    allFuture = false,
    wholeSeries = false,
  ): Observable<Training> {
    return this.http.put<Training>(`${this.apiUrl}/${id}`, training, {
      params: { allFuture, ...(wholeSeries ? { wholeSeries } : {}) },
    });
  }

  uploadTrainingImage$(trainingId: number, image: File): Observable<Training> {
    const formData = new FormData();
    formData.append('image', image);
    return this.http.put<Training>(`${this.apiUrl}/${trainingId}/image`, formData);
  }

  getBookingsForTraining$(trainingId: number): Observable<Booking[]> {
    return this.http.get<Booking[]>(`${this.apiUrl}/${trainingId}/bookings`);
  }

  getMyBookings$(): Observable<MyTrainingBooking[]> {
    return this.http.get<MyTrainingBooking[]>('/api/my/bookings');
  }

  getTrainingMessages$(trainingId: number, page = 0) {
    return this.http.get<{ id: number; message: string; createdAt: string }[]>(
      `${this.apiUrl}/${trainingId}/messages`,
      { params: { page } },
    );
  }

  createBooking$(
    trainingId: number,
    booking: Omit<Booking, 'id' | 'trainingId' | 'dogId' | 'createdAt'>,
  ): Observable<Booking> {
    return this.http
      .post<Booking>(`${this.apiUrl}/${trainingId}/bookings`, booking)
      .pipe(tap(() => this.notifications.refresh()));
  }

  quickBook$(trainingId: number, dogId: number): Observable<Booking> {
    return this.http
      .post<Booking>(`${this.apiUrl}/${trainingId}/bookings/dogs/${dogId}`, {})
      .pipe(tap(() => this.notifications.refresh()));
  }

  togglePaw$(trainingId: number): Observable<Training> {
    return this.http.put<Training>(`${this.apiUrl}/${trainingId}/paw`, {});
  }

  deleteTraining(
    id: number,
    allFuture = false,
    message = '',
    wholeSeries = false,
  ): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`, {
      params: { allFuture, ...(wholeSeries ? { wholeSeries } : {}) },
      ...(message.trim() ? { body: { message: message.trim() } } : {}),
    });
  }

  deleteBooking$(id: number) {
    return this.http
      .delete<void>(`${this.bookingApiUrl}/${id}`)
      .pipe(tap(() => this.notifications.refresh()));
  }

  deleteBookingAsManager$(id: number) {
    return this.http
      .delete<void>(`${this.bookingApiUrl}/${id}/manager`)
      .pipe(tap(() => this.notifications.refresh()));
  }

  decideBooking$(id: number, status: 'CONFIRMED' | 'DECLINED'): Observable<Booking> {
    return this.http.put<Booking>(`${this.bookingApiUrl}/${id}/decision`, { status });
  }
}
