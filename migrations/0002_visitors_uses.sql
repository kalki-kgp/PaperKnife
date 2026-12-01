-- New vs returning visits, and tool results (see worker/index.ts). One row per combination.
CREATE TABLE IF NOT EXISTS visitors (
  day       TEXT    NOT NULL,           -- YYYY-MM-DD, UTC
  repeat    INTEGER NOT NULL,           -- 1 when this device opened PaperKnife before
  ref       TEXT    NOT NULL DEFAULT '',-- linking site's hostname
  installed INTEGER NOT NULL DEFAULT 0, -- 1 when running as the installed app
  n         INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, repeat, ref, installed)
);

CREATE TABLE IF NOT EXISTS uses (
  day       TEXT    NOT NULL,           -- YYYY-MM-DD, UTC
  path      TEXT    NOT NULL,           -- the tool's route, or '(other)'
  event     TEXT    NOT NULL,           -- 'done' (result produced) or 'saved' (downloaded or shared)
  installed INTEGER NOT NULL DEFAULT 0,
  n         INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, path, event, installed)
);
