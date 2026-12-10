// A small stand-in for D1 over Node's built-in SQLite, so the request handler can run in-process
// with faults injected (a daily cap, a write failing half-way through a transaction). The real
// runtime is covered by e2e.test.mjs; this only adds what the real one cannot be made to do.
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const migrations = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "migrations");

export function createD1() {
  const db = new DatabaseSync(":memory:");
  for (const file of fs.readdirSync(migrations).sort()) db.exec(fs.readFileSync(path.join(migrations, file), "utf8"));
  const d1 = {
    sqlite: db,
    fail: null, // (sql, params) => Error | null
    statements: 0,
    prepare(sql) { return new Statement(d1, sql, []); },
    async batch(statements) {
      db.exec("BEGIN");
      try {
        const results = statements.map(statement => statement.runSync());
        db.exec("COMMIT");
        return results;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    }
  };
  return d1;
}

const plain = row => (row ? { ...row } : null);

class Statement {
  constructor(d1, sql, params) {
    this.d1 = d1;
    this.sql = sql;
    this.params = params;
  }

  bind(...params) { return new Statement(this.d1, this.sql, params); }

  check() {
    this.d1.statements += 1;
    const error = this.d1.fail?.(this.sql, this.params);
    if (error) throw error;
  }

  wrap(fn) {
    this.check();
    try {
      return fn(this.d1.sqlite.prepare(this.sql));
    } catch (error) {
      throw new Error(`D1_ERROR: ${error.message}`);
    }
  }

  runSync() {
    return this.wrap(statement => {
      const info = statement.run(...this.params);
      return { success: true, meta: { changes: Number(info.changes), size_after: 4096 } };
    });
  }

  async first(column) {
    const row = this.wrap(statement => plain(statement.get(...this.params)));
    return column ? row?.[column] ?? null : row;
  }

  async all() { return { results: this.wrap(statement => statement.all(...this.params).map(plain)), meta: {} }; }

  async run() { return this.runSync(); }

  async raw() { return this.wrap(statement => statement.all(...this.params).map(row => Object.values(row))); }
}
