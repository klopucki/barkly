package pl.barkly.school;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import pl.barkly.favorite.FavoriteService;
import pl.barkly.favorite.FavoriteType;
import pl.barkly.query.PageResponse;
import pl.barkly.school.api.SchoolCreateRequest;
import pl.barkly.school.api.SchoolImageResponse;
import pl.barkly.school.api.SchoolResponse;
import pl.barkly.user.UserEntity;
import pl.barkly.user.UserRole;
import pl.barkly.user.UserService;
import pl.barkly.user.access.SharedAccessService;

import java.text.Normalizer;
import java.util.List;

@Service
public class SchoolService {
    private final SchoolRepository schools;
    private final UserService users;
    private final SchoolImageRepository images;
    private final FavoriteService favorites;
    private final SharedAccessService sharedAccess;

    public SchoolService(
            SchoolRepository schools,
            UserService users,
            SchoolImageRepository images,
            FavoriteService favorites,
            SharedAccessService sharedAccess) {
        this.schools = schools;
        this.users = users;
        this.images = images;
        this.favorites = favorites;
        this.sharedAccess = sharedAccess;
    }

    @Transactional(readOnly = true)
    public List<SchoolResponse> findAll() {
        return schools.findAllByOrderByNameAsc().stream().map(this::response).toList();
    }

    @Transactional(readOnly = true)
    public PageResponse<SchoolResponse> search(
            String query, int page, int size, boolean favoritesOnly) {
        return search(query, "", page, size, favoritesOnly);
    }

    @Transactional(readOnly = true)
    public PageResponse<SchoolResponse> search(
            String query, String city, int page, int size, boolean favoritesOnly) {
        var pageable = pageRequest(page, size);
        if (!favoritesOnly)
            return PageResponse.from(
                    schools.search(normalizeQuery(query), normalizeQuery(city), pageable),
                    this::response);
        var ids = favorites.ids(FavoriteType.SCHOOL);
        if (ids.isEmpty())
            return new PageResponse<>(
                    List.of(), pageable.getPageNumber(), pageable.getPageSize(), 0, 0);
        return PageResponse.from(
                schools.searchFavorites(normalizeQuery(query), normalizeQuery(city), ids, pageable),
                this::response);
    }

    @Transactional(readOnly = true)
    public List<SchoolResponse> findSubscribed() {
        return schools.findSubscribedByUserId(users.currentUser().getId()).stream()
                .map(this::response)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<SchoolResponse> findMine() {
        var user = users.currentUser();
        return schools.findAccessibleByUserId(user.getId()).stream().map(this::response).toList();
    }

    @Transactional(readOnly = true)
    public SchoolResponse findBySlug(String slug) {
        SchoolEntity school = findEntityBySlug(slug);
        return response(school);
    }

    @Transactional
    public SchoolResponse create(SchoolCreateRequest request) {
        UserEntity owner = users.currentUser();
        if (owner.getRole() == UserRole.USER) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Only school administrators can create schools");
        }
        SchoolEntity school = schools.saveAndFlush(new SchoolEntity(request, owner));
        school.setGeneratedSlug(slugBase(school.getName()) + "-" + school.getId());
        return response(school);
    }

    @Transactional
    public SchoolResponse update(Long id, SchoolCreateRequest request) {
        SchoolEntity school = findEntityWithOwner(id);
        requireManagementAccess(school);
        school.update(request);
        return response(school);
    }

    @Transactional(readOnly = true)
    public SchoolEntity findEntityWithOwner(Long id) {
        return schools.findWithOwnerById(id)
                .orElseThrow(
                        () ->
                                new ResponseStatusException(
                                        HttpStatus.NOT_FOUND, "School not found"));
    }

    @Transactional(readOnly = true)
    public SchoolEntity findEntityBySlug(String slug) {
        return schools.findBySlug(slug)
                .orElseThrow(
                        () ->
                                new ResponseStatusException(
                                        HttpStatus.NOT_FOUND, "School not found"));
    }

    public void requireManagementAccess(SchoolEntity school) {
        UserEntity current = users.currentUser();
        if (sharedAccess.canManageSchool(school, current)) {
            return;
        }
        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You cannot manage this school");
    }

    public boolean canManage(SchoolEntity school, UserEntity user) {
        return sharedAccess.canManageSchool(school, user);
    }

    @Transactional
    public SchoolImageResponse addImage(
            Long schoolId,
            org.springframework.web.multipart.MultipartFile image,
            boolean gallery,
            pl.barkly.training.image.TrainingImageStorage storage) {
        SchoolEntity school = findEntityWithOwner(schoolId);
        requireManagementAccess(school);
        String key = storage.store(image);
        try {
            return SchoolImageResponse.from(
                    images.save(new SchoolImageEntity(school, key, gallery)));
        } catch (RuntimeException exception) {
            storage.delete(key);
            throw exception;
        }
    }

