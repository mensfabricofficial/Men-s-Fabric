import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getAuth, Auth } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  Firestore,
} from 'firebase/firestore';
import { getStorage, FirebaseStorage } from 'firebase/storage';
import { firebaseConfig } from './firebaseConfig';
import { cleanupFirestoreAndBloatStorage } from '../utils/safeStorage';

let app: FirebaseApp;
let auth: Auth;
let db: Firestore;
let storage: FirebaseStorage;

const ACTIVE_PROJECT_KEY = 'mf_active_firebase_project_v1';

function resetStaleProjectCachesIfProjectChanged() {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const prevProject = window.localStorage.getItem(ACTIVE_PROJECT_KEY);
    if (prevProject !== firebaseConfig.projectId) {
      const projectCacheKeys = [
        'selvee_products_catalog_v3',
        'selvee_categories_catalog_v3',
        'selvee_banners_catalog_v3',
        'selvee_site_settings_v3',
        'selvee_delivery_zones_v3',
        'selvee_coupons_catalog_v3',
        'selvee_notifications_cache_v1',
        'selvee_stock_movements_v1',
        'mf_placed_orders_v2',
        'mf_customer_orders_cache_v1',
        'mf_registered_customers_v1',
        'mf_crm_customers_v1',
        'mf_custom_api_config',
        'mf_admin_staff_session_v1',
        'mf_size_guides_v1',
        'mf_pos_purchases_v1',
        'mf_pos_expenses_v1',
        'mf_pos_sales_returns_v1',
        'mf_pos_held_sales_v1',
        'mf_pos_suppliers_v1',
        'mf_pos_sales_targets_v1',
        'mf_pos_target_archives_v1',
        'mf_staff_activity_logs_v1',
      ];
      projectCacheKeys.forEach((k) => window.localStorage.removeItem(k));
      window.localStorage.setItem(ACTIVE_PROJECT_KEY, firebaseConfig.projectId);
    }
  } catch {
    // ignore storage errors
  }
}

function createFirestoreInstance(firebaseApp: FirebaseApp): Firestore {
  resetStaleProjectCachesIfProjectChanged();
  cleanupFirestoreAndBloatStorage();
  try {
    return initializeFirestore(firebaseApp, {
      localCache: memoryLocalCache(),
      experimentalAutoDetectLongPolling: true,
      ignoreUndefinedProperties: true,
    });
  } catch {
    return getFirestore(firebaseApp);
  }
}

try {
  app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = createFirestoreInstance(app);
  storage = getStorage(app);
  // Allow larger multi-MB studio uploads to progress; uploadImage stallTimer aborts stalled buckets within 7s
  storage.maxUploadRetryTime = 60000;
  storage.maxOperationRetryTime = 30000;
} catch (error) {
  console.error('Firebase initialization failed:', error);
  app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = createFirestoreInstance(app);
  storage = getStorage(app);
  storage.maxUploadRetryTime = 60000;
  storage.maxOperationRetryTime = 30000;
}

export { app, auth, db, storage };
