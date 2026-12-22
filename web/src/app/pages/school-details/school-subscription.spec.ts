import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../features/auth/auth.service';
import { School } from '../../features/schools/school.model';
import { FavoritesService } from '../../shared/favorites.service';
import { SchoolDetails } from './school-details';

it('does not apply the previous school’s subscription status to the current school', () => {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      {
        provide: ActivatedRoute,
        useValue: {
          queryParamMap: of(convertToParamMap({})),
          snapshot: { paramMap: convertToParamMap({}) },
        },
      },
      { provide: AuthService, useValue: { currentUser: signal({ id: 1 }) } },
      { provide: FavoritesService, useValue: {} },
    ],
  });
  const page = TestBed.runInInjectionContext(() => new SchoolDetails());
  const http = TestBed.inject(HttpTestingController);
  page.school.set({ id: 1 } as School);
  page.loadSubscription();
  const first = http.expectOne('/api/my/school-subscriptions/1');
  page.school.set({ id: 2 } as School);
  page.subscriptionLoading.set(false);
  page.loadSubscription();
  http.expectOne('/api/my/school-subscriptions/2').flush(true);
  first.flush(false);
  expect(page.subscribed()).toBe(true);
  expect(page.subscriptionResolved()).toBe(true);
  http.verify();
});

it('allows retrying a failed management check before opening the article editor', () => {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      {
        provide: ActivatedRoute,
        useValue: {
          queryParamMap: of(convertToParamMap({ newArticle: '1' })),
          snapshot: { paramMap: convertToParamMap({ slug: 'first' }) },
        },
      },
      { provide: AuthService, useValue: { currentUser: signal({ id: 1 }) } },
      { provide: FavoritesService, useValue: {} },
    ],
  });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const page = TestBed.runInInjectionContext(() => new SchoolDetails());
  const http = TestBed.inject(HttpTestingController);
  page.school.set({ id: 1, slug: 'first' } as School);
  TestBed.tick();
  http.expectOne('/api/my/school-subscriptions/1').flush(false);
  http.expectOne('/api/my/schools').flush({}, { status: 500, statusText: 'Server Error' });
  TestBed.tick();
  expect(page.managementError()).toBe(true);
  expect(page.showArticleDialog).toBe(false);
  expect(navigate).not.toHaveBeenCalled();
  page.retryManagement();
  TestBed.tick();
  http.expectOne('/api/my/schools').flush([{ id: 1 }]);
  http.expectOne('/api/my/schools/1/news').flush([]);
  http.expectOne((request) => request.url === '/api/schools/1/messages').flush([]);
  TestBed.tick();
  expect(page.showArticleDialog).toBe(true);
  expect(navigate).toHaveBeenCalled();
  http.verify();
});
