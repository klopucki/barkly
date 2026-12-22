ALTER TABLE app_user
    ADD COLUMN profile_image_key VARCHAR(255);

CREATE INDEX app_user_profile_image_key_idx
    ON app_user (profile_image_key)
    WHERE profile_image_key IS NOT NULL;
