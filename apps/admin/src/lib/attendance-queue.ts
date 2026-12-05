import type { AttendanceStatus } from "@sportdesk/contracts";

/**
 * Offline attendance saves for the coach portal, kept in IndexedDB so they survive closing the
 * app. Entries hold only what the API needs to replay the save (student IDs and statuses) plus a
 * batch name and start time for the coach to recognise the class. They are scoped to the coach
 * who saved them, so a shared device never shows or syncs another coach's records.
 */
export type QueuedAttendance = {
  sessionId: string;
  coachUserId: string;
  batchName: string;
  startsAt: string;
  records: { studentId: string; status: AttendanceStatus }[];
  queuedAt: string;
  /** Set when the server rejected a sync attempt; the entry waits for the coach to review it. */
  lastError?: string;
};

type StoredAttendance = QueuedAttendance & { key: string };

const DB_NAME = "sportdesk-offline";
const DB_VERSION = 1;
const STORE = "attendance";

function keyFor(coachUserId: string, sessionId: string) {
  return `${coachUserId}:${sessionId}`;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("This browser can’t save attendance offline."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "key" }).createIndex("coachUserId", "coachUserId");
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(new Error("Could not open offline attendance storage on this device."));
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = run(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () =>
        reject(new Error("Could not update offline attendance on this device."));
      transaction.onabort = () =>
        reject(new Error("Could not update offline attendance on this device."));
    });
  } finally {
    db.close();
  }
}

function strip({ key: _key, ...item }: StoredAttendance): QueuedAttendance {
  return item;
}

export async function readAttendanceQueue(coachUserId: string): Promise<QueuedAttendance[]> {
  const rows = await withStore<StoredAttendance[]>("readonly", (store) =>
    store.index("coachUserId").getAll(coachUserId),
  );
  return rows.map(strip).sort((a, b) => a.queuedAt.localeCompare(b.queuedAt));
}

/** Save (or replace) the pending attendance for one session. */
export async function enqueueAttendance(item: QueuedAttendance) {
  // A new save replaces any earlier rejected copy, so it starts without an error.
  const fresh: QueuedAttendance = { ...item };
  delete fresh.lastError;
  await withStore("readwrite", (store) =>
    store.put({ ...fresh, key: keyFor(item.coachUserId, item.sessionId) } satisfies StoredAttendance),
  );
  return readAttendanceQueue(item.coachUserId);
}

export async function markQueuedAttendanceFailed(item: QueuedAttendance, message: string) {
  await withStore("readwrite", (store) =>
    store.put({
      ...item,
      lastError: message,
      key: keyFor(item.coachUserId, item.sessionId),
    } satisfies StoredAttendance),
  );
}

export async function removeQueuedAttendance(coachUserId: string, sessionId: string) {
  await withStore("readwrite", (store) => store.delete(keyFor(coachUserId, sessionId)));
  return readAttendanceQueue(coachUserId);
}
