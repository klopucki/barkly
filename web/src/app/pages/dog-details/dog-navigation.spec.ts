import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { Dog } from '../../features/dogs/dog.model';
import { DogService } from '../../features/dogs/dog.service';
import { DogDetails } from './dog-details';
import { AuthService } from '../../features/auth/auth.service';
import { signal } from '@angular/core';

it('shows the dog selected by the current route even when an earlier request finishes late', () => {
  const params = new BehaviorSubject(convertToParamMap({ id: '1' }));
  const first = new Subject<Dog>();
  const second = new Subject<Dog>();
  TestBed.configureTestingModule({
    providers: [
      { provide: ActivatedRoute, useValue: { paramMap: params } },
      { provide: AuthService, useValue: { currentUser: signal(null) } },
      { provide: DogService, useValue: { one$: (id: number) => (id === 1 ? first : second) } },
    ],
  });
  const page = TestBed.runInInjectionContext(() => new DogDetails());
  page.ngOnInit();
  params.next(convertToParamMap({ id: '2' }));
  second.next({ id: 2, name: 'Luna', images: [] } as unknown as Dog);
  first.next({ id: 1, name: 'Azor', images: [] } as unknown as Dog);
  expect(page.dog()?.name).toBe('Luna');
});

it('retries a failed profile request without leaving the page', () => {
  const params = new BehaviorSubject(convertToParamMap({ id: '1' }));
  const request = vi
    .fn()
    .mockReturnValueOnce(throwError(() => ({ status: 500 })))
    .mockReturnValueOnce(of({ id: 1, name: 'Figa', images: [] } as unknown as Dog));
  TestBed.configureTestingModule({
    providers: [
      { provide: ActivatedRoute, useValue: { paramMap: params } },
      { provide: AuthService, useValue: { currentUser: signal(null) } },
      { provide: DogService, useValue: { one$: request } },
    ],
  });
  const page = TestBed.runInInjectionContext(() => new DogDetails());
  page.ngOnInit();
  expect(page.canRetry()).toBe(true);
  page.retry();
  expect(page.dog()?.name).toBe('Figa');
  expect(page.error()).toBe('');
});

it('loads only the selected dog stories and hides them after sign out', () => {
  const params = new BehaviorSubject(convertToParamMap({ id: '1' }));
  const user = signal<{ id: number } | null>({ id: 1 });
  const posts = vi.fn(() =>
    of([
      {
        id: 7,
        content: 'Spacer z Figą',
        ownerDisplayName: 'Ala',
        publishedAt: '2030-01-01',
        commentCount: 0,
      },
    ]),
  );
  TestBed.configureTestingModule({
    imports: [DogDetails],
    providers: [
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { paramMap: params } },
      { provide: AuthService, useValue: { currentUser: user } },
      {
        provide: DogService,
        useValue: {
          one$: (id: number) => of({ id, name: 'Figa', images: [] }),
          posts$: posts,
          mine$: () => of([]),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(DogDetails);
  fixture.detectChanges();
  expect(posts).toHaveBeenCalledWith(1);
  expect(fixture.nativeElement.textContent).toContain('Spacer z Figą');
  user.set(null);
  fixture.detectChanges();
  expect(fixture.nativeElement.textContent).not.toContain('Spacer z Figą');
});

it('offers profile management to an invited co-guardian', () => {
  TestBed.configureTestingModule({
    imports: [DogDetails],
    providers: [
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '1' })) } },
      { provide: AuthService, useValue: { currentUser: signal({ id: 2 }) } },
      {
        provide: DogService,
        useValue: {
          one$: () => of({ id: 1, name: 'Figa', owner: false, images: [] }),
          mine$: () => of([{ id: 1 }]),
          posts$: () => of([]),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(DogDetails);
  fixture.detectChanges();
  expect(fixture.nativeElement.textContent).toContain('Zarządzaj profilem');
});
