import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NotificationService } from '../notifications/notification.service';
import { TrainingCreatePayload } from './training.model';
import { TrainingService } from './training.service';

describe('TrainingService recurring schedule requests', () => {
  let service: TrainingService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: NotificationService, useValue: { refresh: vi.fn() } },
      ],
    });
    service = TestBed.inject(TrainingService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('creates a recurring series with its selected interval and count', () => {
    const payload = {
      schoolId: 3,
      title: 'Trening cykliczny',
      repeatEveryWeeks: 2,
      repeatCount: 6,
    } as TrainingCreatePayload;
    service.addTraining$(payload).subscribe();

    const request = http.expectOne('/api/trainings');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(payload);
    request.flush({ id: 8 });
  });

  it('updates all future occurrences only when that scope is selected', () => {
    const payload = { schoolId: 3, title: 'Trening po zmianie' } as TrainingCreatePayload;
    service.updateTraining$(8, payload, true).subscribe();

    const request = http.expectOne(
      (candidate) =>
        candidate.url === '/api/trainings/8' && candidate.params.get('allFuture') === 'true',
    );
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual(payload);
    request.flush({ id: 8 });
  });

  it('keeps cancellation scoped to one occurrence by default', () => {
    service.deleteTraining(8).subscribe();

    const request = http.expectOne(
      (candidate) =>
        candidate.url === '/api/trainings/8' && candidate.params.get('allFuture') === 'false',
    );
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
  });
});
