import type { DatabaseSync } from 'node:sqlite'
import { plainLyrics } from '../shared/chords'

/**
 * SQL functions the schema needs. Song search indexes the words without chords
 * (so "grace" finds "gr[D]ace") and includes the second language. Registered on
 * every connection before anything else touches the songs table.
 */
export function registerFunctions(db: DatabaseSync): void {
  db.function('zamar_plain', { deterministic: true }, (lyrics: unknown, second: unknown) => {
    const a = plainLyrics(String(lyrics ?? ''))
    const b = second ? plainLyrics(String(second)) : ''
    return b ? `${a}\n${b}` : a
  })
}

// Each entry upgrades the database by one version. Never edit a released
// migration: add a new one. A backup is taken before any migration runs on
// an existing library.
export const MIGRATIONS: string[] = [
  // 1: first schema
  `
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

  CREATE TABLE import_batches (
    id INTEGER PRIMARY KEY,
    kind TEXT NOT NULL,
    label TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    bible_id TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    undone INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE songs (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL,
    author TEXT NOT NULL DEFAULT '',
    copyright TEXT NOT NULL DEFAULT '',
    ccli TEXT NOT NULL DEFAULT '',
    tags TEXT NOT NULL DEFAULT '',
    lyrics TEXT NOT NULL DEFAULT '',
    arrangement TEXT NOT NULL DEFAULT '',
    lines_per_slide INTEGER NOT NULL DEFAULT 2,
    import_batch_id INTEGER REFERENCES import_batches(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX songs_title ON songs(title COLLATE NOCASE);

  CREATE VIRTUAL TABLE songs_fts USING fts5(
    title, author, lyrics, content='songs', content_rowid='id',
    tokenize='unicode61 remove_diacritics 2', prefix='2 3'
  );
  CREATE TRIGGER songs_ai AFTER INSERT ON songs BEGIN
    INSERT INTO songs_fts(rowid, title, author, lyrics) VALUES (new.id, new.title, new.author, new.lyrics);
  END;
  CREATE TRIGGER songs_ad AFTER DELETE ON songs BEGIN
    INSERT INTO songs_fts(songs_fts, rowid, title, author, lyrics) VALUES ('delete', old.id, old.title, old.author, old.lyrics);
  END;
  CREATE TRIGGER songs_au AFTER UPDATE ON songs BEGIN
    INSERT INTO songs_fts(songs_fts, rowid, title, author, lyrics) VALUES ('delete', old.id, old.title, old.author, old.lyrics);
    INSERT INTO songs_fts(rowid, title, author, lyrics) VALUES (new.id, new.title, new.author, new.lyrics);
  END;

  CREATE TABLE song_versions (
    id INTEGER PRIMARY KEY,
    song_id INTEGER NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    saved_at TEXT NOT NULL DEFAULT (datetime('now')),
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    copyright TEXT NOT NULL,
    ccli TEXT NOT NULL,
    tags TEXT NOT NULL,
    lyrics TEXT NOT NULL,
    arrangement TEXT NOT NULL,
    lines_per_slide INTEGER NOT NULL
  );
  CREATE INDEX song_versions_song ON song_versions(song_id, id);

  CREATE TABLE services (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    date TEXT NOT NULL DEFAULT (date('now')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE service_items (
    id INTEGER PRIMARY KEY,
    service_id INTEGER NOT NULL REFERENCES services(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    ref_json TEXT NOT NULL,
    title TEXT NOT NULL
  );
  CREATE INDEX service_items_service ON service_items(service_id, position);
  `,
  // 2: pictures, videos and sound
  `
  CREATE TABLE media (
    id INTEGER PRIMARY KEY,
    file TEXT NOT NULL,
    kind TEXT NOT NULL,
    name TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'file',
    licence TEXT NOT NULL DEFAULT '',
    credit TEXT NOT NULL DEFAULT '',
    source_url TEXT NOT NULL DEFAULT '',
    free_to_use INTEGER NOT NULL DEFAULT 0,
    dim INTEGER NOT NULL DEFAULT 0,
    loop INTEGER NOT NULL DEFAULT 0,
    sound INTEGER NOT NULL DEFAULT 1,
    show_credit INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX media_created ON media(created_at DESC);
  `,
  // 3: slide shows brought in from PowerPoint, Keynote and PDF.
  // The 0.3 and 0.4 test builds each called their own change "2", so a library
  // opened by either one may have only one of the two tables: make sure of both.
  `
  CREATE TABLE IF NOT EXISTS presentations (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT '',
    mode TEXT NOT NULL,
    slides_json TEXT NOT NULL,
    notes_json TEXT NOT NULL DEFAULT '[]',
    search_text TEXT NOT NULL DEFAULT '',
    import_batch_id INTEGER REFERENCES import_batches(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS presentations_title ON presentations(title COLLATE NOCASE);
  CREATE TABLE IF NOT EXISTS media (
    id INTEGER PRIMARY KEY,
    file TEXT NOT NULL,
    kind TEXT NOT NULL,
    name TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'file',
    licence TEXT NOT NULL DEFAULT '',
    credit TEXT NOT NULL DEFAULT '',
    source_url TEXT NOT NULL DEFAULT '',
    free_to_use INTEGER NOT NULL DEFAULT 0,
    dim INTEGER NOT NULL DEFAULT 0,
    loop INTEGER NOT NULL DEFAULT 0,
    sound INTEGER NOT NULL DEFAULT 1,
    show_credit INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS media_created ON media(created_at DESC);
  `,
  // 4: version 2 songs: second language, chords and key, and song history for the CCLI report
  `
  ALTER TABLE songs ADD COLUMN lyrics2 TEXT NOT NULL DEFAULT '';
  ALTER TABLE songs ADD COLUMN song_key TEXT NOT NULL DEFAULT '';
  ALTER TABLE songs ADD COLUMN transpose INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE song_versions ADD COLUMN lyrics2 TEXT NOT NULL DEFAULT '';
  ALTER TABLE song_versions ADD COLUMN song_key TEXT NOT NULL DEFAULT '';
  ALTER TABLE song_versions ADD COLUMN transpose INTEGER NOT NULL DEFAULT 0;

  DROP TRIGGER IF EXISTS songs_ai;
  DROP TRIGGER IF EXISTS songs_ad;
  DROP TRIGGER IF EXISTS songs_au;
  INSERT INTO songs_fts(songs_fts) VALUES ('delete-all');
  INSERT INTO songs_fts(rowid, title, author, lyrics) SELECT id, title, author, zamar_plain(lyrics, lyrics2) FROM songs;
  CREATE TRIGGER songs_ai AFTER INSERT ON songs BEGIN
    INSERT INTO songs_fts(rowid, title, author, lyrics) VALUES (new.id, new.title, new.author, zamar_plain(new.lyrics, new.lyrics2));
  END;
  CREATE TRIGGER songs_ad AFTER DELETE ON songs BEGIN
    INSERT INTO songs_fts(songs_fts, rowid, title, author, lyrics) VALUES ('delete', old.id, old.title, old.author, zamar_plain(old.lyrics, old.lyrics2));
  END;
  CREATE TRIGGER songs_au AFTER UPDATE ON songs BEGIN
    INSERT INTO songs_fts(songs_fts, rowid, title, author, lyrics) VALUES ('delete', old.id, old.title, old.author, zamar_plain(old.lyrics, old.lyrics2));
    INSERT INTO songs_fts(rowid, title, author, lyrics) VALUES (new.id, new.title, new.author, zamar_plain(new.lyrics, new.lyrics2));
  END;

  CREATE TABLE song_usage (
    id INTEGER PRIMARY KEY,
    song_id INTEGER NOT NULL,
    used_at TEXT NOT NULL,
    service_id INTEGER,
    service_name TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL,
    author TEXT NOT NULL DEFAULT '',
    copyright TEXT NOT NULL DEFAULT '',
    ccli TEXT NOT NULL DEFAULT '',
    translated INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX song_usage_song ON song_usage(song_id, used_at);
  CREATE INDEX song_usage_date ON song_usage(used_at);
  `,
  // permissions and campuses: which campus a service list belongs to (none = the first one),
  // and "What changed" (who did what, when; the newest 1,000 are kept)
  `
  CREATE TABLE IF NOT EXISTS service_campus (
    service_id INTEGER PRIMARY KEY REFERENCES services(id) ON DELETE CASCADE,
    campus_id TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS change_log (
    id INTEGER PRIMARY KEY,
    at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    person TEXT NOT NULL DEFAULT '',
    action TEXT NOT NULL
  );
  `
]

export const SCHEMA_VERSION = MIGRATIONS.length

export function migrate(db: DatabaseSync, beforeUpgrade?: (toVersion: number) => void): number {
  registerFunctions(db)
  const { user_version: current } = db.prepare('PRAGMA user_version').get() as { user_version: number }
  if (current > SCHEMA_VERSION) {
    throw new Error(
      `This library was saved by a newer version of Zamar (data version ${current}). Please install the latest Zamar.`
    )
  }
  if (current === SCHEMA_VERSION) return current
  if (current > 0 && beforeUpgrade) beforeUpgrade(SCHEMA_VERSION)
  for (let v = current; v < SCHEMA_VERSION; v++) {
    db.exec('BEGIN')
    try {
      db.exec(MIGRATIONS[v])
      db.exec(`PRAGMA user_version = ${v + 1}`)
      db.exec('COMMIT')
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }
  return SCHEMA_VERSION
}
