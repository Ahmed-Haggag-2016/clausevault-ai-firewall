import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import type { Firestore } from 'firebase/firestore';
import {
  CustomProvider,
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
} from 'firebase/app-check';
import type { AppCheck } from 'firebase/app-check';
import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  InferenceMode,
  InferenceSource,
} from 'firebase/ai';
import type { ModelParams, OnDeviceParams } from 'firebase/ai';
import firebaseConfig from '../../firebase-applet-config.json';

export const app = initializeApp(firebaseConfig);

let firestoreInstance: Firestore;
try {
  firestoreInstance = initializeFirestore(
    app,
    {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    },
    firebaseConfig.firestoreDatabaseId
  );
} catch {
  firestoreInstance = getFirestore(app, firebaseConfig.firestoreDatabaseId);
}

export const db = firestoreInstance;
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

// Initialize Firebase App Check (ReCaptcha Enterprise when configured, debug-compatible CustomProvider in preview)
export type AppCheckPosture = 'enterprise_recaptcha' | 'preview_debug_provider' | 'uninitialized';

let appCheckInstance: AppCheck | null = null;
let appCheckPosture: AppCheckPosture = 'uninitialized';

if (typeof window !== 'undefined') {
  (self as unknown as Record<string, unknown>).FIREBASE_APPCHECK_DEBUG_TOKEN = '63697D17-47D3-4A89-8E86-EE057D0206F9';
  try {
    if (firebaseConfig.recaptchaSiteKey) {
      appCheckInstance = initializeAppCheck(app, {
        provider: new ReCaptchaEnterpriseProvider(firebaseConfig.recaptchaSiteKey),
        isTokenAutoRefreshEnabled: true,
      });
      appCheckPosture = 'enterprise_recaptcha';
    } else {
      (self as unknown as Record<string, unknown>).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
      appCheckInstance = initializeAppCheck(app, {
        provider: new CustomProvider({
          getToken: async () => ({
            token: 'clausevault-preview-appcheck-token',
            expireTimeMillis: Date.now() + 60 * 60 * 1000,
          }),
        }),
        isTokenAutoRefreshEnabled: true,
      });
      appCheckPosture = 'preview_debug_provider';
    }
  } catch (err) {
    console.warn('App Check initialization notice:', err);
  }
}

export { appCheckInstance, appCheckPosture };

// Initialize Firebase AI Logic with GoogleAIBackend for Hybrid Inference
export const firebaseAi = getAI(app, { backend: new GoogleAIBackend() });

export { InferenceMode, InferenceSource };

export function createHybridModel(
  mode: (typeof InferenceMode)[keyof typeof InferenceMode],
  options?: {
    onDeviceParams?: OnDeviceParams;
    inCloudParams?: Omit<ModelParams, 'model'> & { model?: string };
  }
) {
  return getGenerativeModel(firebaseAi, {
    mode,
    ...(options?.onDeviceParams ? { onDeviceParams: options.onDeviceParams } : {}),
    inCloudParams: {
      ...(options?.inCloudParams ?? {}),
      model: options?.inCloudParams?.model ?? 'gemini-3.5-flash-lite',
    },
  });
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutUser() {
  return firebaseSignOut(auth);
}

// Required startup connection check per Firebase integration specification
export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firestore is currently offline or unreachable.');
      return false;
    }
    return true;
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
