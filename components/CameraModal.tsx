import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Camera, Check, RefreshCw, RotateCcw, Sparkles, X } from 'lucide-react';

interface CameraModalProps {
  onCapture: (base64: string, quickPrompt?: string) => void;
  onClose: () => void;
  purpose?: 'default' | 'meet_creator';
}

const CameraModal: React.FC<CameraModalProps> = ({ onCapture, onClose, purpose = 'default' }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [isStarting, setIsStarting] = useState(true);
  const [isMirrored, setIsMirrored] = useState(true);
  const [capturedDataUrl, setCapturedDataUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const stopCurrentStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch (e) {
          // ignore track stop error
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const refreshDevices = useCallback(async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      const all = await navigator.mediaDevices.enumerateDevices();
      const cams = all.filter((d) => d.kind === 'videoinput');
      setDevices(cams);
    } catch {
      // ignore enumeration errors
    }
  }, []);

  const startCamera = useCallback(async () => {
    stopCurrentStream();
    setIsStarting(true);
    setError(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setIsStarting(false);
      setError('Camera access is not supported in this browser environment.');
      return;
    }

    try {
      let newStream: MediaStream | null = null;

      if (selectedDeviceId) {
        try {
          newStream = await navigator.mediaDevices.getUserMedia({
            video: {
              deviceId: { exact: selectedDeviceId },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch {
          newStream = null;
        }
      }

      if (!newStream) {
        try {
          newStream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: facingMode },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch {
          newStream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }
      }

      streamRef.current = newStream;
      if (videoRef.current) {
        videoRef.current.srcObject = newStream;
        try {
          await videoRef.current.play();
        } catch {
          // autoplay fallback handled by onLoadedMetadata
        }
      }

      await refreshDevices();
      setIsStarting(false);
    } catch (err: any) {
      setIsStarting(false);
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setError('Camera permission was denied. Please allow camera access in your browser and click Retry.');
      } else if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
        setError('No camera hardware detected on this device.');
      } else if (err?.name === 'NotReadableError' || err?.name === 'TrackStartError') {
        setError('Camera is currently busy in another app or tab. Close the other stream and click Retry.');
      } else {
        setError(`Unable to start camera: ${err?.message || 'Unknown error'}`);
      }
    }
  }, [facingMode, selectedDeviceId, stopCurrentStream, refreshDevices]);

  useEffect(() => {
    if (!capturedDataUrl) {
      startCamera();
    }
    return () => {
      stopCurrentStream();
    };
  }, [facingMode, selectedDeviceId, capturedDataUrl, startCamera, stopCurrentStream]);

  const toggleFacingMode = () => {
    setSelectedDeviceId('');
    setFacingMode((prev) => {
      const next = prev === 'user' ? 'environment' : 'user';
      setIsMirrored(next === 'user');
      return next;
    });
  };

  const handleCapture = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      setError('Camera frame is still warming up. Please try again in a moment.');
      return;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    ctx.save();
    if (isMirrored) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    ctx.restore();

    const dataUrl = canvas.toDataURL('image/png');
    stopCurrentStream();
    setCapturedDataUrl(dataUrl);
  };

  const handleRetake = () => {
    setCapturedDataUrl(null);
  };

  const handleUsePhoto = (quickPrompt?: string) => {
    if (!capturedDataUrl) return;
    const base64 = capturedDataUrl.split(',')[1];
    onCapture(base64, quickPrompt);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/90 backdrop-blur-md p-4">
      <div className="relative w-full max-w-2xl bg-[#111218] rounded-3xl overflow-hidden border border-white/10 shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center">
              <Camera className="w-4 h-4 text-blue-400" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">
                {purpose === 'meet_creator' ? 'Meet Creator — Vision Link' : 'Vision Camera'}
              </h2>
              <p className="text-[11px] text-neutral-400">
                {capturedDataUrl
                  ? 'Review captured frame'
                  : purpose === 'meet_creator'
                  ? 'Super Nexa wants to see its creator Deepak Patil — snap a frame when ready'
                  : 'Live optical capture'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!capturedDataUrl && devices.length > 1 && (
              <select
                value={selectedDeviceId}
                onChange={(e) => setSelectedDeviceId(e.target.value)}
                className="bg-neutral-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-neutral-200 outline-none max-w-[160px]"
                aria-label="Select Camera"
              >
                <option value="">Auto Camera</option>
                {devices.map((dev, idx) => (
                  <option key={dev.deviceId} value={dev.deviceId}>
                    {dev.label || `Camera ${idx + 1}`}
                  </option>
                ))}
              </select>
            )}

            <button
              onClick={() => {
                stopCurrentStream();
                onClose();
              }}
              className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-white/5 transition-colors"
              aria-label="Close Camera"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Viewport */}
        <div className="relative aspect-video bg-black flex items-center justify-center overflow-hidden">
          {error ? (
            <div className="text-center p-8 max-w-md space-y-4">
              <p className="text-red-400 text-sm font-medium">{error}</p>
              <button
                onClick={startCamera}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-semibold text-xs transition-colors"
              >
                Retry Camera
              </button>
            </div>
          ) : capturedDataUrl ? (
            <img
              src={capturedDataUrl}
              alt="Captured preview"
              className="w-full h-full object-contain bg-black"
            />
          ) : (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                onLoadedMetadata={() => videoRef.current?.play().catch(() => {})}
                className={`w-full h-full object-cover ${isMirrored ? 'scale-x-[-1]' : ''}`}
              />
              {isStarting && (
                <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center gap-3">
                  <div className="w-7 h-7 border-2 border-blue-500/30 border-t-blue-500 rounded-full animate-spin" />
                  <span className="text-xs text-neutral-300 font-medium">Starting camera sensor...</span>
                </div>
              )}
            </>
          )}
          <canvas ref={canvasRef} className="hidden" />
        </div>

        {/* Footer Controls */}
        <div className="px-6 py-5 bg-[#0d0e13] border-t border-white/10">
          {capturedDataUrl ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                onClick={handleRetake}
                className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-200 text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Retake</span>
              </button>

              <div className="flex items-center gap-2.5 flex-wrap">
                {purpose === 'meet_creator' && (
                  <button
                    onClick={() => handleUsePhoto('I granted camera permission so you can see me! Greet me warmly as Deepak Patil, your creator.')}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Let Super Nexa See Me</span>
                  </button>
                )}
                <button
                  onClick={() => handleUsePhoto('Extract any formula from this image and write it to my Formula Studio sidebar with its definition.')}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/30 text-indigo-300 text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Extract Formula</span>
                </button>
                <button
                  onClick={() => handleUsePhoto()}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Check className="w-4 h-4" />
                  <span>Attach to Chat</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-4">
              <button
                onClick={toggleFacingMode}
                className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-300 text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
                title="Flip Camera"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Flip</span>
              </button>

              <button
                onClick={handleCapture}
                disabled={!!error || isStarting}
                className="w-16 h-16 rounded-full bg-white disabled:opacity-40 flex items-center justify-center shadow-lg hover:scale-105 active:scale-95 transition-transform"
                title="Take Photo"
                aria-label="Take Photo"
              >
                <div className="w-12 h-12 rounded-full border-4 border-black/80" />
              </button>

              <button
                onClick={() => setIsMirrored((prev) => !prev)}
                className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                  isMirrored
                    ? 'bg-blue-600/20 border-blue-500/40 text-blue-300'
                    : 'bg-white/5 border-white/10 text-neutral-400 hover:text-white'
                }`}
              >
                {isMirrored ? 'Mirrored' : 'Normal'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CameraModal;
