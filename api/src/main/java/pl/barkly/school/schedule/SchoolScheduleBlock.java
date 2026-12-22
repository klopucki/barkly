package pl.barkly.school.schedule;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

@Entity
@Table(name = "school_schedule_block")
class SchoolScheduleBlock {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Long schoolId;
    private String title;
    private String trainerName;
    private LocalDateTime startAt;
    private Integer durationMinutes;

    protected SchoolScheduleBlock() {}

    SchoolScheduleBlock(Long schoolId, SchoolScheduleBlockController.BlockRequest request) {
        this.schoolId = schoolId;
        update(request);
    }

    void update(SchoolScheduleBlockController.BlockRequest request) {
        title = request.title().strip();
        trainerName = request.trainerName().strip();
        startAt = request.startAt();
        durationMinutes = request.durationMinutes();
    }

    LocalDateTime endAt() {
        return startAt.plusMinutes(durationMinutes);
    }

    SchoolScheduleBlockController.BlockResponse response() {
        return new SchoolScheduleBlockController.BlockResponse(
                id, schoolId, title, trainerName, startAt, durationMinutes);
    }
}
