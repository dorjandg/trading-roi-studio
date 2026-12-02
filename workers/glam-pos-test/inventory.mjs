export class LabError extends Error {
  constructor(code, status = 400) {
    super(code);
    this.status = status;
  }
}

const variant = value => value.trim().toLowerCase();
const validField = (value, length) => typeof value === 'string' && value.trim().length > 0 && value.length <= length;

export function validateStock(records) {
  if (!Array.isArray(records) || records.length > 100) throw new LabError('invalid-records');
  const seen = new Set();
  return records.map(record => {
    const { barcode, color, size, quantity } = record ?? {};
    if (!validField(barcode, 64) || barcode !== barcode.trim() || seen.has(barcode) ||
        !validField(color, 80) || !validField(size, 80) ||
        !Number.isSafeInteger(quantity) || quantity < 0) throw new LabError('invalid-or-duplicate-stock');
    seen.add(barcode);
    return { barcode, color, size, quantity };
  });
}

export function plan(current, incoming) {
  const index = new Map();
  for (const record of current) {
    if (index.has(record.barcode)) throw new LabError('duplicate-catalog-barcode', 500);
    index.set(record.barcode, record);
  }
  return validateStock(incoming).map(({ barcode, color, size, quantity }) => {
    const old = index.get(barcode);
    if (!old) return { barcode, color, size, status: 'unmatched' };
    if (variant(old.color) !== variant(color) || variant(old.size) !== variant(size)) {
      return { barcode, color, size, status: 'variant-conflict', expectedColor: old.color, expectedSize: old.size };
    }
    const change = { barcode, color: old.color, size: old.size, before: old.quantity, after: quantity };
    if (old.quantity === quantity) return { ...change, status: 'unchanged' };
    const movement = quantity === 0 ? 'out-of-stock' : old.quantity === 0 ? 'restocked' : 'stock-change';
    return { ...change, status: 'update', movement };
  });
}

const fixture = [
  { barcode: 'MOCK-001', color: 'Black', size: '75B', quantity: 5 },
  { barcode: 'MOCK-002', color: 'Black', size: '80B', quantity: 0 },
  { barcode: 'MOCK-003', color: 'Ivory', size: '75B', quantity: 3 }
];

// Providers supply normalized fixture records. The Worker only instantiates the mock provider.
export const mockProvider = {
  async read() {
    return fixture.map((row, i) => ({ ...row, quantity: [0, 7, 3][i] })).concat([
      { barcode: 'MOCK-003-DEMO', color: 'Ivory', size: '80B', quantity: 2 }
    ]);
  },
  async reset() {
    return fixture.map(row => ({ ...row }));
  }
};

export async function readSnapshot(db) {
  const data = await db.prepare(`
    SELECT state.revision, stock.barcode, stock.color, stock.size, stock.quantity, stock.price_cents
    FROM mock_sync_state AS state LEFT JOIN mock_inventory AS stock ON 1 = 1
    WHERE state.id = 1 ORDER BY stock.barcode
  `).all();
  if (!data.results.length) throw new LabError('missing-sync-state', 503);
  const revision = data.results[0].revision;
  const inventory = data.results.filter(row => row.barcode !== null).map(({ revision: _, ...row }) => row);
  return { revision, inventory };
}

export async function preview(db, records) {
  const snapshot = await readSnapshot(db);
  return { ...snapshot, changes: plan(snapshot.inventory, records) };
}

const parseReceipt = row => ({ ...row, changes: JSON.parse(row.changes) });

export async function commitSync(db, { requestKey, revision, operation, records }) {
  if (typeof requestKey !== 'string' || !/^[a-f0-9-]{36}$/.test(requestKey) ||
      !Number.isSafeInteger(revision) || revision < 0) throw new LabError('invalid-sync-request');
  if (!['sync', 'reset'].includes(operation)) throw new LabError('invalid-operation');

  const normalized = validateStock(records);
  const bytes = new TextEncoder().encode(JSON.stringify([revision, operation, normalized]));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  const fingerprint = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
  const previous = () => db.prepare('SELECT * FROM mock_sync_receipts WHERE request_key = ?').bind(requestKey).first();
  function replay(row) {
    if (row.fingerprint !== fingerprint) throw new LabError('request-key-conflict', 409);
    return { ...parseReceipt(row), replayed: true };
  }
  const prior = await previous();
  if (prior) return replay(prior);
  const snapshot = await preview(db, normalized);
  if (snapshot.revision !== revision) {
    const concurrent = await previous();
    if (concurrent) return replay(concurrent);
    throw new LabError('stale-preview', 409);
  }
  // The receipt insert and its trigger are one SQLite statement. Every stock change,
  // history entry and revision advance either commits together or is rolled back.
  let inserted;
  try {
    inserted = await db.prepare(`
      INSERT INTO mock_sync_receipts (request_key, fingerprint, operation, revision, changes)
      SELECT ?, ?, ?, revision + 1, ? FROM mock_sync_state WHERE id = 1 AND revision = ?
      ON CONFLICT(request_key) DO NOTHING
      RETURNING *
    `).bind(requestKey, fingerprint, operation, JSON.stringify(snapshot.changes), revision).first();
  } catch (error) {
    if (String(error?.message).includes('stale mock inventory')) throw new LabError('stale-preview', 409);
    throw error;
  }
  if (inserted) return { ...parseReceipt(inserted), replayed: false };
  const concurrent = await previous();
  if (concurrent) return replay(concurrent);
  throw new LabError('stale-preview', 409);
}

export async function history(db) {
  const { results } = await db.prepare(`
    SELECT operation, revision, changes, created_at FROM mock_sync_receipts ORDER BY id DESC LIMIT 20
  `).all();
  return results.map(parseReceipt);
}

export async function diagnostics(db) {
  const { results } = await db.prepare('SELECT created_at, status FROM sync_log ORDER BY id DESC LIMIT 20').all();
  return results;
}
