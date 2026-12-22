package pl.barkly.user;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "app_user")
public class UserEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String email;

    @Column(nullable = false)
    private String passwordHash;

    @Column(nullable = false)
    private String displayName;

    @Column(name = "profile_image_key")
    private String profileImageKey;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private UserRole role;

    @Column(nullable = false)
    private boolean active = true;

    @Column(nullable = false)
    private long securityVersion;

    public boolean isActive() {
        return active;
    }

    public long getSecurityVersion() {
        return securityVersion;
    }

    public void updateAccess(UserRole role, boolean active) {
        if (this.role != role || this.active != active) {
            securityVersion++;
        }
        this.role = role;
        this.active = active;
    }

    protected UserEntity() {}

    public UserEntity(String email, String passwordHash, String displayName, UserRole role) {
        this.email = email;
        this.passwordHash = passwordHash;
        this.displayName = displayName;
        this.role = role;
    }

    public Long getId() {
        return id;
    }

    public String getEmail() {
        return email;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public String getDisplayName() {
        return displayName;
    }

    public String getProfileImageKey() {
        return profileImageKey;
    }

    public void updateDisplayName(String displayName) {
        this.displayName = displayName;
    }

    public void updateProfileImage(String profileImageKey) {
        this.profileImageKey = profileImageKey;
    }

    public UserRole getRole() {
        return role;
    }

    public void promoteToSchoolAdmin() {
        if (role == UserRole.USER) {
            role = UserRole.SCHOOL_ADMIN;
        }
    }

    public void makeSuperAdmin() {
        role = UserRole.SUPER_ADMIN;
    }
}
