import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { AuthService } from '../../features/auth/auth.service';
import { DogService } from '../../features/dogs/dog.service';
import { Dog } from '../../features/dogs/dog.model';
import { Dogs } from './dogs';
import { SchoolService } from '../../features/schools/school.service';

it('filters visible dogs and handles an unavailable photo', () => {
  const response = new Subject<Dog[]>();
  const all = vi.fn(() => response);
  TestBed.configureTestingModule({
    imports: [Dogs],
    providers: [
      provideRouter([]),
      { provide: DogService, useValue: { all$: all } },
      {
        provide: SchoolService,
        useValue: {
          searchNews$: () =>
            of({ items: [{ id: 12, title: 'Psie spacery', schoolName: 'Szkoła' }] }),
        },
      },
      { provide: AuthService, useValue: { currentUser: signal(null) } },
    ],
  });
  const fixture = TestBed.createComponent(Dogs);
  fixture.detectChanges();
  fixture.componentInstance.load();
  expect(all).toHaveBeenCalledTimes(1);
  response.next([
    { id: 1, name: 'Figa', breed: 'Owczarek', sex: 'Suka', images: [{ id: 10 }] },
    { id: 2, name: 'Burek', breed: 'Kundelek', sex: 'Pies', images: [] },
  ] as Dog[]);
  fixture.detectChanges();
  expect(fixture.nativeElement.querySelector('.dogs-article')?.getAttribute('href')).toBe(
    '/news/12',
  );
  fixture.nativeElement.querySelector('img').dispatchEvent(new Event('error'));
  fixture.detectChanges();
  expect(fixture.nativeElement.querySelector('img')).toBeNull();
  fixture.componentInstance.query.set('OWCZAREK');
  fixture.detectChanges();
  expect(fixture.componentInstance.filteredDogs().map((dog) => dog.name)).toEqual(['Figa']);
  expect(fixture.nativeElement.textContent).not.toContain('Burek');
  fixture.componentInstance.query.set('brak');
  fixture.detectChanges();
  expect(fixture.nativeElement.textContent).toContain('Nie znaleźliśmy psa');
  fixture.componentInstance.clearFilters();
  fixture.componentInstance.sex.set('Pies');
  fixture.detectChanges();
  expect(fixture.componentInstance.filteredDogs().map((dog) => dog.name)).toEqual(['Burek']);
  fixture.componentInstance.clearFilters();
  expect(fixture.componentInstance.filteredDogs()).toHaveLength(2);
});

it('filters by completed age and excludes unknown or future birth dates', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2030, 5, 15, 12));
  try {
    TestBed.configureTestingModule({
      imports: [Dogs],
      providers: [
        provideRouter([]),
        { provide: DogService, useValue: {} },
        { provide: SchoolService, useValue: {} },
        { provide: AuthService, useValue: { currentUser: signal(null) } },
      ],
    });
    const component = TestBed.createComponent(Dogs).componentInstance;
    component.dogs.set([
      { id: 1, name: 'Szczeniak', birthDate: '2029-06-16' },
      { id: 2, name: 'Dorosły', birthDate: '2022-06-16' },
      { id: 3, name: 'Starszy', birthDate: '2022-06-15' },
      { id: 4, name: 'Nieznany', birthDate: null },
      { id: 5, name: 'Przyszły', birthDate: '2031-01-01' },
    ] as Dog[]);
    component.age.set('under-one');
    expect(component.filteredDogs().map((dog) => dog.name)).toEqual(['Szczeniak']);
    expect(component.ageLabel('2029-06-16')).toBe('Poniżej roku');
    expect(component.ageLabel('2028-06-15')).toBe('2 lata');
    expect(component.ageLabel('2022-06-15')).toBe('8 lat');
    expect(component.ageLabel('2031-01-01')).toBeNull();
    component.age.set('one-to-seven');
    expect(component.filteredDogs().map((dog) => dog.name)).toEqual(['Dorosły']);
    component.age.set('eight-plus');
    expect(component.filteredDogs().map((dog) => dog.name)).toEqual(['Starszy']);
    component.clearFilters();
    expect(component.filteredDogs()).toHaveLength(5);
  } finally {
    vi.useRealTimers();
  }
});

it('keeps the catalog usable when article suggestions fail and allows retry', () => {
  const search = vi
    .fn()
    .mockReturnValueOnce(throwError(() => new Error('offline')))
    .mockReturnValueOnce(of({ items: [{ id: 8, title: 'Psie spacery', schoolName: 'Szkoła' }] }));
  TestBed.configureTestingModule({
    imports: [Dogs],
    providers: [
      provideRouter([]),
      { provide: DogService, useValue: { all$: () => of([{ id: 1, name: 'Figa', images: [] }]) } },
      { provide: SchoolService, useValue: { searchNews$: search } },
      { provide: AuthService, useValue: { currentUser: signal(null) } },
    ],
  });
  const fixture = TestBed.createComponent(Dogs);
  fixture.detectChanges();
  expect(fixture.nativeElement.textContent).toContain('Figa');
  const retry = fixture.nativeElement.querySelector(
    '.dogs-articles app-retry-notice button',
  ) as HTMLButtonElement;
  retry.click();
  fixture.detectChanges();
  expect(fixture.nativeElement.textContent).toContain('Psie spacery');
});
