import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { DogService } from '../../features/dogs/dog.service';
import { Dog } from '../../features/dogs/dog.model';
import { MyDogs } from './my-dogs';
import { SchoolService } from '../../features/schools/school.service';

describe('MyDogs', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: SchoolService, useValue: { searchNews$: () => of({ items: [] }) } }],
    });
  });
  it('shows real articles and can retry when the advice request fails', async () => {
    const request = new Subject<any>();
    const search = vi
      .fn()
      .mockReturnValueOnce(request)
      .mockReturnValueOnce(
        of({
          items: [{ id: 8, title: 'Spokojny spacer', schoolName: 'Psia szkoła', content: '' }],
        }),
      );
    TestBed.overrideProvider(SchoolService, { useValue: { searchNews$: search } });
    await TestBed.configureTestingModule({
      imports: [MyDogs],
      providers: [provideRouter([]), { provide: DogService, useValue: { mine$: () => of([]) } }],
    }).compileComponents();
    const fixture = TestBed.createComponent(MyDogs);
    fixture.detectChanges();
    request.error(new Error('offline'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.my-dogs-advice [role="alert"]')).toBeTruthy();
    (fixture.nativeElement.querySelector('.my-dogs-advice button') as HTMLButtonElement).click();
    fixture.detectChanges();
    const article = fixture.nativeElement.querySelector('.my-dogs-advice-card');
    expect(article.textContent).toContain('Spokojny spacer');
    expect(article.getAttribute('href')).toBe('/news/8');
  });
  it('keeps the newest dog list when refresh requests overlap', () => {
    const first = new Subject<Dog[]>();
    const second = new Subject<Dog[]>();
    const mine = vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second);
    TestBed.configureTestingModule({
      imports: [MyDogs],
      providers: [provideRouter([]), { provide: DogService, useValue: { mine$: mine } }],
    });
    const component = TestBed.createComponent(MyDogs).componentInstance;
    component.refresh();
    component.refresh();
    second.next([{ id: 2, name: 'Figa' } as Dog]);
    first.next([{ id: 1, name: 'Stare dane' } as Dog]);
    expect(component.dogs().map((dog) => dog.name)).toEqual(['Figa']);
    expect(component.loading()).toBe(false);
  });
  it('prevents duplicate submissions and shows a save error inside the form', async () => {
    const save = new Subject<never>();
    const create = vi.fn(() => save.asObservable());
    await TestBed.configureTestingModule({
      imports: [MyDogs],
      providers: [
        provideRouter([]),
        { provide: DogService, useValue: { mine$: () => of([]), create$: create } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(MyDogs);
    fixture.detectChanges();
    fixture.componentInstance.add();
    fixture.componentInstance.set('name', 'Luna');
    fixture.componentInstance.save();
    fixture.componentInstance.save();
    expect(create).toHaveBeenCalledTimes(1);
    save.error({ error: { message: 'Nie udało się zapisać psa.' } });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-modal [role="alert"]')?.textContent).toContain(
      'Nie udało się zapisać psa.',
    );
  });

  it('returns to the selected training after adding a dog for a booking', () => {
    TestBed.configureTestingModule({
      imports: [MyDogs],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(convertToParamMap({ new: '1', returnUrl: '/trainings/42' })),
          },
        },
        { provide: DogService, useValue: { create$: () => of({}), mine$: () => of([]) } },
      ],
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(MyDogs);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.set('name', 'Luna');
    component.save();
    expect(navigate).toHaveBeenCalledWith('/trainings/42');
  });

  it('does not redirect to an external address after adding a dog', () => {
    TestBed.configureTestingModule({
      imports: [MyDogs],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(convertToParamMap({ new: '1', returnUrl: '//outside.example' })),
          },
        },
        { provide: DogService, useValue: { create$: () => of({}), mine$: () => of([]) } },
      ],
    });
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(MyDogs);
    fixture.detectChanges();
    fixture.componentInstance.set('name', 'Luna');
    fixture.componentInstance.save();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('lets the user retry a profile photo that failed to load', async () => {
    await TestBed.configureTestingModule({
      imports: [MyDogs],
      providers: [
        provideRouter([]),
        {
          provide: DogService,
          useValue: {
            mine$: () =>
              of([{ id: 1, name: 'Luna', breed: '', visibility: 'PUBLIC', images: [{ id: 7 }] }]),
          },
        },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(MyDogs);
    fixture.detectChanges();
    const image = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    expect(image.getAttribute('src')).toBe('/api/dog-images/7');
    image.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    const retry = [...fixture.nativeElement.querySelectorAll('button')].find((button: any) =>
      button.textContent.includes('Nie udało się wczytać zdjęcia'),
    ) as HTMLButtonElement;
    expect(retry).toBeTruthy();
    retry.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('img')?.getAttribute('src')).toBe(
      '/api/dog-images/7',
    );
  });

  it('opens the add form when the shortcut is selected on the current page', async () => {
    const params = new BehaviorSubject(convertToParamMap({}));
    await TestBed.configureTestingModule({
      imports: [MyDogs],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { queryParamMap: params } },
        { provide: DogService, useValue: { mine$: () => of([]) } },
      ],
    }).compileComponents();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(MyDogs);
    fixture.detectChanges();
    params.next(convertToParamMap({ new: '1' }));
    fixture.detectChanges();
    expect(fixture.componentInstance.isFormOpen()).toBe(true);
    expect(navigate).toHaveBeenCalled();
  });

  it('opens the requested dog only after the accessible profiles load', async () => {
    const params = new BehaviorSubject(convertToParamMap({ edit: '2' }));
    const dogs = new Subject<Dog[]>();
    await TestBed.configureTestingModule({
      imports: [MyDogs],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { queryParamMap: params } },
        { provide: DogService, useValue: { mine$: () => dogs } },
      ],
    }).compileComponents();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(MyDogs);
    fixture.detectChanges();
    expect(fixture.componentInstance.isFormOpen()).toBe(false);
    dogs.next([
      {
        id: 2,
        name: 'Figa',
        images: [],
        visibility: 'MEMBERS',
        breed: null,
        birthDate: null,
        sex: null,
        description: '',
        owner: false,
      },
    ]);
    fixture.detectChanges();
    expect(fixture.componentInstance.editing()?.id).toBe(2);
    expect(fixture.componentInstance.form().name).toBe('Figa');
    expect(navigate).toHaveBeenCalled();
  });

  it('prevents duplicate uploads for one dog and reports a failure', async () => {
    const pending = new Subject<any>();
    const upload = vi.fn(() => pending);
    await TestBed.configureTestingModule({
      imports: [MyDogs],
      providers: [
        provideRouter([]),
        { provide: DogService, useValue: { mine$: () => of([]), uploadImage$: upload } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(MyDogs);
    fixture.detectChanges();
    const dog = { id: 1, name: 'Luna', visibility: 'PUBLIC' } as unknown as Dog;
    const input = document.createElement('input');
    Object.defineProperty(input, 'files', {
      value: [new File(['x'], 'dog.png', { type: 'image/png' })],
    });
    fixture.componentInstance.upload({ target: input } as unknown as Event, dog);
    fixture.componentInstance.upload({ target: input } as unknown as Event, dog);
    expect(upload).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.uploadingDogIds().has(dog.id)).toBe(true);
    pending.error({ error: { message: 'Błąd przesyłania' } });
    expect(fixture.componentInstance.uploadingDogIds().has(dog.id)).toBe(false);
    expect(fixture.componentInstance.error()).toBe('Błąd przesyłania');
  });

  it('rejects an unsupported dog image without sending it', () => {
    const upload = vi.fn();
    TestBed.configureTestingModule({
      imports: [MyDogs],
      providers: [provideRouter([]), { provide: DogService, useValue: { uploadImage$: upload } }],
    });
    const component = TestBed.createComponent(MyDogs).componentInstance;
    const input = document.createElement('input');
    Object.defineProperty(input, 'files', {
      value: [new File(['x'], 'dog.gif', { type: 'image/gif' })],
    });
    component.upload({ target: input } as unknown as Event, { id: 1 } as Dog);
    expect(upload).not.toHaveBeenCalled();
    expect(component.error()).toContain('JPG lub PNG');
  });
});
