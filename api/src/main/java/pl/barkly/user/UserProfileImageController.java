package pl.barkly.user;

import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import pl.barkly.training.image.TrainingImageStorage;
import pl.barkly.user.api.CurrentUserResponse;

import java.util.concurrent.TimeUnit;

@RestController
class UserProfileImageController {
    private final UserService users;
    private final TrainingImageStorage imageStorage;

    UserProfileImageController(UserService users, TrainingImageStorage imageStorage) {
        this.users = users;
        this.imageStorage = imageStorage;
    }

    @PostMapping(path = "/api/auth/me/image", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    CurrentUserResponse upload(@RequestParam("image") MultipartFile image) {
        return users.updateProfileImage(image, imageStorage);
    }

    @DeleteMapping("/api/auth/me/image")
    CurrentUserResponse remove() {
        return users.removeProfileImage(imageStorage);
    }

    @GetMapping("/api/profile-images/{key}")
    ResponseEntity<Resource> load(@PathVariable String key) {
        return ResponseEntity.ok()
                .contentType(MediaType.IMAGE_JPEG)
                .cacheControl(CacheControl.maxAge(365, TimeUnit.DAYS).cachePublic().immutable())
                .body(users.loadProfileImage(key, imageStorage));
    }
}
