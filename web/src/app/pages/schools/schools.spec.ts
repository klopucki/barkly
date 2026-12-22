import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Schools } from './schools';
import { provideRouter } from '@angular/router';

describe('Schools', () => {
  let component: Schools;
  let fixture: ComponentFixture<Schools>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Schools],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(Schools);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
