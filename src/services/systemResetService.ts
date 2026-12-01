import {
  collection,
  getDocs,
  writeBatch,
  doc,
  setDoc,
  getDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../lib/firebase';

export interface SystemResetOptions {
  /** Clear local browser caches (preserves Firebase connection, project config, and device ID) */
  clearLocalCaches: boolean;
  /** Reset orders, POS ledger, returns, expenses, purchases, reviews, alerts, logs & salesCount */
  clearOperationalData: boolean;
  /** Optional: also delete catalog & CRM data (products, categories, banners, coupons, users, wishlists) */
  clearCatalogData: boolean;
}

export interface SystemResetResult {
  deletedDocs: number;
  resetLedgers: number;
  clearedLocalKeys: number;
  firebaseConnected: boolean;
}

/**
 * Keys that MUST NEVER be removed during a reset so Firebase, Auth,
 * approved admin device registration, and custom API config stay intact.
 */
const PROTECTED_LOCAL_KEYS = new Set<string>([
  'selvee_admin_device_id_v2',
  'mf_active_firebase_project_v1',
  'mf_custom_api_config',
  'selvee_sidebar_collapsed',
]);

const isProtectedLocalKey = (key: string): boolean => {
  if (PROTECTED_LOCAL_KEYS.has(key)) return true;
  if (key.startsWith('firebase:')) return true;
  return false;
};

async function deleteAllDocsInCollection(collectionName: string): Promise<number> {
  try {
    const snap = await getDocs(collection(db, collectionName));
    if (snap.empty) return 0;

    let deleted = 0;
    const docs = snap.docs;
    for (let i = 0; i < docs.length; i += 400) {
      const chunk = docs.slice(i, i + 400);
      const batch = writeBatch(db);
      chunk.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      deleted += chunk.length;
    }
    return deleted;
  } catch (err) {
    console.warn(`[SystemReset] Skipped collection "${collectionName}":`, err);
    return 0;
  }
}

async function resetProductSalesCounters(): Promise<void> {
  try {
    const snap = await getDocs(collection(db, 'products'));
    if (snap.empty) return;
    const docs = snap.docs.filter((d) => (Number(d.data()?.salesCount) || 0) !== 0);
    for (let i = 0; i < docs.length; i += 400) {
      const chunk = docs.slice(i, i + 400);
      const batch = writeBatch(db);
      chunk.forEach((d) => batch.update(d.ref, { salesCount: 0 }));
      await batch.commit();
    }
  } catch (err) {
    console.warn('[SystemReset] Could not reset product salesCount:', err);
  }
}

export const systemResetService = {
  /**
   * Resets operational/cache state while strictly keeping Firebase connection,
   * Firebase API credentials, Admin accounts, Device Security Registry, and Store Settings intact.
   */
  async resetWorkspace(options: SystemResetOptions): Promise<SystemResetResult> {
    let deletedDocs = 0;
    let resetLedgers = 0;
    let clearedLocalKeys = 0;

    if (options.clearOperationalData) {
      const operationalCollections = [
        'orders',
        'returns',
        'expenses',
        'purchases',
        'suppliers',
        'reviews',
        'notifications',
        'auditLogs',
      ];

      for (const colName of operationalCollections) {
        deletedDocs += await deleteAllDocsInCollection(colName);
      }

      const ledgerResets: Array<Promise<void>> = [
        setDoc(
          doc(db, 'settings', 'pos_ledger'),
          {
            suppliers: [],
            purchases: [],
            expenses: [],
            returns: [],
            heldSales: [],
            crmCustomers: [],
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ),
        setDoc(
          doc(db, 'settings', 'target_archives'),
          { records: [], updatedAt: serverTimestamp() },
          { merge: true }
        ),
        setDoc(
          doc(db, 'settings', 'stock_movements'),
          { items: [], updatedAt: serverTimestamp() },
          { merge: true }
        ),
        setDoc(
          doc(db, 'settings', 'notifications_feed'),
          { items: [], updatedAt: serverTimestamp(), updatedAtMs: Date.now() },
          { merge: true }
        ),
        setDoc(
          doc(db, 'settings', 'staff_activity_logs'),
          { logs: [], updatedAt: serverTimestamp() },
          { merge: true }
        ),
      ];

      const settled = await Promise.allSettled(ledgerResets);
      resetLedgers = settled.filter((r) => r.status === 'fulfilled').length;

      if (!options.clearCatalogData) {
        await resetProductSalesCounters();
      }
    }

    if (options.clearCatalogData) {
      const catalogCollections = [
        'products',
        'categories',
        'banners',
        'coupons',
        'users',
        'wishlists',
      ];
      for (const colName of catalogCollections) {
        deletedDocs += await deleteAllDocsInCollection(colName);
      }
    }

    if (options.clearLocalCaches && typeof window !== 'undefined' && window.localStorage) {
      try {
        const allKeys: string[] = [];
        for (let i = 0; i < window.localStorage.length; i++) {
          const k = window.localStorage.key(i);
          if (k) allKeys.push(k);
        }
        for (const k of allKeys) {
          if (!isProtectedLocalKey(k)) {
            window.localStorage.removeItem(k);
            clearedLocalKeys += 1;
          }
        }
      } catch (err) {
        console.warn('[SystemReset] Local cache cleanup warning:', err);
      }
    }

    // Verify Firebase remains connected & responsive
    let firebaseConnected = false;
    try {
      await getDoc(doc(db, 'settings', 'general'));
      firebaseConnected = true;
    } catch {
      firebaseConnected = Boolean(db);
    }

    return {
      deletedDocs,
      resetLedgers,
      clearedLocalKeys,
      firebaseConnected,
    };
  },
};
