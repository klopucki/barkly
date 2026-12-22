ALTER TABLE training
    ADD COLUMN created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX training_active_created_idx
    ON training (created_at DESC, id DESC)
    WHERE deleted_at IS NULL;
