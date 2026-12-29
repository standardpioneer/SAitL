-- What the person last asked for, kept before any model is called.
ALTER TABLE runs ADD COLUMN advice TEXT NOT NULL DEFAULT '';
