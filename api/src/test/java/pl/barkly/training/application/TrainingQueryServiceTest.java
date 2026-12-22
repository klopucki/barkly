package pl.barkly.training.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import pl.barkly.favorite.FavoriteService;
import pl.barkly.favorite.FavoriteType;
import pl.barkly.school.SchoolSubscriptionRepository;
import pl.barkly.training.persistence.BookingRepository;
import pl.barkly.training.persistence.TrainingPawReactionRepository;
import pl.barkly.training.persistence.TrainingRepository;
import pl.barkly.user.UserEntity;
import pl.barkly.user.UserService;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

class TrainingQueryServiceTest {
    private final TrainingRepository trainings = mock(TrainingRepository.class);
    private final FavoriteService favorites = mock(FavoriteService.class);
    private final SchoolSubscriptionRepository subscriptions =
            mock(SchoolSubscriptionRepository.class);
    private final UserService users = mock(UserService.class);
    private final TrainingQueryService service =
            new TrainingQueryService(
                    trainings,
                    mock(BookingRepository.class),
                    favorites,
                    mock(TrainingPawReactionRepository.class),
                    users,
                    subscriptions);

    @Test
    void favoriteSchoolsFilterUsesSchoolIdsBeforePagination() {
        when(favorites.ids(FavoriteType.SCHOOL)).thenReturn(List.of(3L, 7L));
        when(trainings.searchFavoriteSchools(
                        eq("agility"),
                        eq(List.of(3L, 7L)),
                        anyBoolean(),
                        any(LocalDateTime.class),
                        any(Pageable.class)))
                .thenReturn(Page.empty());
        service.search(" agility ", 0, 20, false, true, false, false);
        verify(trainings)
                .searchFavoriteSchools(
                        eq("agility"),
                        eq(List.of(3L, 7L)),
                        anyBoolean(),
                        any(LocalDateTime.class),
                        any(Pageable.class));
        verify(trainings, never())
                .search(anyString(), anyBoolean(), any(LocalDateTime.class), any(Pageable.class));
    }

    @Test
    void emptyFavoriteSchoolsReturnsAnEmptyPageWithoutQueryingTrainings() {
        when(favorites.ids(FavoriteType.SCHOOL)).thenReturn(List.of());
        var result = service.search("", 0, 20, false, true, false, false);
        assertThat(result.items()).isEmpty();
        verifyNoInteractions(trainings);
    }

    @Test
    void subscriptionsFilterUsesOnlyCurrentUsersSchoolsBeforePagination() {
        var user = mock(UserEntity.class);
        when(user.getId()).thenReturn(42L);
        when(users.optionalCurrentUser()).thenReturn(Optional.of(user));
        when(subscriptions.findSchoolIdsByUserId(42L)).thenReturn(List.of(5L));
        when(trainings.searchFavoriteSchools(
                        eq(""),
                        eq(List.of(5L)),
                        anyBoolean(),
                        any(LocalDateTime.class),
                        any(Pageable.class)))
                .thenReturn(Page.empty());
        service.search("", 0, 20, false, false, true, false);
        verify(trainings)
                .searchFavoriteSchools(
                        eq(""),
                        eq(List.of(5L)),
                        anyBoolean(),
                        any(LocalDateTime.class),
                        any(Pageable.class));
        verify(trainings, never())
                .search(anyString(), anyBoolean(), any(LocalDateTime.class), any(Pageable.class));
    }

    @Test
    void combinedSchoolFiltersUseTheIntersection() {
        var user = mock(UserEntity.class);
        when(user.getId()).thenReturn(42L);
        when(users.optionalCurrentUser()).thenReturn(Optional.of(user));
        when(favorites.ids(FavoriteType.SCHOOL)).thenReturn(List.of(3L, 5L));
        when(subscriptions.findSchoolIdsByUserId(42L)).thenReturn(List.of(5L, 7L));
        when(trainings.searchFavoriteSchools(
                        eq(""),
                        eq(List.of(5L)),
                        anyBoolean(),
                        any(LocalDateTime.class),
                        any(Pageable.class)))
                .thenReturn(Page.empty());
        service.search("", 0, 20, false, true, true, false);
        verify(trainings)
                .searchFavoriteSchools(
                        eq(""),
                        eq(List.of(5L)),
                        anyBoolean(),
                        any(LocalDateTime.class),
                        any(Pageable.class));
    }

    @Test
    void upcomingFilterIsAppliedBeforePaginationAndSortedByNearestDate() {
        when(trainings.search(eq(""), eq(true), any(LocalDateTime.class), any(Pageable.class)))
                .thenReturn(Page.empty());
        service.search("", 0, 20, false, false, false, true);
        verify(trainings)
                .search(
                        eq(""),
                        eq(true),
                        any(LocalDateTime.class),
                        argThat(page -> page.getSort().getOrderFor("startAt").isAscending()));
    }

    @Test
    void anonymousSubscriptionFilterReturnsNoTrainings() {
        when(users.optionalCurrentUser()).thenReturn(Optional.empty());
        var result = service.search("", 0, 20, false, false, true, false);
        assertThat(result.items()).isEmpty();
        verifyNoInteractions(trainings, subscriptions);
    }
}
