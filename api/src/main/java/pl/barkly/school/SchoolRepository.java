package pl.barkly.school;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface SchoolRepository extends JpaRepository<SchoolEntity, Long> {
    List<SchoolEntity> findAllByOrderByNameAsc();

    @Query(
            "select s from SchoolEntity s where exists (select sub.schoolId from SchoolSubscription"
                + " sub where sub.schoolId = s.id and sub.userId = :userId) order by s.name, s.id")
    List<SchoolEntity> findSubscribedByUserId(Long userId);

    List<SchoolEntity> findAllByOwnerIdOrderByNameAsc(Long ownerId);

    @Query(
            """
            select school from SchoolEntity school
            where school.owner.id = :userId or exists (
                select invitation.id from SchoolAccessInvitation invitation
                where invitation.schoolId = school.id and invitation.inviteeUserId = :userId
                  and invitation.status = pl.barkly.user.access.AccessStatus.ACCEPTED)
            order by school.name
            """)
    List<SchoolEntity> findAccessibleByUserId(Long userId);

    @Query(
            """
            select case when count(s) > 0 then true else false end from SchoolEntity s
            where (s.owner.id = :userId and s.owner.role in (pl.barkly.user.UserRole.SCHOOL_ADMIN, pl.barkly.user.UserRole.SUPER_ADMIN))
              or exists (select i.id from SchoolAccessInvitation i where i.schoolId = s.id
                  and i.inviteeUserId = :userId and i.status = pl.barkly.user.access.AccessStatus.ACCEPTED)
            """)
    boolean existsManagedByUserId(Long userId);

    @EntityGraph(attributePaths = "owner")
    Optional<SchoolEntity> findBySlug(String slug);

    @EntityGraph(attributePaths = "owner")
    Optional<SchoolEntity> findWithOwnerById(Long id);

    @Query(
            """
            select school from SchoolEntity school
            where :query = ''
               or lower(school.name) like lower(concat('%', :query, '%'))
               or lower(school.address) like lower(concat('%', :query, '%'))
               or lower(school.description) like lower(concat('%', :query, '%'))
               or lower(school.activities) like lower(concat('%', :query, '%'))
            """)
    Page<SchoolEntity> search(@Param("query") String query, Pageable pageable);

    @Query(
            """
            select school from SchoolEntity school
            where (:query = ''
               or lower(school.name) like lower(concat('%', :query, '%'))
               or lower(school.address) like lower(concat('%', :query, '%'))
               or lower(school.description) like lower(concat('%', :query, '%'))
               or lower(school.activities) like lower(concat('%', :query, '%')))
              and (:city = '' or lower(school.address) like lower(concat('%', :city, '%')))
            """)
    Page<SchoolEntity> search(
            @Param("query") String query, @Param("city") String city, Pageable pageable);

    @Query(
            """
            select school from SchoolEntity school
            where school.id in :ids and (:query = ''
               or lower(school.name) like lower(concat('%', :query, '%'))
               or lower(school.address) like lower(concat('%', :query, '%'))
               or lower(school.description) like lower(concat('%', :query, '%'))
               or lower(school.activities) like lower(concat('%', :query, '%')))
            """)
    Page<SchoolEntity> searchFavorites(
            @Param("query") String query, @Param("ids") List<Long> ids, Pageable pageable);

    @Query(
            """
            select school from SchoolEntity school
            where school.id in :ids
              and (:query = ''
               or lower(school.name) like lower(concat('%', :query, '%'))
               or lower(school.address) like lower(concat('%', :query, '%'))
               or lower(school.description) like lower(concat('%', :query, '%'))
               or lower(school.activities) like lower(concat('%', :query, '%')))
              and (:city = '' or lower(school.address) like lower(concat('%', :city, '%')))
            """)
    Page<SchoolEntity> searchFavorites(
            @Param("query") String query,
            @Param("city") String city,
            @Param("ids") List<Long> ids,
            Pageable pageable);
}
