import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { AuthService } from '../../features/auth/auth.service';
import { SchoolService } from '../../features/schools/school.service';
import { School } from '../../features/schools/school.model';
import { MySchool } from './my-school';

describe('MySchool', () => {
  it('uses an accessible dialog and rejects blank school details', () => {
    const create = vi.fn();
    TestBed.configureTestingModule({
      imports: [MySchool],
      providers: [
        provideRouter([]),
        { provide: SchoolService, useValue: { mine$: () => of([]), create$: create } },
        {
          provide: AuthService,
          useValue: { currentUser: signal({ id: 1, role: 'SCHOOL_ADMIN' }) },
        },
      ],
    });
    const fixture = TestBed.createComponent(MySchool);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.school-action-primary') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.showFormDialog).toBe(true);
    fixture.componentInstance.form.name = '   ';
    fixture.componentInstance.form.address = 'Warszawa';
    fixture.componentInstance.save();
    expect(fixture.componentInstance.showFormDialog).toBe(true);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(create).not.toHaveBeenCalled();
    expect(fixture.componentInstance.error).toContain('Podaj nazwę i adres szkoły');
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('label input[name="name"]')).toBeTruthy();
  });
  it('creates a school only once while a request is pending', async () => {
    const request = new Subject<School>();
    const create = vi.fn(() => request.asObservable());
    await TestBed.configureTestingModule({
      imports: [MySchool],
      providers: [
        provideRouter([]),
        { provide: SchoolService, useValue: { mine$: () => of([]), create$: create } },
        {
          provide: AuthService,
          useValue: { currentUser: signal({ id: 1, role: 'SCHOOL_ADMIN' }) },
        },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(MySchool);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.openCreateDialog();
    component.form.name = 'Szkoła';
    component.form.address = 'Warszawa';
    component.save();
    component.save();
    expect(create).toHaveBeenCalledTimes(1);
    component.closeFormDialog();
    expect(component.showFormDialog).toBe(true);
    request.next({ id: 1, name: 'Szkoła' } as School);
    expect(component.showFormDialog).toBe(false);
  });

  it('opens the creation form from the add shortcut', async () => {
    const params = new BehaviorSubject(convertToParamMap({}));
    await TestBed.configureTestingModule({
      imports: [MySchool],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { queryParamMap: params } },
        { provide: SchoolService, useValue: { mine$: () => of([]) } },
        {
          provide: AuthService,
          useValue: { currentUser: signal({ id: 1, role: 'SCHOOL_ADMIN' }) },
        },
      ],
    }).compileComponents();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(MySchool);
    fixture.detectChanges();
    params.next(convertToParamMap({ new: '1' }));
    fixture.detectChanges();
    expect(fixture.componentInstance.showFormDialog).toBe(true);
    expect(navigate).toHaveBeenCalled();
  });
});
