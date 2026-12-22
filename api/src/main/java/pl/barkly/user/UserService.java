package pl.barkly.user;

import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import pl.barkly.training.image.TrainingImageStorage;
import pl.barkly.user.api.CurrentUserResponse;
import pl.barkly.user.api.RegisterRequest;

import java.util.Locale;
import java.util.Optional;

@Service
public class UserService {
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public UserService(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional
    public CurrentUserResponse register(RegisterRequest request) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        if (request.role() != UserRole.USER && request.role() != UserRole.SCHOOL_ADMIN) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Only USER and SCHOOL_ADMIN roles can be selected during registration");
        }
        if (userRepository.findByEmailIgnoreCase(email).isPresent()) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "An account with this email already exists");
        }
        UserEntity user =
                userRepository.save(
                        new UserEntity(
                                email,
                                passwordEncoder.encode(request.password()),
                                request.displayName().trim(),
                                request.role()));
        return CurrentUserResponse.from(user);
    }

    @Transactional(readOnly = true)
    public UserEntity currentUser() {
        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository
                .findByEmailIgnoreCase(email)
                .filter(UserEntity::isActive)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
    }

    @Transactional(readOnly = true)
    public Optional<UserEntity> optionalCurrentUser() {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null
                || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getName())) {
            return Optional.empty();
        }
        return userRepository
                .findByEmailIgnoreCase(authentication.getName())
                .filter(UserEntity::isActive);
    }

    @Transactional
    public CurrentUserResponse updateDisplayName(String displayName) {
        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        UserEntity user =
                userRepository
                        .findLockedByEmail(email)
                        .filter(UserEntity::isActive)
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        user.updateDisplayName(displayName);
        return CurrentUserResponse.from(user);
    }

    @Transactional
    public CurrentUserResponse updateProfileImage(
            MultipartFile image, TrainingImageStorage imageStorage) {
        UserEntity user = currentUserForUpdate();
        String previousKey = user.getProfileImageKey();
        String newKey = imageStorage.store(image);
        try {
            user.updateProfileImage(newKey);
            userRepository.saveAndFlush(user);
        } catch (RuntimeException exception) {
            imageStorage.delete(newKey);
            throw exception;
        }
        if (previousKey != null) imageStorage.delete(previousKey);
        return CurrentUserResponse.from(user);
    }

    @Transactional
    public CurrentUserResponse removeProfileImage(TrainingImageStorage imageStorage) {
        UserEntity user = currentUserForUpdate();
        String previousKey = user.getProfileImageKey();
        user.updateProfileImage(null);
        userRepository.saveAndFlush(user);
        if (previousKey != null) imageStorage.delete(previousKey);
        return CurrentUserResponse.from(user);
    }

    @Transactional(readOnly = true)
    public Resource loadProfileImage(String key, TrainingImageStorage imageStorage) {
        if (key == null
                || !key.matches("[A-Za-z0-9_-]+\\.(jpg|jpeg|png|webp)")
                || !userRepository.existsByProfileImageKey(key)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Profile image not found");
        }
        return imageStorage.load(key);
    }

    private UserEntity currentUserForUpdate() {
        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository
                .findLockedByEmail(email)
                .filter(UserEntity::isActive)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
    }

    @Transactional(readOnly = true)
    public CurrentUserResponse currentUserResponse() {
        return CurrentUserResponse.from(currentUser());
    }
}
