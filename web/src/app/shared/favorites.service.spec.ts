import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../features/auth/auth.service';
import { FavoritesService } from './favorites.service';

describe('FavoritesService', () => {
  it('can retry loading favorites after a connection failure', () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { currentUser: signal({ id: 1 }) } },
      ],
    });
    const service = TestBed.inject(FavoritesService);
    const http = TestBed.inject(HttpTestingController);
    TestBed.flushEffects();
    http.expectOne('/api/favorites').flush({}, { status: 500, statusText: 'Error' });
    service.retry();
    service.retry();
    http.expectOne('/api/favorites').flush([{ type: 'article', id: 7 }]);
    expect(service.has('article', 7)).toBe(true);
    expect(service.loaded()).toBe(true);
    expect(service.error()).toBe('');
    http.verify();
  });
  it('does not send conflicting changes while a favorite is being saved', () => {
    const currentUser = signal({ id: 1 });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { currentUser } },
      ],
    });
    const service = TestBed.inject(FavoritesService);
    const http = TestBed.inject(HttpTestingController);
    TestBed.flushEffects();
    expect(service.loaded()).toBe(false);
    http.expectOne('/api/favorites').flush([]);
    expect(service.loaded()).toBe(true);
    service.toggle('school', 7);
    service.toggle('school', 7);
    http.expectOne('/api/favorites/school/7').flush({});
    expect(service.has('school', 7)).toBe(true);
    http.verify();
  });
  it('restores the previous state and reports a failed save', () => {
    const currentUser = signal({ id: 1 });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { currentUser } },
      ],
    });
    const service = TestBed.inject(FavoritesService);
    const http = TestBed.inject(HttpTestingController);
    TestBed.flushEffects();
    http.expectOne('/api/favorites').flush([]);
    service.toggle('school', 7);
    expect(service.has('school', 7)).toBe(true);
    http.expectOne('/api/favorites/school/7').flush({}, { status: 500, statusText: 'Error' });
    expect(service.has('school', 7)).toBe(false);
    expect(service.error()).toContain('Nie udało się zmienić ulubionych');
    http.verify();
  });
});
