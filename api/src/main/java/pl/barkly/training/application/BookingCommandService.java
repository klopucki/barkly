package pl.barkly.training.application;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import pl.barkly.dog.DogRepository;
import pl.barkly.school.SchoolService;
import pl.barkly.training.api.BookingCreateRequest;
import pl.barkly.training.api.BookingResponse;
import pl.barkly.training.persistence.BookingEntity;
import pl.barkly.training.persistence.BookingRepository;
import pl.barkly.training.persistence.TrainingEntity;
import pl.barkly.training.persistence.TrainingRepository;
import pl.barkly.user.UserService;
import pl.barkly.user.access.SharedAccessService;

import java.time.LocalDateTime;
import java.util.Objects;

@Service
class BookingCommandService {

    private final TrainingRepository trainingRepository;
    private final BookingRepository bookingRepository;
    private final SchoolService schoolService;
    private final DogRepository dogs;
    private final UserService users;
    private final pl.barkly.notification.NotificationService notifications;
    private final SharedAccessService sharedAccess;

    BookingCommandService(
            TrainingRepository trainingRepository,
            BookingRepository bookingRepository,
            SchoolService schoolService,
            DogRepository dogs,
            UserService users,
            pl.barkly.notification.NotificationService notifications,
            SharedAccessService sharedAccess) {
        this.trainingRepository = trainingRepository;
        this.bookingRepository = bookingRepository;
        this.schoolService = schoolService;
        this.dogs = dogs;
        this.users = users;
        this.notifications = notifications;
        this.sharedAccess = sharedAccess;
    }

    @Transactional
    BookingResponse book(Long trainingId, BookingCreateRequest request) {
        TrainingEntity training =
                trainingRepository
                        .findActiveForUpdate(trainingId)
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));

        int bookedCount = bookingRepository.countByTrainingIdAndDeletedAtIsNull(trainingId);

        training.validateBooking(bookedCount);

        var user = users.currentUser();
        BookingEntity booking = new BookingEntity(trainingId, request);
        booking.setUserId(user.getId());
        BookingEntity saved = bookingRepository.save(booking);
        notifyManager(saved, training, user.getId());
        return saved.toResponse();
    }

    @Transactional
    BookingResponse quickBook(Long trainingId, Long dogId) {
        TrainingEntity training =
                trainingRepository
                        .findActiveForUpdate(trainingId)
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        var user = users.currentUser();
        var dog =
                dogs.findById(dogId)
                        .orElseThrow(
                                () ->
                                        new ResponseStatusException(
                                                HttpStatus.NOT_FOUND,
                                                "Nie znaleziono profilu psa."));
        if (!sharedAccess.canManageDog(dog, user))
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Możesz zapisać tylko psa, którym się opiekujesz.");
        if (bookingRepository.existsByTrainingIdAndDogIdAndDeletedAtIsNull(trainingId, dogId))
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Ten pies jest już zapisany na ten trening.");
        training.validateBooking(bookingRepository.countByTrainingIdAndDeletedAtIsNull(trainingId));
        var booking =
                new BookingEntity(
                        trainingId, dogId, user.getDisplayName(), user.getEmail(), dog.getName());
        booking.setUserId(user.getId());
        var saved = bookingRepository.save(booking);
        notifyManager(saved, training, user.getId());
        return saved.toResponse();
    }

    private void notifyManager(BookingEntity booking, TrainingEntity training, Long requesterId) {
        var school = schoolService.findEntityWithOwner(training.toResponse().schoolId());
        sharedAccess.schoolManagerIds(school).stream()
                .filter(managerId -> !managerId.equals(requesterId))
                .forEach(managerId -> notifications.bookingRequested(managerId, booking, training));
    }

    @Transactional
    BookingResponse decideBooking(Long bookingId, String status) {
        if (!"CONFIRMED".equals(status) && !"DECLINED".equals(status))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Nieprawidłowa decyzja.");
        var booking =
                bookingRepository
                        .findById(bookingId)
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        var training =
                trainingRepository
                        .findActiveForUpdate(booking.getTrainingId())
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        var school = schoolService.findEntityWithOwner(training.toResponse().schoolId());
        schoolService.requireManagementAccess(school);
        if (booking.isDeleted()) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        if (!"PENDING".equals(booking.getStatus()))
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Zgłoszenie zostało już rozpatrzone.");
        booking.decide(status);
        if (booking.getUserId() != null)
            notifications.bookingDecision(booking.getUserId(), booking, training);
        return booking.toResponse();
    }

    @Transactional
    void deleteBooking(Long id) {
        deleteBooking(id, false);
    }

    @Transactional
    void deleteBookingAsManager(Long id) {
        deleteBooking(id, true);
    }

    private void deleteBooking(Long id, boolean byManager) {
        BookingEntity booking =
                bookingRepository
                        .findById(id)
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));

        TrainingEntity training =
                trainingRepository
                        .findActiveForUpdate(booking.getTrainingId())
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        var user = users.currentUser();
        var school = schoolService.findEntityWithOwner(training.toResponse().schoolId());
        boolean managesSchool = schoolService.canManage(school, user);
        boolean ownsBooking = Objects.equals(booking.getUserId(), user.getId());
        boolean managesBookedDog =
                booking.getDogId() != null
                        && dogs.findById(booking.getDogId())
                                .map(dog -> sharedAccess.canManageDog(dog, user))
                                .orElse(false);
        if (byManager && !managesSchool)
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Nie możesz zarządzać tym treningiem.");
        if (!byManager && !ownsBooking && !managesBookedDog)
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Możesz odwołać tylko własny zapis.");
        if (booking.isDeleted()) return;
        if (!byManager && !training.getStartAt().isAfter(LocalDateTime.now()))
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Nie można odwołać zapisu po rozpoczęciu treningu.");

        if (byManager) {
            if (booking.getUserId() != null)
                notifications.bookingCancelledBySchool(booking.getUserId(), booking, training);
        } else {
            sharedAccess.schoolManagerIds(school).stream()
                    .filter(managerId -> !managerId.equals(user.getId()))
                    .forEach(
                            managerId ->
                                    notifications.bookingCancelledByParticipant(
                                            managerId, booking, training));
        }
        booking.softDelete();
    }
}
