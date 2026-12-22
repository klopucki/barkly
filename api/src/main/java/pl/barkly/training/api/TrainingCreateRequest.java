package pl.barkly.training.api;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Future;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record TrainingCreateRequest(
        @NotNull(message = "School is required") @Positive(message = "School id must be positive")
                Long schoolId,
        @NotBlank(message = "Title is required")
                @Size(
                        min = 3,
                        max = 200,
                        message = "Title must contain between 3 and 200 characters")
                String title,
        @NotBlank(message = "Trainer name is required")
                @Size(
                        min = 2,
                        max = 200,
                        message = "Trainer name must contain between 2 and 200 characters")
                String trainerName,
        @NotNull(message = "Start date is required")
                @Future(message = "Start date must be in the future")
                LocalDateTime startAt,
        @Positive(message = "Capacity must be greater than zero") Integer capacity,
        @Size(max = 2000, message = "Description must not exceed 2000 characters")
                String description,
        @Pattern(regexp = "TRAINING") String eventKind,
        @Pattern(regexp = "PAID|FREE|TO_BE_AGREED") String priceMode,
        @DecimalMin("0.01") @Digits(integer = 8, fraction = 2) BigDecimal price,
        Boolean notifySchool,
        @Size(max = 500) String locationAddress,
        @DecimalMin("-90") @jakarta.validation.constraints.DecimalMax("90") Double latitude,
        @DecimalMin("-180") @jakarta.validation.constraints.DecimalMax("180") Double longitude,
        @Min(0) @Max(52) Integer repeatEveryWeeks,
        @Min(1) @Max(52) Integer repeatCount,
        @Min(5) @Max(1440) Integer durationMinutes,
        @Size(max = 51) List<@NotNull LocalDateTime> additionalStarts) {
    public TrainingCreateRequest(
            Long schoolId,
            String title,
            String trainerName,
            LocalDateTime startAt,
            Integer capacity,
            String description,
            String eventKind,
            String priceMode,
            BigDecimal price) {
        this(
                schoolId,
                title,
                trainerName,
                startAt,
                capacity,
                description,
                eventKind,
                priceMode,
                price,
                false,
                null,
                null,
                null,
                0,
                1,
                null,
                null);
    }

    public TrainingCreateRequest(
            Long schoolId,
            String title,
            String trainerName,
            LocalDateTime startAt,
            Integer capacity,
            String description,
            String eventKind,
            String priceMode,
            BigDecimal price,
            Boolean notifySchool,
            String locationAddress,
            Double latitude,
            Double longitude) {
        this(
                schoolId,
                title,
                trainerName,
                startAt,
                capacity,
                description,
                eventKind,
                priceMode,
                price,
                notifySchool,
                locationAddress,
                latitude,
                longitude,
                0,
                1,
                null,
                null);
    }

    @AssertTrue(message = "Both coordinates must be provided together")
    public boolean isLocationValid() {
        return (latitude == null) == (longitude == null);
    }

    @AssertTrue(message = "Paid training requires a price; other modes must have no price")
    public boolean isPriceValid() {
        return "PAID".equals(priceMode) ? price != null : price == null;
    }

    @AssertTrue(message = "Recurring trainings require a weekly interval")
    public boolean isRecurrenceValid() {
        int weeks = repeatEveryWeeks == null ? 0 : repeatEveryWeeks;
        int count = repeatCount == null ? 1 : repeatCount;
        if (additionalStarts != null && !additionalStarts.isEmpty()) {
            if (startAt == null || weeks != 0 || count != 1) return false;
            LocalDateTime previous = startAt;
            for (LocalDateTime next : additionalStarts) {
                if (next == null
                        || !next.isAfter(previous)
                        || !next.toLocalTime().equals(startAt.toLocalTime())) return false;
                previous = next;
            }
            return true;
        }
        return (weeks == 0 && count == 1) || (weeks > 0 && count >= 2);
    }

    public TrainingCreateRequest withStartAt(LocalDateTime startAt) {
        return new TrainingCreateRequest(
                schoolId,
                title,
                trainerName,
                startAt,
                capacity,
                description,
                eventKind,
                priceMode,
                price,
                notifySchool,
                locationAddress,
                latitude,
                longitude,
                0,
                1,
                durationMinutes,
                null);
    }
}
