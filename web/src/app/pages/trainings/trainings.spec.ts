import { trainingListFixture } from './testing/trainings-fixtures';
import { expectChronologicalList } from './testing/trainings-assertions';
import { Subject, throwError } from 'rxjs';
import { Training } from '../../features/trainings/training.model';
import { TestBed } from '@angular/core/testing';
import { FavoritesService } from '../../shared/favorites.service';

describe('Trainings ordering', () => {
  it('retries the next page without clearing already loaded training results', async () => {
    const fixture = await trainingListFixture('add', '01', true);
    fixture.component.loadTrainings();
    const visible = fixture.component.trainings();
    fixture.component.totalPages.set(2);
    fixture.api.search$.mockReturnValueOnce(throwError(() => new Error('offline')));
    fixture.component.loadMore();
    expect(fixture.component.loadError()).toBeTruthy();
    expect(fixture.component.trainings()).toEqual(visible);

    fixture.component.retryTrainings();
    expect(fixture.api.search$).toHaveBeenLastCalledWith('', 1, 20, false, false, false, true);
    expect(fixture.component.loadError()).toBe('');
  });

  it('clears search and filters together and reloads upcoming activities', async () => {
    const fixture = await trainingListFixture('add', '01', true);
    fixture.component.searchText.set('spacer');
    fixture.component.favoriteSchoolsOnly.set(true);
    fixture.component.upcomingOnly.set(false);
    fixture.component.clearFilters();
    expect(fixture.api.search$).toHaveBeenLastCalledWith('', 0, 20, false, false, false, true);
  });
  it('refreshes favorite training pages after a removal succeeds', async () => {
    const fixture = await trainingListFixture('add', '01', true);
    const favorites = TestBed.inject(FavoritesService);
    vi.spyOn(favorites, 'has').mockReturnValue(true);
    favorites.toggle = vi.fn((_kind, _id, done) => done?.());
    fixture.component.favoritesOnly.set(true);
    fixture.component.toggleTrainingFavorite(1);
    expect(fixture.api.search$).toHaveBeenLastCalledWith('', 0, 20, true, false, false, true);
  });
  it('switches between upcoming and all dates on the server', async () => {
    const fixture = await trainingListFixture('add', '01', true);
    fixture.component.setUpcomingOnly(false);
    expect(fixture.api.search$).toHaveBeenLastCalledWith('', 0, 20, false, false, false, false);
    fixture.component.setUpcomingOnly(true);
    expect(fixture.api.search$).toHaveBeenLastCalledWith('', 0, 20, false, false, false, true);
  });

  it('requests the selected schools filter from the server before pagination', async () => {
    const fixture = await trainingListFixture('add', '01', true);

    fixture.component.toggleFavoriteSchools();

    expect(fixture.api.search$).toHaveBeenCalledWith('', 0, 20, false, true, false, true);
    expect(fixture.component.favoriteSchoolsOnly()).toBe(true);
  });

  it('requests the subscribed schools filter from the server before pagination', async () => {
    const fixture = await trainingListFixture('add', '01', true);
    fixture.component.toggleSubscribedSchools();
    expect(fixture.api.search$).toHaveBeenCalledWith('', 0, 20, false, false, true, true);
    expect(fixture.component.subscribedSchoolsOnly()).toBe(true);
  });

  it('ignores a late response from a previous filter', async () => {
    const fixture = await trainingListFixture('add', '01', true);
    const pending = new Subject<any>();
    fixture.api.search$.mockReturnValueOnce(pending.asObservable());
    fixture.component.toggleFavoriteSchools();
    fixture.component.toggleSubscribedSchools();
    pending.next({ items: [], page: 0, totalPages: 0, totalElements: 0, size: 20 });
    expect(fixture.component.trainings().length).toBeGreaterThan(0);
    expect(fixture.component.subscribedSchoolsOnly()).toBe(true);
  });

  it('clears outdated results immediately while a new search waits for the debounce', async () => {
    const fixture = await trainingListFixture('add', '01', true);
    const pending = new Subject<any>();
    fixture.api.search$.mockReturnValueOnce(pending.asObservable());
    fixture.component.toggleFavoriteSchools();
    fixture.component.search('nowa nazwa');
    pending.next({
      items: [fixture.submission.training],
      page: 0,
      totalPages: 1,
      totalElements: 1,
      size: 20,
    });
    expect(fixture.component.trainings()).toEqual([]);
    expect(fixture.component.isLoading()).toBe(true);
    fixture.component.ngOnDestroy();
  });

  it('does not repeat a pending search after a filter change', async () => {
    const fixture = await trainingListFixture('add', '01', true);
    vi.useFakeTimers();
    try {
      fixture.api.search$.mockClear();
      fixture.component.search('spacer');
      fixture.component.toggleFavoriteSchools();
      expect(fixture.api.search$).toHaveBeenCalledTimes(1);
      expect(fixture.api.search$).toHaveBeenCalledWith('spacer', 0, 20, false, true, false, true);
      vi.advanceTimersByTime(250);
      expect(fixture.api.search$).toHaveBeenCalledTimes(1);
    } finally {
      fixture.component.ngOnDestroy();
      vi.useRealTimers();
    }
  });

  it('lets a co-manager manage trainings only for accessible schools', async () => {
    const fixture = await trainingListFixture('add', '01', true);
    fixture.component.managedSchools.set([{ id: 1 } as any]);

    expect(fixture.component.canManageTraining(1)).toBe(true);
    expect(fixture.component.canManageTraining(2)).toBe(false);
  });
  it.each([
    ['01', [2, 1, 3]],
    ['04', [2, 3, 1]],
    ['09', [3, 2, 1]],
  ] as const)('places a newly added training on day %s by its date', async (day, ids) => {
    const fixture = await trainingListFixture('add', day);

    fixture.component.saveTraining(fixture.submission);

    expectChronologicalList(fixture, [...ids]);
  });

  it('moves an edited training to its chronological position', async () => {
    const fixture = await trainingListFixture('edit', '01');

    fixture.component.saveTraining(fixture.submission);

    expectChronologicalList(fixture, [1, 2]);
  });

  it('does not send a second create request while the first is pending', async () => {
    const fixture = await trainingListFixture('add', '01');
    const pending = new Subject<Training>();
    fixture.api.addTraining$.mockReturnValueOnce(pending.asObservable());
    fixture.component.saveTraining(fixture.submission);
    fixture.component.saveTraining(fixture.submission);
    expect(fixture.api.addTraining$).toHaveBeenCalledTimes(1);
    fixture.component.closeAddTraining();
    expect(fixture.component.isAddTrainingOpen()).toBe(true);
    pending.error({ error: { message: 'Błąd zapisu' } });
    expect(fixture.component.addTrainingError()).toBe('Błąd zapisu');
    expect(fixture.component.savingTraining()).toBe(false);
  });
});
