ALTER TABLE people
  ADD COLUMN authenticator text,
  ADD COLUMN last_step bigint,
  ADD COLUMN recovery text[] NOT NULL DEFAULT '{}',
  ADD CONSTRAINT factor_state CHECK ((authenticator IS NULL) = (last_step IS NULL));
