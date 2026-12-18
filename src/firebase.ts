import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
} from 'firebase/firestore';
import {
  deleteObject,
  FirebaseStorage,
  getDownloadURL,
  getStorage,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import appletConfig from '../firebase-applet-config.json';
import { translateKey } from './i18n';

export const firebaseConfig = {
  apiKey: appletConfig.apiKey,
  authDomain: appletConfig.authDomain,
  projectId: appletConfig.projectId,
  storageBucket: appletConfig.storageBucket,
  messagingSenderId: appletConfig.messagingSenderId,
  appId: appletConfig.appId,
  firestoreDatabaseId: appletConfig.firestoreDatabaseId,
};

export const ADMIN_EMAIL = 'newancholikmusicoffical@gmail.com';
export const BRAND_LOGO_PATH = '/assets/aistudio/logo_46607eac.png';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);
storage.maxUploadRetryTime = 10000;
storage.maxOperationRetryTime = 6000;

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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

async function testConnection() {
  if (!auth.currentUser) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firebase কনফিগারেশন বা ইন্টারনেট সংযোগ পরীক্ষা করুন (client is offline)।');
    }
  }
}
auth.onAuthStateChanged((user) => {
  if (user) {
    void testConnection();
  }
});

export function mapFirebaseAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code || '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'এই ইমেইল দিয়ে ইতিমধ্যেই অ্যাকাউন্ট তৈরি করা আছে। অনুগ্রহ করে লগইন করুন।';
    case 'auth/invalid-email':
      return 'সঠিক ইমেইল ঠিকানা লিখুন।';
    case 'auth/weak-password':
      return 'পাসওয়ার্ডটি অত্যন্ত দুর্বল। কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'ইমেইল অথবা পাসওয়ার্ড ভুল হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।';
    case 'auth/popup-blocked':
      return 'ব্রাউজার পপ-আপ ব্লক করেছে। রিডাইরেক্টের মাধ্যমে লগইন চেষ্টা করা হচ্ছে...';
    case 'auth/popup-closed-by-user':
      return 'লগইন উইন্ডো বন্ধ করা হয়েছে।';
    case 'auth/unauthorized-domain':
      return 'এই ডোমেইনটি Firebase Console-এ Authorized Domains তালিকায় অনুমোদিত নয়।';
    case 'auth/too-many-requests':
      return 'অতিরিক্ত চেষ্টার কারণে সাময়িকভাবে ব্লক করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।';
    case 'auth/requires-recent-login':
      return 'নিরাপত্তার জন্য এই কাজটি করতে অনুগ্রহ করে পুনরায় লগইন করুন।';
    case 'auth/invalid-phone-number':
      return 'সঠিক মোবাইল নম্বর দিন (আন্তর্জাতিক ফরম্যাট, যেমন: +8801712345678 বা +16505553434)।';
    case 'auth/missing-phone-number':
      return 'অনুগ্রহ করে মোবাইল নম্বর লিখুন।';
    case 'auth/quota-exceeded':
      return 'SMS কোটা সীমা অতিক্রম করেছে। কিছুক্ষণ পর আবার চেষ্টা করুন।';
    case 'auth/invalid-verification-code':
      return 'ভেরিফিকেশন কোডটি সঠিক নয়। অনুগ্রহ করে ৬ সংখ্যার সঠিক কোড দিন।';
    case 'auth/missing-verification-code':
      return 'SMS-এ পাওয়া ৬ সংখ্যার ভেরিফিকেশন কোডটি লিখুন।';
    case 'auth/code-expired':
      return 'ভেরিফিকেশন কোডের মেয়াদ শেষ হয়ে গেছে। অনুগ্রহ করে পুনরায় কোড পাঠান।';
    case 'auth/captcha-check-failed':
      return 'reCAPTCHA যাচাই ব্যর্থ হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।';
    case 'auth/operation-not-allowed':
      return 'Firebase Console → Authentication → Sign-in method থেকে Phone সাইন-ইন চালু করুন।';
    case 'auth/app-not-authorized':
      return 'এই ডোমেইনটি Firebase Phone Auth-এর জন্য অনুমোদিত নয়।';
    case 'auth/network-request-failed':
      return 'নেটওয়ার্ক সংযোগে সমস্যা হয়েছে। ইন্টারনেট সংযোগ পরীক্ষা করুন।';
    default:
      return error instanceof Error ? error.message : 'অজানা একটি ত্রুটি ঘটেছে। আবার চেষ্টা করুন।';
  }
}

