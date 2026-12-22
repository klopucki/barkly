package pl.barkly.training.application;

import jakarta.transaction.Transactional;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import pl.barkly.school.SchoolService;
import pl.barkly.training.api.TrainingCreateRequest;
import pl.barkly.training.api.TrainingResponse;
import pl.barkly.training.image.TrainingImageStorage;
import pl.barkly.training.persistence.BookingRepository;
import pl.barkly.training.persistence.TrainingEntity;
import pl.barkly.training.persistence.TrainingRepository;

import java.time.LocalDateTime;

@Service
class TrainingCommandService {

    private final TrainingRepository trainingRepository;
    private final BookingRepository bookingRepository;
    private final TrainingImageStorage imageStorage;
    private final SchoolService schoolService;
    private final pl.barkly.notification.NotificationService notifications;

    TrainingCommandService(
            TrainingRepository trainingRepository,
            BookingRepository bookingRepository,
            TrainingImageStorage imageStorage,
            SchoolService schoolService,
            pl.barkly.notification.NotificationService notifications) {
        this.trainingRepository = trainingRepository;
        this.bookingRepository = bookingRepository;
        this.imageStorage = imageStorage;
        this.schoolService = schoolService;
        this.notifications = notifications;
    }

    @Transactional
    TrainingResponse create(TrainingCreateRequest request) {
        schoolService.requireManagementAccess(
                schoolService.findEntityWithOwner(request.schoolId()));
        int occurrenceCount = request.repeatCount() == null ? 1 : request.repeatCount();
        int repeatWeeks = request.repeatEveryWeeks() == null ? 0 : request.repeatEveryWeeks();
        var starts = new java.util.ArrayList<LocalDateTime>();
        starts.add(request.startAt());
        if (request.additionalStarts() != null && !request.additionalStarts().isEmpty()) {
            starts.addAll(request.additionalStarts());
        } else {
            for (int occurrence = 1; occurrence < occurrenceCount; occurrence++) {
                starts.add(request.startAt().plusWeeks((long) repeatWeeks * occurrence));
            }
        }
        String seriesId = starts.size() > 1 ? java.util.UUID.randomUUID().toString() : null;
        var occurrences =
                starts.stream()
                        .map(
                                start -> {
                                    var training = new TrainingEntity(request.withStartAt(start));
                                    training.setSeriesId(seriesId);
                                    return training;
                                })
                        .toList();
        var saved = trainingRepository.saveAll(occurrences).get(0);
        if (Boolean.TRUE.equals(request.notifySchool()))
            notifications.announceTraining(request.schoolId(), saved);
        return saved.toResponse(0);
    }

    @Transactional
    TrainingResponse update(Long id, TrainingCreateRequest request, boolean allFuture) {
        return update(id, request, allFuture, false);
    }

    @Transactional
    TrainingResponse update(
            Long id, TrainingCreateRequest request, boolean allFuture, boolean wholeSeries) {
        // Reminder delivery takes this lock before touching trainings; keep the same lock order.
        notifications.lockTrainingChanges();
        TrainingEntity training =
                trainingRepository
                        .findActiveForUpdate(id)
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        schoolService.requireManagementAccess(
                schoolService.findEntityWithOwner(training.toResponse().schoolId()));
        if (!training.toResponse().schoolId().equals(request.schoolId())) {
            schoolService.requireManagementAccess(
                    schoolService.findEntityWithOwner(request.schoolId()));
        }
        var updates =
                (allFuture || wholeSeries) && training.getSeriesId() != null
                        ? trainingRepository.findFutureSeriesForUpdate(
                                training.getSeriesId(),
                                wholeSeries ? LocalDateTime.now() : training.getStartAt())
                        : java.util.List.of(training);
        var shift = java.time.Duration.between(training.getStartAt(), request.startAt());
        for (var occurrence : updates) {
            if (!occurrence.toResponse().schoolId().equals(training.toResponse().schoolId())) {
                schoolService.requireManagementAccess(
                        schoolService.findEntityWithOwner(occurrence.toResponse().schoolId()));
            }
            if (!occurrence.getStartAt().plus(shift).isAfter(LocalDateTime.now())) {
                throw new ResponseStatusException(
                        HttpStatus.CONFLICT, "Zmiana przesunęłaby jeden z terminów w przeszłość.");
            }
            int currentBookings =
                    bookingRepository.countByTrainingIdAndDeletedAtIsNull(occurrence.getId());
            if (request.capacity() != null && request.capacity() < currentBookings)
                throw new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "Limit miejsc nie może być mniejszy niż liczba zapisanych psów w jednym z"
                                + " terminów.");
            var occurrenceRequest = request.withStartAt(occurrence.getStartAt().plus(shift));
            boolean changed = occurrence.notificationDetailsChanged(occurrenceRequest);
            boolean dateChanged = !occurrence.getStartAt().equals(occurrenceRequest.startAt());
            occurrence.update(occurrenceRequest);
            if (changed) notifications.trainingChanged(occurrence, false, dateChanged);
        }
        int bookedCount = bookingRepository.countByTrainingIdAndDeletedAtIsNull(id);
        return training.toResponse(bookedCount);
    }

    @Transactional
    public void deleteTraining(Long id, boolean allFuture, boolean wholeSeries, String message) {
        notifications.lockTrainingChanges();
        TrainingEntity training =
                trainingRepository
                        .findActiveForUpdate(id)
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        schoolService.requireManagementAccess(
                schoolService.findEntityWithOwner(training.toResponse().schoolId()));

        var deletions =
                (allFuture || wholeSeries) && training.getSeriesId() != null
                        ? trainingRepository.findFutureSeriesForUpdate(
                                training.getSeriesId(),
                                wholeSeries ? LocalDateTime.now() : training.getStartAt())
                        : java.util.List.of(training);
        for (var occurrence : deletions) {
            if (!occurrence.toResponse().schoolId().equals(training.toResponse().schoolId())) {
                schoolService.requireManagementAccess(
                        schoolService.findEntityWithOwner(occurrence.toResponse().schoolId()));
            }
        }
        LocalDateTime deletedAt = LocalDateTime.now();
        for (var occurrence : deletions) {
            notifications.trainingChanged(occurrence, true, false, message);
            occurrence.softDelete();
            bookingRepository.softDeleteByTrainingId(occurrence.getId(), deletedAt);
            imageStorage.delete(occurrence.getImageKey());
        }
    }
}
