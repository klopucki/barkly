package pl.barkly.training;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import pl.barkly.training.api.BookingCreateRequest;
import pl.barkly.training.api.BookingResponse;
import pl.barkly.training.api.MyTrainingBookingResponse;

import java.util.List;

@RestController
class BookingController {
    private final TrainingFacade trainingFacade;

    BookingController(TrainingFacade trainingFacade) {
        this.trainingFacade = trainingFacade;
    }

    @PostMapping("/api/trainings/{trainingId}/bookings")
    BookingResponse book(
            @PathVariable Long trainingId, @Valid @RequestBody BookingCreateRequest request) {
        return trainingFacade.bookTraining(trainingId, request);
    }

    @PostMapping("/api/trainings/{trainingId}/bookings/dogs/{dogId}")
    BookingResponse quickBook(@PathVariable Long trainingId, @PathVariable Long dogId) {
        return trainingFacade.quickBookTraining(trainingId, dogId);
    }

    record BookingDecision(String status) {}

    @PutMapping("/api/booking/{id}/decision")
    BookingResponse decide(@PathVariable Long id, @RequestBody BookingDecision decision) {
        return trainingFacade.decideBooking(id, decision.status());
    }

    @GetMapping("/api/trainings/{trainingId}/bookings")
    List<BookingResponse> findBookings(@PathVariable Long trainingId) {
        return trainingFacade.findBookings(trainingId);
    }

    @GetMapping("/api/my/bookings")
    List<MyTrainingBookingResponse> findMyBookings() {
        return trainingFacade.findMyBookings();
    }

    @DeleteMapping("/api/booking/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteBooking(@PathVariable Long id) {
        trainingFacade.deleteBooking(id);
    }

    @DeleteMapping("/api/booking/{id}/manager")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteBookingAsManager(@PathVariable Long id) {
        trainingFacade.deleteBookingAsManager(id);
    }
}
