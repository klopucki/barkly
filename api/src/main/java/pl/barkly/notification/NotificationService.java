package pl.barkly.notification;

import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pl.barkly.notification.persistence.NotificationPreferenceEntity;
import pl.barkly.notification.persistence.NotificationPreferenceRepository;
import pl.barkly.notification.persistence.NotificationRepository;
import pl.barkly.notification.persistence.SchoolMessageEntity;
import pl.barkly.notification.persistence.SchoolMessageRepository;
import pl.barkly.notification.persistence.TrainingMessageEntity;
import pl.barkly.notification.persistence.TrainingMessageRepository;
import pl.barkly.training.persistence.BookingEntity;
import pl.barkly.training.persistence.TrainingEntity;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.UUID;

@Service
@Transactional
public class NotificationService {
    private final NotificationRepository notifications;
    private final TrainingMessageRepository messages;
    private final SchoolMessageRepository schoolMessages;
    private final NotificationPreferenceRepository preferences;
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd.MM.yyyy HH:mm");

    public NotificationService(
            NotificationRepository notifications,
            NotificationPreferenceRepository preferences,
            TrainingMessageRepository messages,
            SchoolMessageRepository schoolMessages) {
        this.notifications = notifications;
        this.messages = messages;
        this.schoolMessages = schoolMessages;
        this.preferences = preferences;
    }

    public void bookingConfirmed(Long userId, BookingEntity booking, TrainingEntity training) {
        notifications.insertBookingConfirmation(
                userId,
                training.getId(),
                "booking:" + booking.getId(),
                "Zapisano psa "
                        + booking.getDogName()
                        + " na „"
                        + training.getTitle()
                        + "” — "
                        + DATE.format(training.getStartAt())
                        + ".",
                "/trainings/" + training.getId(),
                LocalDateTime.now());
    }

    public void bookingDecision(Long userId, BookingEntity booking, TrainingEntity training) {
        boolean confirmed = "CONFIRMED".equals(booking.getStatus());
        notifications.insertBookingDecision(
                userId,
                training.getId(),
                "booking-decision:" + booking.getId(),
                confirmed ? "BOOKING_CONFIRMED" : "BOOKING_DECLINED",
                confirmed
                        ? "Trener potwierdził udział psa "
                                + booking.getDogName()
                                + " w „"
                                + training.getTitle()
                                + "” — "
                                + DATE.format(training.getStartAt())
                                + "."
                        : "Trener nie może przyjąć psa "
                                + booking.getDogName()
                                + " na „"
                                + training.getTitle()
                                + "”.",
                "/trainings/" + training.getId(),
                LocalDateTime.now());
    }

    public void bookingRequested(Long managerId, BookingEntity booking, TrainingEntity training) {
        notifications.insertBookingDecision(
                managerId,
                training.getId(),
                "booking-request:" + booking.getId(),
                "BOOKING_REQUESTED",
                booking.getOwnerName()
                        + " zgłosił psa "
                        + booking.getDogName()
                        + " na „"
                        + training.getTitle()
                        + "”. Potwierdź lub odrzuć udział.",
                "/trainings/" + training.getId(),
                LocalDateTime.now());
    }

    public void bookingCancelledByParticipant(
            Long managerId, BookingEntity booking, TrainingEntity training) {
        notifications.insertBookingDecision(
                managerId,
                training.getId(),
                "booking-cancelled-by-participant:" + booking.getId(),
                "BOOKING_CANCELLED",
                "Opiekun odwołał udział psa "
                        + booking.getDogName()
                        + " w „"
                        + training.getTitle()
                        + "” — zwolniło się miejsce.",
                "/trainings/" + training.getId(),
                LocalDateTime.now());
    }

    public void bookingCancelledBySchool(
            Long userId, BookingEntity booking, TrainingEntity training) {
        notifications.insertBookingDecision(
                userId,
                training.getId(),
                "booking-cancelled-by-school:" + booking.getId(),
                "BOOKING_CANCELLED",
                "Szkoła odwołała zapis psa "
                        + booking.getDogName()
                        + " na „"
                        + training.getTitle()
                        + "” — "
                        + DATE.format(training.getStartAt())
                        + ".",
                "/trainings/" + training.getId(),
                LocalDateTime.now());
    }

    public void lockTrainingChanges() {
        notifications.lockReminderDelivery();
    }

    public void trainingChanged(TrainingEntity training, boolean cancelled, boolean dateChanged) {
        trainingChanged(training, cancelled, dateChanged, null);
    }

