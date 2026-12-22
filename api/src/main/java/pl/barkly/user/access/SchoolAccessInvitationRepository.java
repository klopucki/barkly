package pl.barkly.user.access;

import jakarta.persistence.LockModeType;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

interface SchoolAccessInvitationRepository extends JpaRepository<SchoolAccessInvitation, Long> {
    @Override
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<SchoolAccessInvitation> findById(Long id);

    boolean existsBySchoolIdAndInviteeUserIdAndStatus(
            Long schoolId, Long userId, AccessStatus status);

    Optional<SchoolAccessInvitation> findBySchoolIdAndInviteeUserId(Long schoolId, Long userId);

    long countByInviteeUserIdAndStatus(Long userId, AccessStatus status);

    List<SchoolAccessInvitation> findAllBySchoolId(Long schoolId);

    @Query(
            "select u.id from SchoolAccessInvitation i join UserEntity u on u.id = i.inviteeUserId"
                    + " where i.schoolId = :schoolId and i.status ="
                    + " pl.barkly.user.access.AccessStatus.ACCEPTED and u.active = true")
    List<Long> findAcceptedManagerIds(Long schoolId);

    List<SchoolAccessInvitation> findAllByInviteeUserIdAndStatus(Long userId, AccessStatus status);
}