export function validateMediaFile(file: File): { isImage: boolean; isVideo: boolean } {
  const cleanType = (file.type || '').toLowerCase();
  const isSvg = cleanType === 'image/svg+xml' || /\.svg$/i.test(file.name);
  const isImage = cleanType.startsWith('image/') && !isSvg;
  const isVideo = cleanType.startsWith('video/');

  if (!isImage && !isVideo) {
    throw new Error(translateKey('mediaInvalidFileType'));
  }
  if (file.size <= 0) {
    throw new Error(translateKey('mediaEmptyFile'));
  }
  const maxBytes = isVideo ? 50 * 1024 * 1024 : 10 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error(
      isVideo ? translateKey('mediaFileTooLargeVideo') : translateKey('mediaFileTooLargeImage')
    );
  }
  return { isImage, isVideo };
}

function mapFirebaseStorageError(error: unknown): string {
  const errObj = error as {
    code?: string;
    message?: string;
    customData?: { serverResponse?: string };
    serverResponse?: string;
  };
  switch (errObj?.code) {
    case 'storage/unauthorized':
      return 'Firebase Storage আপলোডের অনুমতি নেই। Firebase Storage Rules বা আপনার লগইন যাচাই করুন।';
    case 'storage/unauthenticated':
      return translateKey('mediaAuthRequired');
    case 'storage/canceled':
      return 'ফাইল আপলোড বাতিল করা হয়েছে।';
    case 'storage/quota-exceeded':
      return 'Firebase Storage কোটা সীমা অতিক্রম করেছে।';
    case 'storage/invalid-argument':
      return 'অবৈধ ফাইল বা স্টোরেজ পাথ দেওয়া হয়েছে।';
    case 'storage/bucket-not-found':
      return 'Firebase Storage বাকেট পাওয়া যায়নি। Firebase Console → Storage চালু করুন।';
    case 'storage/unknown':
    case 'storage/retry-limit-exceeded':
      return 'Firebase Storage বাকেট সক্রিয় নেই বা সংযোগে সমস্যা হয়েছে। সরাসরি মিডিয়া URL দিয়েও পোস্ট করতে পারেন।';
    default:
      return errObj?.message || translateKey('mediaUploadFailed');
  }
}

let cachedBucketState: { bucket: string | null; checkedAt: number } | null = null;

async function resolveActiveStorageBucket(): Promise<string | null> {
  const now = Date.now();
  if (cachedBucketState && now - cachedBucketState.checkedAt < 60_000) {
    return cachedBucketState.bucket;
  }

  const candidates = Array.from(
    new Set(
      [
        firebaseConfig.storageBucket,
        firebaseConfig.projectId ? `${firebaseConfig.projectId}.firebasestorage.app` : '',
        firebaseConfig.projectId ? `${firebaseConfig.projectId}.appspot.com` : '',
      ].filter(Boolean)
    )
  );

  for (const bucket of candidates) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(
        `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket)}/o?maxResults=1`,
        { method: 'GET', signal: controller.signal }
      );
      clearTimeout(timer);
      if (res.status !== 404) {
        cachedBucketState = { bucket, checkedAt: now };
        return bucket;
      }
    } catch {
      // Network or CORS interruption: let direct SDK attempt handle this bucket
      return bucket;
    }
  }

  cachedBucketState = { bucket: null, checkedAt: now };
  return null;
}

function getStorageForBucket(bucket: string): FirebaseStorage {
  if (bucket === firebaseConfig.storageBucket) return storage;
  const instance = getStorage(app, `gs://${bucket}`);
  instance.maxUploadRetryTime = 10000;
  instance.maxOperationRetryTime = 6000;
  return instance;
}

