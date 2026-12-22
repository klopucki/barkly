package pl.barkly.training.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.mockito.Mockito.*;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import pl.barkly.dog.DogRepository;
import pl.barkly.notification.NotificationService;
import pl.barkly.school.SchoolService;
import pl.barkly.training.persistence.BookingRepository;
import pl.barkly.training.persistence.TrainingRepository;
import pl.barkly.user.UserService;
import pl.barkly.user.access.SharedAccessService;

import java.util.Optional;

class BookingCommandServiceTest {
    @Test
    void missingTrainingReturnsNotFoundWithoutCreatingABooking() {
        var trainings = mock(TrainingRepository.class);
        var bookings = mock(BookingRepository.class);
        var service =
                new BookingCommandService(
                        trainings,
                        bookings,
                        mock(SchoolService.class),
                        mock(DogRepository.class),
                        mock(UserService.class),
                        mock(NotificationService.class),
                        mock(SharedAccessService.class));
        when(trainings.findActiveForUpdate(99L)).thenReturn(Optional.empty());

        var failure = catchThrowable(() -> service.book(99L, null));

        assertThat(failure)
                .isInstanceOfSatisfying(
                        ResponseStatusException.class,
                        exception ->
                                assertThat(exception.getStatusCode())
                                        .isEqualTo(HttpStatus.NOT_FOUND));
        verifyNoInteractions(bookings);
    }
}
