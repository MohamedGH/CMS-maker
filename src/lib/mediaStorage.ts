import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  getStorage,
  ref,
  uploadBytes,
} from 'firebase/storage';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { MediaAsset, MediaType } from '../types';
import { sanitizeSafeUrl } from '../utils/cms';

export interface OptimizedUploadPayload {
  blob: Blob;
  mimeType: string;
  extension: string;
  width?: number;
  height?: number;
  sizeBytes: number;
}

export async function optimizeImageForWeb(
  file: File,
  maxDimension = 1600,
  quality = 0.84,
): Promise<OptimizedUploadPayload> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
    return {
      blob: file,
      mimeType: file.type || 'application/octet-stream',
      extension: file.name.split('.').pop()?.toLowerCase() || 'bin',
      sizeBytes: file.size,
    };
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(
          1,
          maxDimension / Math.max(img.naturalWidth || 1, img.naturalHeight || 1),
        );
        const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
        const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve({
            blob: file,
            mimeType: file.type,
            extension: 'jpg',
            width: img.naturalWidth,
            height: img.naturalHeight,
            sizeBytes: file.size,
          });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (webpBlob) => {
            URL.revokeObjectURL(objectUrl);
            if (webpBlob && webpBlob.size > 0) {
              resolve({
                blob: webpBlob,
                mimeType: 'image/webp',
                extension: 'webp',
                width,
                height,
                sizeBytes: webpBlob.size,
              });
            } else {
              resolve({
                blob: file,
                mimeType: file.type,
                extension: 'jpg',
                width: img.naturalWidth,
                height: img.naturalHeight,
                sizeBytes: file.size,
              });
            }
          },
          'image/webp',
          quality,
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve({
          blob: file,
          mimeType: file.type,
          extension: 'jpg',
          sizeBytes: file.size,
        });
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({
        blob: file,
        mimeType: file.type,
        extension: 'bin',
        sizeBytes: file.size,
      });
    };
    img.src = objectUrl;
  });
}

export function detectMediaType(mimeType: string, url = ''): MediaType {
  const lower = mimeType.toLowerCase();
  if (lower.startsWith('image/')) return 'image';
  if (lower.startsWith('video/')) return 'video';
  if (/\.(mp4|webm|mov)(\?|$)/i.test(url)) return 'video';
  if (/\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(url)) return 'image';
  return 'document';
}

export async function uploadMediaToCloud(params: {
  file: File;
  siteId: string;
  ownerUid: string;
  folder?: string;
  altText?: string;
  tags?: string[];
}): Promise<MediaAsset> {
  const { file, siteId, ownerUid, folder = 'general', altText, tags = [] } = params;
  const mediaId = `med_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const optimized = await optimizeImageForWeb(file);
  const safeBaseName = file.name
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .slice(0, 50) || 'asset';
  const storagePath = `sites/${siteId}/media/${mediaId}-${safeBaseName}.${optimized.extension}`;

  const storage = getStorage();
  const storageRef = ref(storage, storagePath);
  await uploadBytes(storageRef, optimized.blob, {
    contentType: optimized.mimeType,
    cacheControl: 'public, max-age=31536000',
  });
  const url = await getDownloadURL(storageRef);

  const asset: MediaAsset = {
    id: mediaId,
    siteId,
    ownerUid,
    title: safeBaseName,
    altText: (altText || safeBaseName).trim().slice(0, 160),
    type: detectMediaType(optimized.mimeType, url),
    mimeType: optimized.mimeType,
    url,
    storagePath,
    folder: folder.trim().slice(0, 40) || 'general',
    tags: tags.slice(0, 10),
    width: optimized.width,
    height: optimized.height,
    sizeBytes: optimized.sizeBytes,
  };

  try {
    await setDoc(doc(db, 'media_assets', mediaId), {
      siteId: asset.siteId,
      ownerUid: asset.ownerUid,
      title: asset.title,
      altText: asset.altText,
      type: asset.type,
      mimeType: asset.mimeType,
      url: asset.url,
      storagePath: asset.storagePath,
      folder: asset.folder,
      tags: asset.tags,
      ...(asset.width ? { width: asset.width } : {}),
      ...(asset.height ? { height: asset.height } : {}),
      ...(asset.sizeBytes ? { sizeBytes: asset.sizeBytes } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `media_assets/${mediaId}`);
  }

  return asset;
}

export async function registerExternalMediaAsset(params: {
  siteId: string;
  ownerUid: string;
  title: string;
  altText: string;
  url: string;
  type?: MediaType;
  folder?: string;
  tags?: string[];
}): Promise<MediaAsset> {
  const safeUrl = sanitizeSafeUrl(params.url, '');
  if (!safeUrl) {
    throw new Error('URL média invalide ou non autorisée.');
  }
  const mediaId = `med_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const resolvedType = params.type || detectMediaType('', safeUrl);
  const asset: MediaAsset = {
    id: mediaId,
    siteId: params.siteId,
    ownerUid: params.ownerUid,
    title: params.title.trim().slice(0, 100) || 'Média',
    altText: params.altText.trim().slice(0, 160) || params.title.trim().slice(0, 160) || 'Média',
    type: resolvedType,
    mimeType:
      resolvedType === 'image'
        ? 'image/jpeg'
        : resolvedType === 'video'
          ? 'video/mp4'
          : 'application/pdf',
    url: safeUrl,
    folder: params.folder?.trim().slice(0, 40) || 'general',
    tags: (params.tags || []).slice(0, 10),
  };

  try {
    await setDoc(doc(db, 'media_assets', mediaId), {
      siteId: asset.siteId,
      ownerUid: asset.ownerUid,
      title: asset.title,
      altText: asset.altText,
      type: asset.type,
      mimeType: asset.mimeType,
      url: asset.url,
      folder: asset.folder,
      tags: asset.tags,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `media_assets/${mediaId}`);
  }

  return asset;
}

export async function updateMediaAssetMeta(
  mediaId: string,
  patch: { title: string; altText: string; folder: string; tags: string[] },
): Promise<void> {
  try {
    await updateDoc(doc(db, 'media_assets', mediaId), {
      title: patch.title.trim().slice(0, 100) || 'Média',
      altText: patch.altText.trim().slice(0, 160) || 'Média',
      folder: patch.folder.trim().slice(0, 40) || 'general',
      tags: patch.tags.slice(0, 10).map((t) => t.trim().slice(0, 30)).filter(Boolean),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `media_assets/${mediaId}`);
  }
}

export async function deleteMediaAssetRecord(asset: MediaAsset): Promise<void> {
  if (asset.storagePath) {
    try {
      const storage = getStorage();
      await deleteObject(ref(storage, asset.storagePath));
    } catch {
      // Proceed even if storage file was already deleted or externally hosted
    }
  }
  try {
    await deleteDoc(doc(db, 'media_assets', asset.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `media_assets/${asset.id}`);
  }
}
