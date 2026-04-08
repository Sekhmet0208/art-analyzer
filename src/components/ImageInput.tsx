import React, { useState, useRef, useCallback, useEffect } from 'react';

interface ImageInputProps {
  onImageSelected: (img: HTMLImageElement) => void;
  disabled: boolean;
}

export const ImageInput: React.FC<ImageInputProps> = ({ onImageSelected, disabled }) => {
  const [mode, setMode] = useState<'upload' | 'camera'>('upload');
  const [preview, setPreview] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch (err) {
      console.error('Camera access error:', err);
      alert('Unable to access camera. Please check permissions or use file upload.');
    }
  }, []);

  const capturePhoto = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(video, 0, 0);
    const dataUrl = canvas.toDataURL('image/png');
    setPreview(dataUrl);
    stopCamera();

    const img = new Image();
    img.onload = () => onImageSelected(img);
    img.src = dataUrl;
  }, [onImageSelected, stopCamera]);

  const handleFileUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      setPreview(dataUrl);
      const img = new Image();
      img.onload = () => onImageSelected(img);
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  }, [onImageSelected]);

  const resetPreview = useCallback(() => {
    setPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, []);

  useEffect(() => {
    return () => { stopCamera(); };
  }, [stopCamera]);

  return (
    <div className="image-input">
      <div className="input-tabs">
        <button
          className={`tab-btn ${mode === 'upload' ? 'active' : ''}`}
          onClick={() => { setMode('upload'); stopCamera(); }}
          disabled={disabled}
        >
          Upload File
        </button>
        <button
          className={`tab-btn ${mode === 'camera' ? 'active' : ''}`}
          onClick={() => setMode('camera')}
          disabled={disabled}
        >
          Camera
        </button>
      </div>

      {mode === 'upload' && (
        <div className="upload-section">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic"
            onChange={handleFileUpload}
            disabled={disabled}
            className="file-input"
            id="file-upload"
          />
          <label htmlFor="file-upload" className="file-label">
            {preview ? 'Change Photo' : 'Choose a Photo'}
          </label>
          <p className="input-hint">JPG, PNG, WebP, HEIC supported</p>
        </div>
      )}

      {mode === 'camera' && (
        <div className="camera-section">
          {!cameraActive && !preview && (
            <button className="action-btn" onClick={startCamera} disabled={disabled}>
              Open Camera
            </button>
          )}
          <video ref={videoRef} className={`camera-feed ${cameraActive ? 'visible' : ''}`} playsInline muted />
          {cameraActive && (
            <button className="capture-btn" onClick={capturePhoto} disabled={disabled}>
              Capture
            </button>
          )}
        </div>
      )}

      <canvas ref={canvasRef} style={{ display: 'none' }} />

      {preview && (
        <div className="preview-section">
          <h3>Preview</h3>
          <img src={preview} alt="Preview" className="preview-image" />
          <button className="reset-btn" onClick={resetPreview} disabled={disabled}>
            Reset
          </button>
        </div>
      )}
    </div>
  );
};
