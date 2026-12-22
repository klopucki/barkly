import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { AuthService } from '../../features/auth/auth.service';
import { SchoolService } from '../../features/schools/school.service';
import { TrainingService } from '../../features/trainings/training.service';
import { FavoritesService } from '../../shared/favorites.service';
import { Trainings } from './trainings';

it('opens the training form when the add shortcut is used on the current page', () => {
  const params = new BehaviorSubject(convertToParamMap({}));
  TestBed.configureTestingModule({
    imports: [Trainings],
    providers: [
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { queryParamMap: params } },
      { provide: AuthService, useValue: { currentUser: signal({ id: 1, role: 'USER' }) } },
      {
        provide: SchoolService,
        useValue: { mine$: () => of([{ id: 1, name: 'Szkoła' }]), all$: () => of([]) },
      },
      {
        provide: TrainingService,
        useValue: { search$: () => of({ items: [], page: 0, totalPages: 0 }) },
      },
      { provide: FavoritesService, useValue: { loaded: () => false, has: () => false } },
    ],
  });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(Trainings);
  fixture.detectChanges();
  params.next(convertToParamMap({ new: '1', schoolId: '1' }));
  fixture.detectChanges();
  expect(fixture.componentInstance.isAddTrainingOpen()).toBe(true);
  expect(fixture.componentInstance.selectedSchoolForNewTraining()).toBe(1);
  expect(navigate).toHaveBeenCalled();
});
