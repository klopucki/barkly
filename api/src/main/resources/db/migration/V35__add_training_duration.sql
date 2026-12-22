ALTER TABLE training ADD COLUMN duration_minutes integer CHECK (duration_minutes BETWEEN 5 AND 1440);