    @Transactional
    public void deleteImage(Long imageId, pl.barkly.training.image.TrainingImageStorage storage) {
        SchoolImageEntity image =
                images.findById(imageId)
                        .orElseThrow(
                                () ->
                                        new ResponseStatusException(
                                                HttpStatus.NOT_FOUND, "School image not found"));
        SchoolEntity school = findEntityWithOwner(image.getSchoolId());
        requireManagementAccess(school);
        if (imageId.equals(school.getProfileImageId())) school.setProfileImageId(null);
        if (imageId.equals(school.getHistoryImageId())) school.setHistoryImageId(null);
        images.delete(image);
        storage.delete(image.getImageKey());
    }

    @Transactional
    public SchoolResponse hideImageFromGallery(Long imageId) {
        var image =
                images.findById(imageId)
                        .orElseThrow(
                                () ->
                                        new ResponseStatusException(
                                                HttpStatus.NOT_FOUND, "School image not found"));
        var school = findEntityWithOwner(image.getSchoolId());
        requireManagementAccess(school);
        preserveImplicitProfile(school, imageId);
        image.hideFromGallery();
        return response(school);
    }

    @Transactional
    public SchoolResponse setHistoryImage(Long schoolId, Long imageId) {
        var school = findEntityWithOwner(schoolId);
        requireManagementAccess(school);
        if (imageId != null
                && images.findById(imageId)
                        .filter(image -> image.getSchoolId().equals(schoolId))
                        .isEmpty())
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "School image not found");
        preserveImplicitProfile(school, school.getHistoryImageId(), imageId);
        if (school.getHistoryImageId() != null) {
            images.findById(school.getHistoryImageId())
                    .ifPresent(SchoolImageEntity::hideFromGallery);
        }
        if (imageId != null) images.findById(imageId).ifPresent(SchoolImageEntity::hideFromGallery);
        school.setHistoryImageId(imageId);
        return response(school);
    }

    @Transactional
    public SchoolResponse setProfileImage(Long schoolId, Long imageId) {
        var school = findEntityWithOwner(schoolId);
        requireManagementAccess(school);
        if (imageId != null
                && images.findById(imageId)
                        .filter(image -> image.getSchoolId().equals(schoolId))
                        .isEmpty())
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "School image not found");
        if (school.getProfileImageId() != null) {
            images.findById(school.getProfileImageId())
                    .ifPresent(SchoolImageEntity::hideFromGallery);
        }
        if (imageId != null) images.findById(imageId).ifPresent(SchoolImageEntity::hideFromGallery);
        school.setProfileImageId(imageId);
        return response(school);
    }

    private void preserveImplicitProfile(SchoolEntity school, Long... imageIds) {
        if (school.getProfileImageId() != null) return;
        var firstVisible =
                images.findAllBySchool_IdOrderByIdAsc(school.getId()).stream()
                        .filter(SchoolImageEntity::isGalleryVisible)
                        .findFirst();
        if (firstVisible.isEmpty()) return;
        Long firstId = firstVisible.get().getId();
        for (Long imageId : imageIds) {
            if (firstId.equals(imageId)) {
                school.setProfileImageId(firstId);
                return;
            }
        }
    }

    private SchoolResponse response(SchoolEntity school) {
        var allImages = images.findAllBySchool_IdOrderByIdAsc(school.getId());
        var gallery =
                allImages.stream()
                        .filter(
                                image ->
                                        image.isGalleryVisible()
                                                && !image.getId().equals(school.getProfileImageId())
                                                && !image.getId()
                                                        .equals(school.getHistoryImageId()))
                        .map(SchoolImageResponse::from)
                        .toList();
        var allResponses = allImages.stream().map(SchoolImageResponse::from).toList();
        return new SchoolResponse(
                school.getId(),
                school.getName(),
                school.getSlug(),
                school.getAddress(),
                school.getKrs(),
                school.getDescription(),
                school.getActivities(),
                school.getPricing(),
                school.getHistory(),
                allResponses.stream()
                        .filter(image -> image.id().equals(school.getHistoryImageId()))
                        .map(SchoolImageResponse::imageKey)
                        .findFirst()
                        .orElse(null),
                allResponses.stream()
                        .filter(image -> image.id().equals(school.getProfileImageId()))
                        .map(SchoolImageResponse::imageKey)
                        .findFirst()
                        .orElseGet(
                                () ->
                                        allImages.stream()
                                                .filter(SchoolImageEntity::isGalleryVisible)
                                                .map(SchoolImageEntity::getImageKey)
                                                .findFirst()
                                                .orElse(null)),
                gallery);
    }

    private PageRequest pageRequest(int page, int size) {
        return PageRequest.of(
                Math.max(0, page), Math.clamp(size, 1, 50), Sort.by("name").ascending());
    }

    private String normalizeQuery(String query) {
        return query == null ? "" : query.trim();
    }

    private String slugBase(String name) {
        String normalized =
                Normalizer.normalize(name, Normalizer.Form.NFD)
                        .replaceAll("\\p{M}", "")
                        .toLowerCase()
                        .replaceAll("[^a-z0-9]+", "-")
                        .replaceAll("(^-+|-+$)", "");
        return normalized.isBlank() ? "szkola" : normalized;
    }
}