interface CloudinaryCredentials {
  cloudName: string;
  uploadPreset: string;
}

let cachedMediaConfig: { creds: CloudinaryCredentials | null; checkedAt: number } | null = null;

export function clearMediaConfigCache(): void {
  cachedMediaConfig = null;
}

async function getCloudinaryConfig(): Promise<CloudinaryCredentials | null> {
  const envCloud = (import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string | undefined)?.trim();
  const envPreset = (import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET as string | undefined)?.trim();
  if (envCloud && envPreset) {
    return { cloudName: envCloud, uploadPreset: envPreset };
  }

  const now = Date.now();
  if (cachedMediaConfig && now - cachedMediaConfig.checkedAt < 60_000) {
    return cachedMediaConfig.creds;
  }

  try {
    const snap = await getDoc(doc(db, 'settings', 'mediaConfig'));
    if (snap.exists()) {
      const data = snap.data() as { cloudinaryCloudName?: string; cloudinaryUploadPreset?: string };
      const cloudName = (data.cloudinaryCloudName || '').trim();
      const uploadPreset = (data.cloudinaryUploadPreset || '').trim();
      const creds = cloudName && uploadPreset ? { cloudName, uploadPreset } : null;
      cachedMediaConfig = { creds, checkedAt: now };
      return creds;
    }
  } catch {
    // Ignore missing/unreadable mediaConfig and fall back cleanly
  }
  cachedMediaConfig = { creds: null, checkedAt: now };
  return null;
}

