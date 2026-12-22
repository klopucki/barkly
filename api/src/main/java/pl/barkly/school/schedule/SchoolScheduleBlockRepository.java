package pl.barkly.school.schedule;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

interface SchoolScheduleBlockRepository extends JpaRepository<SchoolScheduleBlock, Long> {
    List<SchoolScheduleBlock>
            findBySchoolIdAndStartAtGreaterThanEqualAndStartAtLessThanOrderByStartAt(
                    Long schoolId, LocalDateTime from, LocalDateTime to);

    Optional<SchoolScheduleBlock> findByIdAndSchoolId(Long id, Long schoolId);
}
