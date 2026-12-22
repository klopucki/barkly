package pl.barkly.training;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import pl.barkly.query.PageResponse;
import pl.barkly.school.SchoolService;
import pl.barkly.training.api.TrainingCreateRequest;
import pl.barkly.training.api.TrainingResponse;

import java.util.List;

@RestController
class TrainingController {

    private final TrainingFacade trainingFacade;

    private final SchoolService schoolService;

    TrainingController(TrainingFacade trainingFacade, SchoolService schoolService) {
        this.trainingFacade = trainingFacade;
        this.schoolService = schoolService;
    }

    @GetMapping("/api/trainings")
    List<TrainingResponse> findAll() {
        return trainingFacade.findTrainings();
    }

    @GetMapping("/api/my/schools/{schoolId}/schedule")
    List<TrainingResponse> schoolSchedule(
            @PathVariable Long schoolId,
            @RequestParam java.time.LocalDateTime from,
            @RequestParam java.time.LocalDateTime to) {
        schoolService.requireManagementAccess(schoolService.findEntityWithOwner(schoolId));
        return trainingFacade.findSchoolSchedule(schoolId, from, to);
    }

    @GetMapping("/api/query/trainings")
    PageResponse<TrainingResponse> search(
            @RequestParam(defaultValue = "") String query,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "false") boolean favoritesOnly,
            @RequestParam(defaultValue = "false") boolean favoriteSchoolsOnly,
            @RequestParam(defaultValue = "false") boolean subscribedSchoolsOnly,
            @RequestParam(defaultValue = "false") boolean upcomingOnly) {
        return trainingFacade.searchTrainings(
                query,
                page,
                size,
                favoritesOnly,
                favoriteSchoolsOnly,
                subscribedSchoolsOnly,
                upcomingOnly);
    }

    @GetMapping("/api/community/trainings")
    PageResponse<TrainingResponse> communityTrainings(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "6") int size) {
        return trainingFacade.findCommunityTrainings(page, size);
    }

    @GetMapping("/api/trainings/{id}")
    TrainingResponse findById(@PathVariable Long id) {
        return trainingFacade.findTraining(id);
    }

    @PostMapping("/api/trainings")
    TrainingResponse create(@Valid @RequestBody TrainingCreateRequest request) {
        return trainingFacade.createTraining(request);
    }

    @PutMapping("/api/trainings/{id}")
    TrainingResponse update(
            @PathVariable Long id,
            @RequestParam(defaultValue = "false") boolean allFuture,
            @RequestParam(defaultValue = "false") boolean wholeSeries,
            @Valid @RequestBody TrainingCreateRequest request) {
        return trainingFacade.updateTraining(id, request, allFuture, wholeSeries);
    }

    @DeleteMapping("/api/trainings/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteTraining(
            @PathVariable Long id,
            @RequestParam(defaultValue = "false") boolean allFuture,
            @RequestParam(defaultValue = "false") boolean wholeSeries,
            @Valid @RequestBody(required = false) CancellationMessage body) {
        trainingFacade.deleteTraining(
                id, allFuture, wholeSeries, body == null ? null : body.message());
    }

    record CancellationMessage(@jakarta.validation.constraints.Size(max = 1000) String message) {}

    @PutMapping("/api/trainings/{id}/paw")
    TrainingResponse togglePaw(@PathVariable Long id) {
        return trainingFacade.togglePaw(id);
    }
}
