-- One row per guest village. No periodic updates while a player is away.
CREATE TABLE villages (
  session_hash TEXT PRIMARY KEY NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL
) WITHOUT ROWID;
