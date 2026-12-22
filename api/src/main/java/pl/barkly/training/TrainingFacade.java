package pl.barkly.training;

import pl.barkly.query.PageResponse;
import pl.barkly.training.api.BookingCreateRequest;
import pl.barkly.training.api.BookingResponse;
import pl.barkly.training.api.MyTrainingBookingResponse;
import pl.barkly.training.api.TrainingCreateRequest;
import pl.barkly.training.api.TrainingResponse;

import java.util.List;

public interface TrainingFacade {
    List<TrainingResponse> findTrainings();

    List<TrainingResponse> findSchoolSchedule(
            Long schoolId, java.time.LocalDateTime from, java.time.LocalDateTime to);

    PageResponse<TrainingResponse> searchTrainings(
            String query,
            int page,
            int size,
            boolean favoritesOnly,
            boolean favoriteSchoolsOnly,
            boolean subscribedSchoolsOnly,
            boolean upcomingOnly);

    PageResponse<TrainingResponse> findCommunityTrainings(int page, int size);

    TrainingResponse findTraining(Long id);

    TrainingResponse createTraining(TrainingCreateRequest request);

    TrainingResponse updateTraining(
            Long id, TrainingCreateRequest request, boolean allFuture, boolean wholeSeries);

    BookingResponse bookTraining(Long trainingId, BookingCreateRequest request);

    BookingResponse quickBookTraining(Long trainingId, Long dogId);

    BookingResponse decideBooking(Long bookingId, String status);

    List<BookingResponse> findBookings(Long trainingId);

    List<MyTrainingBookingResponse> findMyBookings();

    void deleteTraining(Long id, boolean allFuture, boolean wholeSeries, String message);

    void deleteBooking(Long id);

    void deleteBookingAsManager(Long id);

    TrainingResponse togglePaw(Long id);
}
