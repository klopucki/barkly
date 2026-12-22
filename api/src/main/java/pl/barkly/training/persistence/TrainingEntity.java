package pl.barkly.training.persistence;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import pl.barkly.training.api.TrainingCreateRequest;
import pl.barkly.training.api.TrainingResponse;
import pl.barkly.training.exceptions.TrainingCapacityExceededException;
import pl.barkly.training.exceptions.TrainingRegistrationClosedException;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "training")
public class TrainingEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Long schoolId;

    private String title;

    private String trainerName;

    private LocalDateTime startAt;

    private Integer durationMinutes;

    private LocalDateTime createdAt;

    private Integer capacity;

    private String description;
    private String eventKind = "TRAINING";
    private String priceMode = "TO_BE_AGREED";
    private BigDecimal price;
    private String locationAddress;
    private Double latitude;
    private Double longitude;

    private String imageKey;

    private LocalDateTime deletedAt;

    private String seriesId;

    public TrainingEntity() {}

    public TrainingEntity(TrainingCreateRequest request) {
        this.schoolId = request.schoolId();
        this.title = request.title();
        this.description = request.description() == null ? "" : request.description();
        this.eventKind = "TRAINING";
        this.priceMode = request.priceMode() == null ? "TO_BE_AGREED" : request.priceMode();
        this.price = request.price();
        this.locationAddress =
                request.locationAddress() == null || request.locationAddress().isBlank()
                        ? null
                        : request.locationAddress().trim();
        this.latitude = request.latitude();
        this.longitude = request.longitude();
        this.startAt = request.startAt();
        if (request.durationMinutes() != null) this.durationMinutes = request.durationMinutes();
        this.createdAt = LocalDateTime.now();
        this.capacity = request.capacity();
        this.trainerName = request.trainerName();
        this.seriesId =
                request.repeatEveryWeeks() != null && request.repeatEveryWeeks() > 0
                        ? UUID.randomUUID().toString()
                        : null;
    }

    public void setSeriesId(String seriesId) {
        this.seriesId = seriesId;
    }

    public Long getId() {
        return id;
    }

    public String getSeriesId() {
        return seriesId;
    }

    public String getTitle() {
        return title;
    }

    public String getTrainerName() {
        return trainerName;
    }

    public String getTrainingTypeName() {
        return "Trening";
    }

    public LocalDateTime getStartAt() {
        return startAt;
    }

    public void softDelete() {
        this.deletedAt = LocalDateTime.now();
    }

    public boolean isDeleted() {
        return deletedAt != null;
    }

    public TrainingResponse toResponse() {
        return toResponse(0, 0, false);
    }

    public TrainingResponse toResponse(int bookedCount) {
        return toResponse(bookedCount, 0, false);
    }

    public TrainingResponse toResponse(int bookedCount, long pawCount, boolean pawedByCurrentUser) {
        return new TrainingResponse(
                id,
                schoolId,
                title,
                trainerName,
                startAt,
                createdAt,
                capacity,
                bookedCount,
                imageKey,
                pawCount,
                pawedByCurrentUser,
                description,
                eventKind,
                priceMode,
                price,
                locationAddress,
                latitude,
                longitude,
                seriesId,
                durationMinutes);
    }

    public String getImageKey() {
        return imageKey;
    }

    public void setImageKey(String imageKey) {
        this.imageKey = imageKey;
    }

    public boolean notificationDetailsChanged(TrainingCreateRequest request) {
        return !java.util.Objects.equals(schoolId, request.schoolId())
                || !java.util.Objects.equals(title, request.title())
                || !java.util.Objects.equals(trainerName, request.trainerName())
                || !java.util.Objects.equals(startAt, request.startAt())
                || (request.durationMinutes() != null
                        && !java.util.Objects.equals(durationMinutes, request.durationMinutes()))
                || !java.util.Objects.equals(
                        description, request.description() == null ? "" : request.description())
                || !java.util.Objects.equals(
                        priceMode,
                        request.priceMode() == null ? "TO_BE_AGREED" : request.priceMode())
                || !java.util.Objects.equals(
                        locationAddress,
                        request.locationAddress() == null || request.locationAddress().isBlank()
                                ? null
                                : request.locationAddress().trim())
                || !java.util.Objects.equals(latitude, request.latitude())
                || !java.util.Objects.equals(longitude, request.longitude())
                || (price == null
                        ? request.price() != null
                        : request.price() == null || price.compareTo(request.price()) != 0);
    }

    public void update(TrainingCreateRequest request) {
        this.schoolId = request.schoolId();
        this.title = request.title();
        this.trainerName = request.trainerName();
        this.startAt = request.startAt();
        if (request.durationMinutes() != null) this.durationMinutes = request.durationMinutes();
        this.capacity = request.capacity();
        this.description = request.description() == null ? "" : request.description();
        this.eventKind = "TRAINING";
        this.priceMode = request.priceMode() == null ? "TO_BE_AGREED" : request.priceMode();
        this.price = request.price();
        this.locationAddress =
                request.locationAddress() == null || request.locationAddress().isBlank()
                        ? null
                        : request.locationAddress().trim();
        this.latitude = request.latitude();
        this.longitude = request.longitude();
    }

    public void validateBooking(int bookedCount) {
        if (!startAt.isAfter(LocalDateTime.now())) {
            throw new TrainingRegistrationClosedException(id);
        }
        if (capacity != null && bookedCount >= capacity) {
            throw new TrainingCapacityExceededException(id);
        }
    }
}
