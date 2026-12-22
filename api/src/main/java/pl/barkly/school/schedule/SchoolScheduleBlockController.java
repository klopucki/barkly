package pl.barkly.school.schedule;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import pl.barkly.school.SchoolService;

import java.time.LocalDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/my/schools/{schoolId}/schedule-blocks")
class SchoolScheduleBlockController {
    private final SchoolScheduleBlockRepository blocks;
    private final SchoolService schools;

    SchoolScheduleBlockController(SchoolScheduleBlockRepository blocks, SchoolService schools) {
        this.blocks = blocks;
        this.schools = schools;
    }

    @GetMapping
    @Transactional(readOnly = true)
    List<BlockResponse> list(
            @PathVariable Long schoolId,
            @RequestParam LocalDateTime from,
            @RequestParam LocalDateTime to) {
        requireAccess(schoolId);
        if (!to.isAfter(from) || to.isAfter(from.plusDays(43))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid calendar range");
        }
        return blocks
                .findBySchoolIdAndStartAtGreaterThanEqualAndStartAtLessThanOrderByStartAt(
                        schoolId, from.minusDays(1), to)
                .stream()
                .filter(block -> block.endAt().isAfter(from))
                .map(SchoolScheduleBlock::response)
                .toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    BlockResponse create(@PathVariable Long schoolId, @Valid @RequestBody BlockRequest request) {
        requireAccess(schoolId);
        return blocks.save(new SchoolScheduleBlock(schoolId, request)).response();
    }

    @PutMapping("/{id}")
    @Transactional
    BlockResponse update(
            @PathVariable Long schoolId,
            @PathVariable Long id,
            @Valid @RequestBody BlockRequest request) {
        requireAccess(schoolId);
        var block = find(schoolId, id);
        block.update(request);
        return block.response();
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void delete(@PathVariable Long schoolId, @PathVariable Long id) {
        requireAccess(schoolId);
        blocks.delete(find(schoolId, id));
    }

    private SchoolScheduleBlock find(Long schoolId, Long id) {
        return blocks.findByIdAndSchoolId(id, schoolId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    private void requireAccess(Long schoolId) {
        schools.requireManagementAccess(schools.findEntityWithOwner(schoolId));
    }

    record BlockRequest(
            @NotBlank @Size(max = 200) String title,
            @NotBlank @Size(max = 200) String trainerName,
            @NotNull LocalDateTime startAt,
            @NotNull @Min(5) @Max(1440) Integer durationMinutes) {}

    record BlockResponse(
            Long id,
            Long schoolId,
            String title,
            String trainerName,
            LocalDateTime startAt,
            Integer durationMinutes) {}
}
