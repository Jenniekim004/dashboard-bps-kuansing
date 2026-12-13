import type { MediaAssetRecord, MediaCategory } from '@/types/dashboard';

export interface UploadResult {
  fileUrl: string;
  storagePath: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  mode: 'supabase' | 'local';
  asset?: MediaAssetRecord;
}

export async function uploadMediaFile(options: {
  file: File;
  category: MediaCategory;
  label?: string;
  title?: string;
  description?: string;
  metadata?: Record<string, unknown>;
  registerInLibrary?: boolean;
  onProgress?: (percent: number) => void;
}): Promise<UploadResult> {
  const {
    file,
    category,
    label,
    title,
    description,
    metadata,
    registerInLibrary = true,
    onProgress,
  } = options;

  onProgress?.(5);

  const signedRes = await fetch('/api/media/signed-upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileName: file.name,
      category,
      contentType: file.type || 'application/octet-stream',
    }),
  });

  const signedJson = await signedRes.json();
  if (!signedRes.ok) {
    throw new Error(signedJson.error || 'Gagal menyiapkan upload');
  }

  let fileUrl = '';
  let storagePath = '';
  let mode: 'supabase' | 'local' = 'local';

  if (signedJson.mode === 'supabase' && signedJson.signedUrl) {
    mode = 'supabase';
    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', signedJson.signedUrl, true);
      xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
      xhr.setRequestHeader('x-upsert', 'true');
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable) {
          const pct = Math.min(92, Math.round((ev.loaded / ev.total) * 85) + 7);
          onProgress?.(pct);
        }
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) resolve();
        else reject(new Error(`Upload Supabase gagal (HTTP ${xhr.status}): ${xhr.responseText || 'Periksa bucket & policy'}`));
      };
      xhr.onerror = () => reject(new Error('Koneksi terputus saat mengunggah ke Supabase Storage'));
      xhr.send(file);
    });

    fileUrl = signedJson.publicUrl;
    storagePath = signedJson.path;
  } else {
    mode = 'local';
    const formData = new FormData();
    formData.append('file', file);
    formData.append('category', category);

    const uploadData = await new Promise<{
      fileUrl: string;
      storagePath: string;
      mode: 'supabase' | 'local';
    }>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/media/local-upload', true);
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable) {
          const pct = Math.min(92, Math.round((ev.loaded / ev.total) * 85) + 7);
          onProgress?.(pct);
        }
      };
      xhr.onload = () => {
        try {
          const parsed = JSON.parse(xhr.responseText);
          if (xhr.status >= 200 && xhr.status < 300 && parsed.ok) {
            resolve(parsed);
          } else {
            reject(new Error(parsed.error || `Upload gagal (HTTP ${xhr.status})`));
          }
        } catch {
          reject(new Error(`Upload gagal (HTTP ${xhr.status})`));
        }
      };
      xhr.onerror = () => reject(new Error('Koneksi terputus saat mengunggah file'));
      xhr.send(formData);
    });

    fileUrl = uploadData.fileUrl;
    storagePath = uploadData.storagePath || '';
    mode = uploadData.mode || 'local';
  }

  let asset: MediaAssetRecord | undefined;
  if (registerInLibrary) {
    onProgress?.(95);
    const metaRes = await fetch('/api/media', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category,
        label: label || file.name.replace(/\.[^.]+$/, ''),
        title: title || file.name.replace(/\.[^.]+$/, ''),
        description: description || '',
        fileName: file.name,
        fileUrl,
        storagePath,
        mimeType: file.type || '',
        fileSize: file.size,
        metadata: metadata || {},
        isActive: true,
      }),
    });
    const metaJson = await metaRes.json();
    if (metaRes.ok && metaJson.asset) {
      asset = metaJson.asset;
    }
  }

  onProgress?.(100);

  return {
    fileUrl,
    storagePath,
    fileName: file.name,
    mimeType: file.type || '',
    fileSize: file.size,
    mode,
    asset,
  };
}
