ALTER TABLE training
    ADD COLUMN series_id VARCHAR(36);

CREATE INDEX training_series_active_idx
    ON training (series_id, start_at)
    WHERE deleted_at IS NULL AND series_id IS NOT NULL;