    public void trainingChanged(
            TrainingEntity training,
            boolean cancelled,
            boolean dateChanged,
            String cancellationMessage) {
        lockTrainingChanges();
        if (cancelled || dateChanged) {
            notifications.deleteUnreadReminders(training.getId());
        }
        String message =
                cancelled
                        ? "Odwołano trening „"
                                + training.getTitle()
                                + "” — "
                                + DATE.format(training.getStartAt())
                                + "."
                        : "Zmieniono szczegóły treningu „"
                                + training.getTitle()
                                + "”. Aktualny termin: "
                                + DATE.format(training.getStartAt())
                                + ". Sprawdź szczegóły.";
        if (cancelled && cancellationMessage != null && !cancellationMessage.isBlank()) {
            message += "\n\n" + cancellationMessage.strip();
        }
        notifications.insertForTrainingParticipants(
                training.getId(),
                "training:" + UUID.randomUUID(),
                cancelled ? "TRAINING_CANCELLED" : "TRAINING_CHANGED",
                message,
                cancelled ? "/me/calendar" : "/trainings/" + training.getId(),
                LocalDateTime.now());
        if (cancelled) {
            // Earlier notifications must not lead to a deleted training page.
            notifications.updateTrainingLinks(training.getId(), "/me/calendar");
        }
    }

    public int messageSchool(Long schoolId, String message, String link) {
        schoolMessages.save(new SchoolMessageEntity(schoolId, message, link, LocalDateTime.now()));
        return notifications.insertForSchoolParticipants(
                schoolId,
                null,
                "message:" + UUID.randomUUID(),
                "SCHOOL_MESSAGE",
                message,
                link,
                LocalDateTime.now());
    }

    public void messageTraining(Long trainingId, String message) {
        messages.save(new TrainingMessageEntity(trainingId, message, LocalDateTime.now()));
        notifications.insertForTrainingParticipants(
                trainingId,
                "message:" + UUID.randomUUID(),
                "TRAINING_MESSAGE",
                message,
                "/trainings/" + trainingId,
                LocalDateTime.now());
    }

    public void announceTraining(Long schoolId, TrainingEntity training) {
        schoolMessages.save(
                new SchoolMessageEntity(
                        schoolId,
                        "Nowy trening: „"
                                + training.getTitle()
                                + "” — "
                                + DATE.format(training.getStartAt())
                                + ".",
                        "/trainings/" + training.getId(),
                        LocalDateTime.now()));
        notifications.insertForSchoolParticipants(
                schoolId,
                training.getId(),
                "training-created:" + training.getId(),
                "TRAINING_CREATED",
                "Nowy trening: „"
                        + training.getTitle()
                        + "” — "
                        + DATE.format(training.getStartAt())
                        + ".",
                "/trainings/" + training.getId(),
                LocalDateTime.now());
    }

    @Transactional(readOnly = true)
    public List<TrainingMessageItem> trainingMessages(Long trainingId, int page) {
        return messages
                .findByTrainingIdOrderByCreatedAtDescIdDesc(
                        trainingId, PageRequest.of(Math.max(0, page), 30))
                .stream()
                .map(
                        item ->
                                new TrainingMessageItem(
                                        item.getId(), item.getMessage(), item.getCreatedAt()))
                .toList();
    }

    public record TrainingMessageItem(Long id, String message, LocalDateTime createdAt) {}

    @Transactional(readOnly = true)
    public List<SchoolMessageItem> schoolMessages(Long schoolId, int page) {
        return schoolMessages
                .findBySchoolIdOrderByCreatedAtDescIdDesc(
                        schoolId, PageRequest.of(Math.max(0, page), 30))
                .stream()
                .map(
                        item ->
                                new SchoolMessageItem(
                                        item.getId(),
                                        item.getMessage(),
                                        item.getLink(),
                                        item.getCreatedAt()))
                .toList();
    }

    public record SchoolMessageItem(
            Long id, String message, String link, LocalDateTime createdAt) {}

    public int createReminders(LocalDateTime now) {
        notifications.lockReminderDelivery();
        return notifications.insertDueReminders(now, now.plusHours(24));
    }

    @Transactional(readOnly = true)
    public List<Item> list(Long userId, int page) {
        return notifications
                .findByUserIdOrderByCreatedAtDescIdDesc(
                        userId, PageRequest.of(Math.max(0, page), 30))
                .stream()
                .map(
                        notification ->
                                new Item(
                                        notification.getId(),
                                        notification.getType(),
                                        notification.getMessage(),
                                        notification.getLink(),
                                        notification.getCreatedAt(),
                                        notification.isRead()))
                .toList();
    }

    @Transactional(readOnly = true)
    public long unreadCount(Long userId) {
        return notifications.countByUserIdAndReadAtIsNull(userId);
    }

    public boolean markRead(Long userId, Long id) {
        return notifications.markRead(userId, id, LocalDateTime.now()) > 0;
    }

    public void markAllRead(Long userId) {
        notifications.markAllRead(userId, LocalDateTime.now());
    }

    @Transactional(readOnly = true)
    public boolean remindersEnabled(Long userId) {
        return preferences
                .findById(userId)
                .map(NotificationPreferenceEntity::isRemindersEnabled)
                .orElse(true);
    }

    public void setRemindersEnabled(Long userId, boolean enabled) {
        preferences.setRemindersEnabled(userId, enabled);
    }

    public record Item(
            Long id,
            String type,
            String message,
            String link,
            LocalDateTime createdAt,
            boolean read) {}
}
