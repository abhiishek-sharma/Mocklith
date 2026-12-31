import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { deflateRawSync } from "node:zlib";
import { boardKey, jobBoardSystems, type JobBoard } from "./job-boards";
import type { JobPosting } from "./job-search";

const minute = 60_000;
const hour = 60 * minute;
export const employerTick = 10_000;
export const employerRetention = 48 * hour;
const boardsPerTick = 16;
const boardsPerSystem = 4;

export type BoardClaim = { id: string; lease: string; failures: number; etag: string | null };
type BoardResult =
  | { jobs: JobPosting[]; complete: boolean; etag?: string }
  | { unchanged: true }
  | { failed: true; retryAt?: number };

export class EmployerIndex {
  private readonly db: DatabaseSync;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA busy_timeout = 3000;
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS boards (
        id TEXT PRIMARY KEY, system TEXT NOT NULL, settings TEXT NOT NULL, due INTEGER NOT NULL,
        confirmed INTEGER NOT NULL DEFAULT 0, checked INTEGER NOT NULL DEFAULT 0, complete INTEGER NOT NULL DEFAULT 0,
        etag TEXT, failures INTEGER NOT NULL DEFAULT 0, lease TEXT, lease_until INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS boards_system_due ON boards(system, due, id);
      CREATE INDEX IF NOT EXISTS boards_lease ON boards(lease_until);
      CREATE TABLE IF NOT EXISTS listings (
        board TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE, id TEXT NOT NULL,
        posting TEXT NOT NULL, description BLOB, published INTEGER, first_seen INTEGER NOT NULL, seen INTEGER NOT NULL,
        PRIMARY KEY (board, id)
      ) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS listings_published ON listings(published);
      CREATE TABLE IF NOT EXISTS cooldown (system TEXT PRIMARY KEY, until_ms INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS scheduler (id INTEGER PRIMARY KEY CHECK (id = 1), next_tick INTEGER NOT NULL);
      INSERT OR IGNORE INTO scheduler VALUES (1, 0);
    `);
  }

  private transaction<T>(write: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = write();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  syncBoards(boards: JobBoard[], now: number) {
    const ids = new Set(boards.map(boardKey));
    const register = this.db.prepare(`
      INSERT INTO boards(id, system, settings, due) VALUES (?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        due = MIN(boards.due, excluded.due), settings = excluded.settings, etag = NULL,
        complete = 0, lease = NULL, lease_until = 0
      WHERE boards.settings <> excluded.settings
    `);
    const remove = this.db.prepare("DELETE FROM boards WHERE id = ?");
    const clearDescriptions = this.db.prepare("UPDATE listings SET description = NULL WHERE board = ? AND description IS NOT NULL");
    this.transaction(() => {
      for (const { id } of this.db.prepare("SELECT id FROM boards").all()) {
        if (!ids.has(id as string)) remove.run(id as string);
      }
      for (const board of boards) {
        const id = boardKey(board);
        const settings = JSON.stringify([board.slug, board.employer, !!board.priority, !!board.indiaOnly, !!board.metadataOnly]);
        const change = register.run(id, board.system, settings, board.priority ? now - 1 : now);
        if (change.changes && board.metadataOnly) clearDescriptions.run(id);
      }
      // Bring forward first checks scheduled by older versions. Refreshes and retries keep their due times.
      this.db.prepare("UPDATE boards SET due = ? WHERE checked = 0 AND due > ?").run(now, now);
    });
  }

  claim(now: number): BoardClaim[] {
    return this.transaction(() => {
      const tick = this.db.prepare("UPDATE scheduler SET next_tick = ? WHERE next_tick <= ?").run(now + employerTick, now);
      if (!tick.changes || this.db.prepare("SELECT 1 FROM boards WHERE lease_until > ? LIMIT 1").get(now)) return [];
      const due = this.db.prepare(`
        SELECT id, etag, failures, due FROM boards
        WHERE system = ? AND due <= ? AND lease_until <= ?
          AND COALESCE((SELECT until_ms FROM cooldown WHERE system = boards.system), 0) <= ?
        ORDER BY due, id LIMIT ?
      `);
      const eligible = jobBoardSystems.flatMap((system) => {
        const batch = due.all(system, now, now, now, boardsPerSystem) as (Omit<BoardClaim, "lease"> & { due: number })[];
        return batch.map(({ due, ...board }, slot) => ({ board, due, slot }));
      }).sort((left, right) => left.slot - right.slot || left.due - right.due)
        .slice(0, boardsPerTick).map(({ board }) => board);
      const mark = this.db.prepare("UPDATE boards SET lease = ?, lease_until = ? WHERE id = ?");
      return eligible.map((board) => {
        const lease = randomUUID();
        mark.run(lease, now + 2 * minute, board.id);
        return { ...board, lease };
      });
    });
  }

  finish(board: JobBoard, claim: BoardClaim, result: BoardResult, now: number) {
    const interval = board.priority ? 4 * hour : 24 * hour;
    const listing = "jobs" in result ? result.jobs.map(({ description, ...job }) => ({
      job, description: description && !board.metadataOnly ? deflateRawSync(description) : null,
    })) : [];
    this.transaction(() => {
      const { id, lease, failures } = claim;
      if ("failed" in result) {
        const retry = Math.max(result.retryAt ?? 0, now + Math.min(6 * 60, 2 ** (failures + 1)) * minute);
        const changed = this.db.prepare(`
          UPDATE boards SET due = ?, checked = ?, failures = failures + 1, lease = NULL, lease_until = 0
          WHERE id = ? AND lease = ?
        `).run(retry, now, id, lease);
        if (changed.changes && result.retryAt) this.db.prepare(`
          INSERT INTO cooldown VALUES (?, ?) ON CONFLICT(system) DO UPDATE SET until_ms = MAX(until_ms, excluded.until_ms)
        `).run(board.system, result.retryAt);
        return;
      }

      if ("unchanged" in result) {
        this.db.prepare(`
          UPDATE boards SET due = ?, checked = ?, confirmed = ?, failures = 0, lease = NULL, lease_until = 0
          WHERE id = ? AND lease = ?
        `).run(now + interval, now, now, id, lease);
        return;
      }

      const updated = this.db.prepare(`
        UPDATE boards SET due = ?, checked = ?, confirmed = ?, complete = ?, etag = ?,
          failures = 0, lease = NULL, lease_until = 0 WHERE id = ? AND lease = ?
      `).run(now + interval, now, now, Number(result.complete), result.etag ?? null, id, lease);
      if (!updated.changes) return;
      const upsert = this.db.prepare(`
        INSERT INTO listings VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(board, id) DO UPDATE SET posting = excluded.posting, description = excluded.description,
          published = excluded.published, seen = excluded.seen
      `);
      for (const { job, description } of listing) {
        upsert.run(id, job.id, JSON.stringify(job), description, job.publishedAt ?? null, now, now);
      }
      if (result.complete) this.db.prepare("DELETE FROM listings WHERE board = ? AND seen <> ?").run(id, now);
      else this.db.prepare("DELETE FROM listings WHERE board = ? AND seen < ?").run(id, now - employerRetention);
    });
  }

  hasConfirmedBoards(now: number): boolean {
    return !!this.db.prepare("SELECT 1 FROM boards WHERE confirmed > 0 AND confirmed >= ? LIMIT 1").get(now - employerRetention);
  }

  snapshot(now: number, postedAfter?: number) {
    const cutoff = now - employerRetention;
    const freshness = "boards.confirmed >= ? AND (boards.complete = 1 OR listings.seen >= ?)";
    const rows = postedAfter === undefined
      ? this.db.prepare(`SELECT board, posting, first_seen FROM listings JOIN boards ON boards.id = board WHERE ${freshness}`)
        .iterate(cutoff, cutoff)
      : this.db.prepare(`SELECT board, posting, first_seen FROM listings JOIN boards ON boards.id = board WHERE published >= ? AND ${freshness}`)
        .iterate(postedAfter, cutoff, cutoff);
    const jobs = Array.from(rows, ({ board, posting, first_seen }) => ({
      ...JSON.parse(posting as string) as JobPosting, employerBoardKey: board as string, firstSeenAt: first_seen as number,
    }));
    const counts = this.db.prepare(`
      SELECT COUNT(*) AS total,
        COUNT(CASE WHEN confirmed > 0 AND confirmed >= ? THEN 1 END) AS read,
        COUNT(CASE WHEN checked = 0 THEN 1 END) AS pending FROM boards
    `).get(cutoff) as { total: number; read: number; pending: number };
    return { jobs, total: counts.total, read: counts.read, loading: counts.pending > 0 };
  }

  description(board: string, id: string) {
    return this.db.prepare("SELECT description FROM listings WHERE board = ? AND id = ?").get(board, id)?.description as Uint8Array | null | undefined;
  }

  listingsIfConfirmed(board: string, now: number): string[] | undefined {
    const answer = this.db.prepare("SELECT complete FROM boards WHERE id = ? AND confirmed >= ?").get(board, now - employerRetention);
    if (!answer?.complete) return;
    return this.db.prepare("SELECT id FROM listings WHERE board = ?").all(board).map(({ id }) => id as string);
  }

  close() {
    this.db.close();
  }
}
