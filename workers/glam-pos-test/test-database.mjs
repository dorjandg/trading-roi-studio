import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

export function database() {
  const raw = new DatabaseSync(':memory:');
  raw.exec(`
    CREATE TABLE mock_inventory (
      barcode TEXT PRIMARY KEY, color TEXT NOT NULL, size TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity >= 0), price_cents INTEGER NOT NULL
    );
    CREATE TABLE sync_log (id INTEGER PRIMARY KEY, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, status TEXT NOT NULL);
    INSERT INTO mock_inventory VALUES ('MOCK-001','Black','75B',5,2990), ('MOCK-002','Black','80B',0,2990), ('MOCK-003','Ivory','75B',3,2990);
  `);
  raw.exec(readFileSync(new URL('migrations/0001-mock-sync.sql', import.meta.url), 'utf8'));
  function wrap(sql, args = []) {
    const statement = raw.prepare(sql);
    return {
      bind: (...values) => wrap(sql, values),
      all: async () => ({ results: statement.all(...args).map(row => ({ ...row })) }),
      first: async () => statement.get(...args) ?? null,
      run: async () => statement.run(...args)
    };
  }
  return { prepare: wrap, raw };
}
