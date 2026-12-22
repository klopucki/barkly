package pl.barkly.training.application;

import org.springframework.stereotype.Service;

import pl.barkly.query.PageResponse;
import pl.barkly.training.TrainingFacade;
import pl.barkly.training.api.BookingCreateRequest;
import pl.barkly.training.api.BookingResponse;
import pl.barkly.training.api.MyTrainingBookingResponse;
import pl.barkly.training.api.TrainingCreateRequest;
import pl.barkly.training.api.TrainingResponse;

import java.util.List;

@Service
class TrainingFacadeImpl implements TrainingFacade {

    private final TrainingCommandService trainingCommandService;
    private final TrainingQueryService trainingQueryService;
    private final BookingCommandService bookingCommandService;
    private final BookingQueryService bookingQueryService;
    private final TrainingPawReactionService pawReactionService;

    TrainingFacadeImpl(
            TrainingCommandService trainingCommandService,
            TrainingQueryService trainingQueryService,
            BookingCommandService bookingCommandService,
            BookingQueryService bookingQueryService,
            TrainingPawReactionService pawReactionService) {
        this.trainingCommandService = trainingCommandService;
        this.trainingQueryService = trainingQueryService;
        this.bookingCommandService = bookingCommandService;
        this.bookingQueryService = bookingQueryService;
        this.pawReactionService = pawReactionService;
    }

    @Override
    public List<TrainingResponse> findTrainings() {
        return trainingQueryService.findAll();
    }

    @Override
    public List<TrainingResponse> findSchoolSchedule(
            Long schoolId, java.time.LocalDateTime from, java.time.LocalDateTime to) {
        return trainingQueryService.findSchoolSchedule(schoolId, from, to);
    }

    @Override
    public TrainingResponse findTraining(Long id) {
        return trainingQueryService.findById(id);
    }

    @Override
    public TrainingResponse createTraining(TrainingCreateRequest request) {
        return trainingCommandService.create(request);
    }

    @Override
    public PageResponse<TrainingResponse> searchTrainings(
            String query,
            int page,
            int size,
            boolean favoritesOnly,
            boolean favoriteSchoolsOnly,
            boolean subscribedSchoolsOnly,
            boolean upcomingOnly) {
        return trainingQueryService.search(
                query,
                page,
                size,
                favoritesOnly,
                favoriteSchoolsOnly,
                subscribedSchoolsOnly,
                upcomingOnly);
    }

    @Override
    public PageResponse<TrainingResponse> findCommunityTrainings(int page, int size) {
        return trainingQueryService.findCommunityFeed(page, size);
    }

    @Override
    public TrainingResponse updateTraining(
            Long id, TrainingCreateRequest request, boolean allFuture, boolean wholeSeries) {
        return trainingCommandService.update(id, request, allFuture, wholeSeries);
    }

    @Override
    public BookingResponse bookTraining(Long trainingId, BookingCreateRequest request) {
        return bookingCommandService.book(trainingId, request);
    }

    @Override
    public List<BookingResponse> findBookings(Long trainingId) {
        return bookingQueryService.findByTrainingId(trainingId);
    }

    @Override
    public void deleteTraining(Long id, boolean allFuture, boolean wholeSeries, String message) {
        trainingCommandService.deleteTraining(id, allFuture, wholeSeries, message);
    }

    @Override
    public void deleteBooking(Long id) {
        bookingCommandService.deleteBooking(id);
    }

    @Override
    public void deleteBookingAsManager(Long id) {
        bookingCommandService.deleteBookingAsManager(id);
    }

    @Override
    public List<MyTrainingBookingResponse> findMyBookings() {
        return bookingQueryService.findMine();
    }

    @Override
    public BookingResponse quickBookTraining(Long trainingId, Long dogId) {
        return bookingCommandService.quickBook(trainingId, dogId);
    }

    @Override
    public BookingResponse decideBooking(Long bookingId, String status) {
        return bookingCommandService.decideBooking(bookingId, status);
    }

    @Override
    public TrainingResponse togglePaw(Long id) {
        return pawReactionService.toggle(id);
    }
}
