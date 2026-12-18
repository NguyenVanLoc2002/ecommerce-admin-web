import { useCallback, useEffect, useRef, useState } from 'react';
import { assetUploadService, validateImageFile, type AssetPurpose, type VerifiedAsset } from './assetUploadService';

export type AssetUploadStatus = 'idle' | 'uploading' | 'verifying' | 'verified' | 'error';

export function useAssetUpload(purpose: AssetPurpose) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [asset, setAsset] = useState<VerifiedAsset | null>(null);
  const [status, setStatus] = useState<AssetUploadStatus>('idle');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const currentUpload = useRef<AbortController | null>(null);
  const cancelUpload = useCallback(() => {
    currentUpload.current?.abort();
    currentUpload.current = null;
  }, []);

  useEffect(() => cancelUpload, [cancelUpload]);

  const selectFile = useCallback((file: File | null) => {
    cancelUpload();
    setSelectedFile(file);
    setAsset(null);
    setProgress(0);
    const validationError = file ? validateImageFile(file) : null;
    setError(validationError);
    setStatus(validationError ? 'error' : 'idle');
  }, [cancelUpload]);

  const upload = useCallback(async (file = selectedFile) => {
    if (!file) throw new Error('Chọn ảnh trước khi tải lên.');
    const validationError = validateImageFile(file);
    if (validationError) {
      setError(validationError);
      setStatus('error');
      throw new Error(validationError);
    }

    cancelUpload();
    const controller = new AbortController();
    currentUpload.current = controller;
    setStatus('uploading');
    setProgress(0);
    setError(null);
    try {
      const uploaded = await assetUploadService.uploadImage(
        file,
        purpose,
        (percent) => { if (!controller.signal.aborted) setProgress(percent); },
        () => { if (!controller.signal.aborted) setStatus('verifying'); },
        controller.signal,
      );
      controller.signal.throwIfAborted();
      setAsset(uploaded);
      setStatus('verified');
      return uploaded;
    } catch (cause) {
      if (controller.signal.aborted) throw cause;
      setStatus('error');
      setError('Không tải hoặc xác minh được ảnh. Vui lòng thử lại.');
      throw cause;
    } finally {
      if (currentUpload.current === controller) currentUpload.current = null;
    }
  }, [cancelUpload, purpose, selectedFile]);

  const reset = useCallback(() => {
    cancelUpload();
    setSelectedFile(null);
    setAsset(null);
    setStatus('idle');
    setProgress(0);
    setError(null);
  }, [cancelUpload]);

  return { selectedFile, asset, status, progress, error, selectFile, upload, reset };
}
