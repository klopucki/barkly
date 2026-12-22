package pl.barkly.training.application;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import pl.barkly.favorite.FavoriteService;
import pl.barkly.favorite.FavoriteType;
import pl.barkly.query.PageResponse;
import pl.barkly.school.SchoolSubscriptionRepository;
import pl.barkly.training.api.TrainingResponse;
import pl.barkly.training.persistence.BookingRepository;
import pl.barkly.training.persistence.TrainingEntity;
import pl.barkly.training.persistence.TrainingPawReactionRepository;
import pl.barkly.training.persistence.TrainingRepository;
import pl.barkly.user.UserService;

import java.time.LocalDateTime;
import java.util.List;

@Service
class TrainingQueryService {

    private final TrainingRepository trainingRepository;
    private final BookingRepository bookingRepository;
    private final FavoriteService favorites;
    private final TrainingPawReactionRepository paws;
    private final UserService users;
    private final SchoolSubscriptionRepository subscriptions;

    TrainingQueryService(
            TrainingRepository trainingRepository,
            BookingRepository bookingRepository,
            FavoriteService favorites,
            TrainingPawReactionRepository paws,
            UserService users,
            SchoolSubscriptionRepository subscriptions) {
        this.trainingRepository = trainingRepository;
        this.bookingRepository = bookingRepository;
        this.favorites = favorites;
        this.paws = paws;
        this.users = users;
        this.subscriptions = subscriptions;
    }

    List<TrainingResponse> findAll() {
        return trainingRepository.findAllActiveOrdered().stream().map(this::toResponse).toList();
    }

    List<TrainingResponse> findSchoolSchedule(Long schoolId, LocalDateTime from, LocalDateTime to) {
        if (!to.isAfter(from) || to.isAfter(from.plusDays(43))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid calendar range");
        }
        return trainingRepository
                .findBySchoolIdAndDeletedAtIsNullAndStartAtGreaterThanEqualAndStartAtLessThanOrderByStartAt(
                        schoolId, from.minusDays(1), to)
                .stream()
                .map(this::toResponse)
                .filter(
                        training ->
                                !training.startAt().isBefore(from)
                                        || training.durationMinutes() != null
                                                && training.startAt()
                                                        .plusMinutes(training.durationMinutes())
                                                        .isAfter(from))
                .toList();
    }

    PageResponse<TrainingResponse> search(
            String query,
            int page,
            int size,
            boolean favoritesOnly,
            boolean favoriteSchoolsOnly,
            boolean subscribedSchoolsOnly,
            boolean upcomingOnly) {
        var sort =
                Sort.by(upcomingOnly ? Sort.Direction.ASC : Sort.Direction.DESC, "startAt")
                        .and(Sort.by(Sort.Direction.DESC, "id"));
        var pageable = PageRequest.of(Math.max(0, page), Math.clamp(size, 1, 50), sort);
        var now = LocalDateTime.now();
        var ids = favoritesOnly ? favorites.ids(FavoriteType.TRAINING) : List.<Long>of();
        var favoriteSchoolIds =
                favoriteSchoolsOnly ? favorites.ids(FavoriteType.SCHOOL) : List.<Long>of();
        var subscribedSchoolIds =
                subscribedSchoolsOnly
                        ? users.optionalCurrentUser()
                                .map(user -> subscriptions.findSchoolIdsByUserId(user.getId()))
                                .orElse(List.of())
                        : List.<Long>of();
        var schoolIds =
                favoriteSchoolsOnly && subscribedSchoolsOnly
                        ? favoriteSchoolIds.stream().filter(subscribedSchoolIds::contains).toList()
                        : favoriteSchoolsOnly ? favoriteSchoolIds : subscribedSchoolIds;
        var filterSchools = favoriteSchoolsOnly || subscribedSchoolsOnly;
        if ((favoritesOnly && ids.isEmpty()) || (filterSchools && schoolIds.isEmpty()))
            return new PageResponse<>(
                    List.of(), pageable.getPageNumber(), pageable.getPageSize(), 0, 0);
        var result =
                filterSchools && favoritesOnly
                        ? trainingRepository.searchFavoriteTrainingsInSchools(
                                normalize(query), ids, schoolIds, upcomingOnly, now, pageable)
                        : filterSchools
                                ? trainingRepository.searchFavoriteSchools(
                                        normalize(query), schoolIds, upcomingOnly, now, pageable)
                                : favoritesOnly
                                        ? trainingRepository.searchFavorites(
                                                normalize(query), ids, upcomingOnly, now, pageable)
                                        : trainingRepository.search(
                                                normalize(query), upcomingOnly, now, pageable);
        return PageResponse.from(result, this::toResponse);
    }

    @org.springframework.transaction.annotation.Transactional(readOnly = true)
    PageResponse<TrainingResponse> findCommunityFeed(int page, int size) {
        var user = users.optionalCurrentUser().orElse(null);
        int safePage = Math.max(0, page);
        var pageable =
                PageRequest.of(
                        safePage,
                        Math.clamp(size, 1, 20),
                        Sort.by(Sort.Direction.DESC, "createdAt")
                                .and(Sort.by(Sort.Direction.DESC, "id")));
        if (user == null) {
            return new PageResponse<>(List.of(), safePage, pageable.getPageSize(), 0, 0);
        }
        var schoolIds = subscriptions.findSchoolIdsByUserId(user.getId());
        if (schoolIds.isEmpty()) {
            return new PageResponse<>(List.of(), safePage, pageable.getPageSize(), 0, 0);
        }
        return PageResponse.from(
                trainingRepository.findCommunityFeed(schoolIds, LocalDateTime.now(), pageable),
                this::toResponse);
    }

    TrainingResponse findById(Long id) {
        return trainingRepository
                .findByIdAndDeletedAtIsNull(id)
                .map(this::toResponse)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    private TrainingResponse toResponse(TrainingEntity training) {
        int bookedCount = bookingRepository.countByTrainingIdAndDeletedAtIsNull(training.getId());
        long pawCount = paws.countByTrainingId(training.getId());
        boolean mine =
                users.optionalCurrentUser()
                        .map(
                                user ->
                                        paws.findByTrainingIdAndUser_Id(
                                                        training.getId(), user.getId())
                                                .isPresent())
                        .orElse(false);
        return training.toResponse(bookedCount, pawCount, mine);
    }

    private String normalize(String value) {
        return value == null ? "" : value.trim();
    }
}