function uploadToCloudinary(
  file: File,
  folder: string,
  creds: CloudinaryCredentials,
  onProgress?: (percent: number) => void
): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', creds.uploadPreset);
    formData.append('folder', `esomaz/${folder.replace(/[^a-zA-Z0-9_/-]/g, '_')}`);

    const xhr = new XMLHttpRequest();
    xhr.open(
      'POST',
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(creds.cloudName)}/auto/upload`
    );

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress?.(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const parsed = JSON.parse(xhr.responseText) as { secure_url?: string };
          if (parsed.secure_url) {
            onProgress?.(100);
            resolve(parsed.secure_url);
            return;
          }
        } catch {
          // Handled below
        }
      }
      reject(new Error('Cloudinary-তে ফাইল আপলোড করা যায়নি।'));
    };

    xhr.onerror = () => reject(new Error('Cloudinary নেটওয়ার্ক সংযোগে সমস্যা হয়েছে।'));
    xhr.send(formData);
  });
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('ছবিটি প্রসেস করা যায়নি।'));
    };
    img.src = objectUrl;
  });
}

async function compressImageToDataUrl(
  file: File,
  folder: string,
  onProgress?: (percent: number) => void
): Promise<string> {
  onProgress?.(35);
  const img = await loadImageElement(file);
  const isAvatarOrIcon =
    folder.startsWith('profiles') || folder.startsWith('pages') || folder.startsWith('groups');

  const maxAllowedChars = isAvatarOrIcon ? 90_000 : 240_000;
  const dimensionSteps = isAvatarOrIcon ? [560, 400, 280] : [1080, 820, 620, 440];
  const qualitySteps = [0.8, 0.66, 0.52, 0.38];

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('ব্রাউজার ক্যানভাস সাপোর্ট করছে না।');
  }

  onProgress?.(65);

  for (const maxDim of dimensionSteps) {
    const ratio = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || maxDim) * ratio));
    const height = Math.max(1, Math.round((img.naturalHeight || maxDim) * ratio));

    canvas.width = width;
    canvas.height = height;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    for (const mime of ['image/webp', 'image/jpeg'] as const) {
      for (const quality of qualitySteps) {
        const encoded = canvas.toDataURL(mime, quality);
        if (encoded.startsWith(`data:${mime}`) && encoded.length <= maxAllowedChars) {
          onProgress?.(100);
          return encoded;
        }
      }
    }
  }

  throw new Error('ছবিটি অনেক বড়। অনুগ্রহ করে তুলনামূলক ছোট ছবি নির্বাচন করুন।');
}

function uploadToFirebaseStorage(
  storageInstance: FirebaseStorage,
  file: File,
  objectPath: string,
  onProgress?: (percent: number) => void
): Promise<string> {
  const storageRef = ref(storageInstance, objectPath);
  return new Promise<string>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, file, {
      contentType: file.type || 'application/octet-stream',
    });

    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.totalBytes > 0) {
          const pct = Math.min(99, Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
          onProgress?.(pct);
        }
      },
      (error) => reject(error),
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          onProgress?.(100);
          resolve(url);
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

export async function uploadMediaFile(
  file: File,
  folder: string,
  onProgress?: (percent: number) => void
): Promise<string> {
  const { isImage } = validateMediaFile(file);

  const user = auth.currentUser;
  if (!user) {
    throw new Error(translateKey('mediaAuthRequired'));
  }

  const safeFolder = folder.replace(/[^a-zA-Z0-9_/-]/g, '_').replace(/^\/+|\/+$/g, '') || 'uploads';
  const safeName = (file.name || `media_${Date.now()}`).replace(/[^a-zA-Z0-9._-]/g, '_');
  const objectPath = `${safeFolder}/${user.uid}/${Date.now()}_${safeName}`;

  // 1. Try Firebase Storage first if an active bucket is detected
  const activeBucket = await resolveActiveStorageBucket();
  if (activeBucket) {
    try {
      return await uploadToFirebaseStorage(
        getStorageForBucket(activeBucket),
        file,
        objectPath,
        onProgress
      );
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const isBucketMissingOrBlocked =
        code === 'storage/bucket-not-found' ||
        code === 'storage/unknown' ||
        code === 'storage/retry-limit-exceeded' ||
        code === 'storage/unauthorized';

      if (code === 'storage/bucket-not-found' || code === 'storage/unknown') {
        cachedBucketState = { bucket: null, checkedAt: Date.now() };
      }
      if (!isBucketMissingOrBlocked) {
        throw new Error(mapFirebaseStorageError(err));
      }
    }
  }

  // 2. Try optional Cloudinary unsigned upload if configured
  const cloudinary = await getCloudinaryConfig();
  if (cloudinary) {
    try {
      return await uploadToCloudinary(file, safeFolder, cloudinary, onProgress);
    } catch (err) {
      if (!isImage) {
        throw err instanceof Error ? err : new Error(translateKey('mediaUploadFailed'));
      }
    }
  }

  // 3. Automatic compressed image fallback so image uploads never block the user
  if (isImage) {
    return await compressImageToDataUrl(file, safeFolder, onProgress);
  }

  // Videos require an active Storage bucket, Cloudinary preset, or direct URL
  throw new Error(
    'Firebase Storage বাকেট সক্রিয় নেই। ছবির আপলোড অটোমেটিক চালু আছে; বড় ভিডিও আপলোডের জন্য Firebase Console → Storage চালু করুন, Admin প্যানেলে Cloudinary সেট করুন অথবা সরাসরি ভিডিও/YouTube URL ব্যবহার করুন।'
  );
}

function isFirebaseStorageUrl(url?: string | null): url is string {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  return (
    trimmed.startsWith('gs://') ||
    trimmed.includes('firebasestorage.googleapis.com') ||
    trimmed.includes('storage.googleapis.com')
  );
}

export async function deleteMediaByUrl(url?: string | null): Promise<void> {
  if (!isFirebaseStorageUrl(url)) return;
  if (!auth.currentUser) return;
  try {
    const fileRef = ref(storage, url);
    await deleteObject(fileRef);
  } catch {
    // Non-blocking cleanup if media is already removed or external
  }
}

export async function deleteMediaBatch(urls: (string | undefined | null)[]): Promise<void> {
  const unique = Array.from(new Set(urls.filter((u): u is string => isFirebaseStorageUrl(u))));
  await Promise.allSettled(unique.map((u) => deleteMediaByUrl(u)));
}
