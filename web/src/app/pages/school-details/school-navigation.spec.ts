import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { AuthService } from '../../features/auth/auth.service';
import { SchoolDetails } from './school-details';

describe('school profile navigation', () => {
  it('ignores a message history response after an account switch', () => {
    const user = signal<{ id: number } | null>({ id: 1 });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { currentUser: user } },
      ],
    });
    const page = TestBed.runInInjectionContext(() => new SchoolDetails());
    const http = TestBed.inject(HttpTestingController);
    page.school.set({ id: 1, slug: 'first', name: 'First', images: [] } as any);
    page.loadSentMessages();
    const request = http.expectOne((item) => item.url === '/api/schools/1/messages');
    user.set({ id: 2 });
    request.flush([{ id: 1, message: 'Dane pierwszego konta', link: '', createdAt: '2030-01-01' }]);
    expect(page.sentMessages()).toEqual([]);
    http.verify();
  });
  it('loads the selected school when the route changes without recreating the component', () => {
    const params = new BehaviorSubject(convertToParamMap({ slug: 'first' }));
    const queryParams = new BehaviorSubject(convertToParamMap({}));
    const route = {
      paramMap: params,
      queryParamMap: queryParams,
      snapshot: { paramMap: params.value },
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: route },
        { provide: AuthService, useValue: { currentUser: signal(null) } },
      ],
    });
    const page = TestBed.runInInjectionContext(() => new SchoolDetails());
    const http = TestBed.inject(HttpTestingController);
    page.ngOnInit();
    http.expectOne('/api/schools/first').flush({ id: 1, slug: 'first', name: 'First', images: [] });
    const firstNews = http.expectOne('/api/schools/1/news');
    const firstTrainings = http.expectOne('/api/trainings');
    expect(page.school()?.id).toBe(1);
    page.loadSentMessages();
    const firstMessages = http.expectOne((request) => request.url === '/api/schools/1/messages');
    page.saveSchool();
    const firstSave = http.expectOne('/api/schools/1');
    route.snapshot.paramMap = convertToParamMap({ slug: 'second' });
    params.next(route.snapshot.paramMap);
    expect(page.school()).toBeNull();
    http
      .expectOne('/api/schools/second')
      .flush({ id: 2, slug: 'second', name: 'Second', images: [] });
    page.loadSentMessages();
    http
      .expectOne((request) => request.url === '/api/schools/2/messages')
      .flush([{ id: 2, message: 'Nowa szkoła', link: '', createdAt: '2030-01-01' }]);
    firstMessages.flush([{ id: 1, message: 'Stara szkoła', link: '', createdAt: '2030-01-01' }]);
    expect(page.sentMessages().map((message) => message.message)).toEqual(['Nowa szkoła']);
    page.loadSentMessages();
    http
      .expectOne((request) => request.url === '/api/schools/2/messages')
      .flush({}, { status: 500, statusText: 'Server Error' });
    expect(page.sentMessagesError()).toBeTruthy();
    page.loadSentMessages();
    http.expectOne((request) => request.url === '/api/schools/2/messages').flush([]);
    expect(page.sentMessagesError()).toBe('');
    http.expectOne('/api/schools/2/news').flush([{ id: 2, title: 'Artykuł drugiej szkoły' }]);
    const oldTrainings = http.expectOne('/api/trainings');
    page.loadTrainings(2);
    http.expectOne('/api/trainings').flush([{ id: 2, schoolId: 2, title: 'Drugie zajęcia' }]);
    oldTrainings.flush([{ id: 3, schoolId: 2, title: 'Nieaktualne zajęcia' }]);
    firstSave.flush({ id: 1, slug: 'first', name: 'Old save', images: [] });
    firstTrainings.flush([{ id: 1, schoolId: 1, title: 'Pierwsze zajęcia' }]);
    firstNews.flush([{ id: 1, title: 'Artykuł pierwszej szkoły' }]);
    expect(page.school()?.id).toBe(2);
    expect(page.news().map((article) => article.id)).toEqual([2]);
    expect(page.trainings().map((training) => training.id)).toEqual([2]);
    route.snapshot.paramMap = convertToParamMap({ slug: 'missing' });
    params.next(route.snapshot.paramMap);
    http.expectOne('/api/schools/missing').flush({}, { status: 404, statusText: 'Not Found' });
    expect(page.schoolLoadError()).toBe('not-found');
    route.snapshot.paramMap = convertToParamMap({ slug: 'third' });
    params.next(route.snapshot.paramMap);
    http.expectOne('/api/schools/third').flush({ id: 3, slug: 'third', name: 'Third', images: [] });
    http.expectOne('/api/schools/3/news').flush({}, { status: 500, statusText: 'Server Error' });
    expect(page.newsError()).toBe(true);
    page.retryNews();
    http.expectOne('/api/schools/3/news').flush([]);
    expect(page.newsError()).toBe(false);
    http.expectOne('/api/trainings').flush({}, { status: 500, statusText: 'Server Error' });
    expect(page.schoolLoadError()).toBeNull();
    expect(page.trainingsError()).toBe(true);
    http.verify();
  });
});
