import type { MediaAssetRecord, MediaCategory } from '@/types/dashboard';

export interface UploadResult {
  fileUrl: string;
  storagePath: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  mode: 'firebase' | 'local';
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

  onProgress?.(4);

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
    throw new Error(signedJson.error || 'Gagal menyiapkan upload ke Firebase');
  }

  let fileUrl = '';
  let storagePath = '';
  let mode: 'firebase' | 'local' = 'local';

  if (signedJson.mode === 'firebase-storage' && signedJson.signedUrl) {
    mode = 'firebase';
    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', signedJson.signedUrl, true);
      xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable) {
          const pct = Math.min(92, Math.round((ev.loaded / ev.total) * 86) + 6);
          onProgress?.(pct);
        }
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) resolve();
        else reject(new Error(`Upload Firebase Storage gagal (HTTP ${xhr.status})`));
      };
      xhr.onerror = () => reject(new Error('Koneksi terputus saat mengunggah ke Firebase Storage'));
      xhr.send(file);
    });
    fileUrl = signedJson.publicUrl;
    storagePath = signedJson.path;
  } else if (signedJson.mode === 'firebase-chunk' && signedJson.uploadId) {
    mode = 'firebase';
    const chunkSize = Number(signedJson.chunkSize || 700 * 1024);
    const totalChunks = Math.max(1, Math.ceil(file.size / chunkSize));
    const uploadId = String(signedJson.uploadId);

    for (let i = 0; i < totalChunks; i++) {
      const slice = file.slice(i * chunkSize, Math.min(file.size, (i + 1) * chunkSize));
      const res = await fetch('/api/media/firebase-chunk', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'x-upload-id': uploadId,
          'x-chunk-index': String(i),
          'x-total-chunks': String(totalChunks),
          'x-chunk-size': String(chunkSize),
          'x-file-name': encodeURIComponent(file.name),
          'x-file-mime': file.type || 'application/octet-stream',
          'x-file-size': String(file.size),
        },
        body: slice,
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || `Upload bagian ${i + 1}/${totalChunks} gagal`);
      }
      const pct = Math.min(92, Math.round(((i + 1) / totalChunks) * 86) + 6);
      onProgress?.(pct);

      if (json.done) {
        fileUrl = json.fileUrl;
        storagePath = json.storagePath;
      }
    }
  } else {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('category', category);

    const uploadData = await new Promise<{
      fileUrl: string;
      storagePath: string;
      mode: 'firebase' | 'local';
    }>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/media/local-upload', true);
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable) {
          const pct = Math.min(92, Math.round((ev.loaded / ev.total) * 86) + 6);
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
