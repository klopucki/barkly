package pl.barkly.training.persistence;

import jakarta.persistence.LockModeType;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import pl.barkly.home.HomeSummary.SchoolTraining;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface TrainingRepository extends JpaRepository<TrainingEntity, Long> {

    @Query(
            """
            select training from TrainingEntity training
            where training.deletedAt is null
            order by training.startAt desc, training.id desc
            """)
    List<TrainingEntity> findAllActiveOrdered();

    @Query(
            """
            select new pl.barkly.home.HomeSummary$SchoolTraining(t.id, t.title, t.startAt, t.capacity, count(b.id), s.id, s.name)
            from TrainingEntity t join SchoolEntity s on s.id = t.schoolId
            left join BookingEntity b on b.trainingId = t.id and b.deletedAt is null
            where t.deletedAt is null and t.startAt >= :now and
              ((s.owner.id = :userId and s.owner.role in (pl.barkly.user.UserRole.SCHOOL_ADMIN, pl.barkly.user.UserRole.SUPER_ADMIN)) or exists (select i.id from SchoolAccessInvitation i
                where i.schoolId = s.id and i.inviteeUserId = :userId and i.status = pl.barkly.user.access.AccessStatus.ACCEPTED))
            group by t.id, t.title, t.startAt, t.capacity, s.id, s.name
            order by t.startAt asc, t.id asc
            """)
    List<SchoolTraining> findUpcomingForManagedSchools(
            Long userId, LocalDateTime now, Pageable pageable);

    @Query(
            """
            select new pl.barkly.home.HomeSummary$SchoolTraining(t.id, t.title, t.startAt, t.capacity, count(b.id), s.id, s.name)
            from TrainingEntity t join SchoolEntity s on s.id = t.schoolId
            left join BookingEntity b on b.trainingId = t.id and b.deletedAt is null
            where t.deletedAt is null and t.startAt >= :now and s.id = :schoolId and
              ((s.owner.id = :userId and s.owner.role in (pl.barkly.user.UserRole.SCHOOL_ADMIN, pl.barkly.user.UserRole.SUPER_ADMIN)) or exists (select i.id from SchoolAccessInvitation i
                where i.schoolId = s.id and i.inviteeUserId = :userId and i.status = pl.barkly.user.access.AccessStatus.ACCEPTED))
            group by t.id, t.title, t.startAt, t.capacity, s.id, s.name
            order by t.startAt asc, t.id asc
            """)
    List<SchoolTraining> findUpcomingForManagedSchool(
            Long userId, Long schoolId, LocalDateTime now, Pageable pageable);

    List<TrainingEntity>
            findBySchoolIdAndDeletedAtIsNullAndStartAtGreaterThanEqualAndStartAtLessThanOrderByStartAt(
                    Long schoolId, LocalDateTime from, LocalDateTime to);

    boolean existsByImageKeyAndDeletedAtIsNull(String imageKey);

    Optional<TrainingEntity> findByIdAndDeletedAtIsNull(Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from TrainingEntity t where t.id = :id and t.deletedAt is null")
    Optional<TrainingEntity> findActiveForUpdate(Long id);

    List<TrainingEntity> findAllByIdInAndDeletedAtIsNull(List<Long> ids);

    @Query(
            "select t from TrainingEntity t where t.seriesId = :seriesId and t.deletedAt is null"
                    + " and t.startAt >= :from order by t.startAt, t.id")
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    List<TrainingEntity> findFutureSeriesForUpdate(String seriesId, LocalDateTime from);

    @Query(
            """
            select training from TrainingEntity training
            where training.deletedAt is null
              and (:query = '' or lower(training.title) like lower(concat('%', :query, '%'))
                   or lower(training.trainerName) like lower(concat('%', :query, '%'))
                   or lower(training.locationAddress) like lower(concat('%', :query, '%')))
              and (:upcomingOnly = false or training.startAt >= :now)
            """)
    Page<TrainingEntity> search(
            @Param("query") String query,
            boolean upcomingOnly,
            LocalDateTime now,
            Pageable pageable);

    @Query(
            """
            select training from TrainingEntity training
            where training.deletedAt is null and training.id in :ids
              and (:query = '' or lower(training.title) like lower(concat('%', :query, '%')) or lower(training.trainerName) like lower(concat('%', :query, '%')) or lower(training.locationAddress) like lower(concat('%', :query, '%')))
              and (:upcomingOnly = false or training.startAt >= :now)
            """)
    Page<TrainingEntity> searchFavorites(
            @Param("query") String query,
            @Param("ids") List<Long> ids,
            boolean upcomingOnly,
            LocalDateTime now,
            Pageable pageable);

    @Query(
            """
            select t from TrainingEntity t
            where t.deletedAt is null and t.schoolId in :schoolIds
              and (:query = '' or lower(t.title) like lower(concat('%', :query, '%'))
                   or lower(t.trainerName) like lower(concat('%', :query, '%'))
                   or lower(t.locationAddress) like lower(concat('%', :query, '%')))
              and (:upcomingOnly = false or t.startAt >= :now)
            """)
    Page<TrainingEntity> searchFavoriteSchools(
            String query,
            List<Long> schoolIds,
            boolean upcomingOnly,
            LocalDateTime now,
            Pageable pageable);

    @Query(
            """
            select t from TrainingEntity t
            where t.deletedAt is null and t.schoolId in :schoolIds and t.id in :ids
              and (:query = '' or lower(t.title) like lower(concat('%', :query, '%'))
                   or lower(t.trainerName) like lower(concat('%', :query, '%'))
                   or lower(t.locationAddress) like lower(concat('%', :query, '%')))
              and (:upcomingOnly = false or t.startAt >= :now)
            """)
    Page<TrainingEntity> searchFavoriteTrainingsInSchools(
            String query,
            List<Long> ids,
            List<Long> schoolIds,
            boolean upcomingOnly,
            LocalDateTime now,
            Pageable pageable);

    @Query(
            """
            select training from TrainingEntity training
            where training.deletedAt is null
              and training.schoolId in :schoolIds
              and training.startAt >= :now
            """)
    Page<TrainingEntity> findCommunityFeed(
            @Param("schoolIds") List<Long> schoolIds,
            @Param("now") LocalDateTime now,
            Pageable pageable);
}
