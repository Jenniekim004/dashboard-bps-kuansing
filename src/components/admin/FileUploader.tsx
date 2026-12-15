'use client';

import { useRef, useState } from 'react';
import { Upload, Loader2, CheckCircle2, AlertCircle, Link as LinkIcon } from 'lucide-react';
import type { MediaCategory } from '@/types/dashboard';
import { uploadMediaFile, type UploadResult } from '@/lib/upload-client';

interface FileUploaderProps {
  category: MediaCategory;
  accept: string;
  value?: string;
  label?: string;
  placeholder?: string;
  buttonText?: string;
  metadata?: Record<string, unknown>;
  registerInLibrary?: boolean;
  showUrlInput?: boolean;
  onUploaded: (result: UploadResult) => void;
  onUrlChange?: (url: string) => void;
}

export function FileUploader({
  category,
  accept,
  value = '',
  label,
  placeholder = 'Atau tempel URL langsung (https://... atau /assets/...)',
  buttonText = 'Upload ke Supabase',
  metadata,
  registerInLibrary = true,
  showUrlInput = true,
  onUploaded,
  onUrlChange,
}: FileUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setProgress(2);
    setError(null);
    setDoneMsg(null);

    try {
      const result = await uploadMediaFile({
        file,
        category,
        label: label || file.name.replace(/\.[^.]+$/, ''),
        title: file.name.replace(/\.[^.]+$/, ''),
        metadata,
        registerInLibrary,
        onProgress: setProgress,
      });
      onUploaded(result);
      setDoneMsg(
        result.mode === 'firebase'
          ? `Tersimpan di Firebase Storage (${file.name})`
          : result.mode === 'supabase'
          ? `Tersimpan di Cloud Storage (${file.name})`
          : `Tersimpan di penyimpanan lokal (${file.name})`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload gagal');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-lg bg-orange-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-orange-700 disabled:opacity-60 cursor-pointer"
        >
          {uploading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Upload className="h-3.5 w-3.5" />
          )}
          {uploading ? `Mengunggah ${progress}%...` : buttonText}
        </button>

        {showUrlInput && onUrlChange && (
          <div className="relative flex-1 min-w-[200px]">
            <LinkIcon className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={value}
              onChange={(e) => onUrlChange(e.target.value)}
              placeholder={placeholder}
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-800 focus:border-orange-500 focus:outline-none"
            />
          </div>
        )}
      </div>

      {uploading && (
        <div className="h-2 w-full overflow-hidden rounded-full bg-orange-100">
          <div
            className="h-full bg-orange-500 transition-all duration-150"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {doneMsg && (
        <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>{doneMsg}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-1.5 text-xs font-medium text-red-600">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
