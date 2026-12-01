"use client";

import { Camera, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { normalizeScan, PRODUCT_FORMATS } from "@/lib/food/barcode";

interface Detected {
  rawValue: string;
  format: string;
}
interface Detector {
  detect: (source: HTMLVideoElement) => Promise<Detected[]>;
}

/**
 * Uses the browser's own barcode reader where there is one (Android Chrome); elsewhere (iPhone)
 * loads a WebAssembly reader served from this app. Nothing leaves the phone except the final number.
 */
async function makeDetector(): Promise<Detector> {
  const native = (window as unknown as { BarcodeDetector?: { new (o: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> } })
    .BarcodeDetector;
  if (native) {
    const supported = (await native.getSupportedFormats?.().catch(() => [])) ?? [];
    if (PRODUCT_FORMATS.some((f) => supported.includes(f))) return new native({ formats: [...PRODUCT_FORMATS] });
  }
  const { BarcodeDetector, prepareZXingModule } = await import("barcode-detector/ponyfill");
  prepareZXingModule({
    overrides: { locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? `/vendor/${path}` : prefix + path) },
  });
  return new BarcodeDetector({ formats: [...PRODUCT_FORMATS] }) as unknown as Detector;
}

function cameraError(e: unknown): string {
  const name = (e as { name?: string })?.name;
  if (name === "NotAllowedError" || name === "SecurityError") return "Camera access was blocked. Allow the camera for this site in your browser settings, or type the number below.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No camera found. Type the number below instead.";
  return "Couldn't start the camera. Type the number below instead.";
}

export function CameraScanner({ onCode }: { onCode: (code: string) => void }) {
  const [state, setState] = useState<"idle" | "starting" | "scanning" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [supported, setSupported] = useState(true);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const loop = useRef<number | null>(null);

  const stop = useCallback(() => {
    if (loop.current !== null) clearTimeout(loop.current);
    loop.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setSupported(Boolean(navigator.mediaDevices?.getUserMedia)), 0);
    return () => {
      clearTimeout(t);
      stop();
    };
  }, [stop]);

  const start = async () => {
    setError(null);
    setState("starting");
    try {
      const [s, detector] = await Promise.all([
        navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false }),
        makeDetector(),
      ]);
      stream.current = s;
      const v = video.current!;
      v.srcObject = s;
      await v.play();
      setState("scanning");
      const tick = async () => {
        if (!stream.current) return;
        try {
          if (v.readyState >= 2) {
            for (const d of await detector.detect(v)) {
              const code = normalizeScan(d);
              if (code) {
                stop();
                setState("idle");
                try {
                  navigator.vibrate?.(60);
                } catch {
                  // not available on iPhone
                }
                onCode(code);
                return;
              }
            }
          }
        } catch {
          // A frame that couldn't be read: try the next one.
        }
        loop.current = window.setTimeout(tick, 180);
      };
      void tick();
    } catch (e) {
      stop();
      setState("error");
      setError(cameraError(e));
    }
  };

  if (!supported) return null;

  return (
    <div className="grid gap-2">
      {state === "scanning" || state === "starting" ? (
        <div className="relative overflow-hidden rounded-xl bg-black">
          <video ref={video} className="aspect-[4/3] w-full object-cover" playsInline muted aria-label="Camera view for scanning a barcode" />
          <div className="pointer-events-none absolute inset-x-8 top-1/2 h-24 -translate-y-1/2 rounded-lg border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" aria-hidden />
          <p className="absolute inset-x-0 bottom-2 text-center text-sm text-white" role="status">
            {state === "starting" ? "Starting camera…" : "Point at the barcode"}
          </p>
          <button
            type="button"
            onClick={() => {
              stop();
              setState("idle");
            }}
            className="absolute top-2 right-2 grid size-10 place-items-center rounded-full bg-black/60 text-white"
            aria-label="Stop scanning"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
      ) : (
        <>
          {/* The video element must exist before the stream is attached. */}
          <video ref={video} className="hidden" playsInline muted />
          <button type="button" onClick={start} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-primary font-medium text-primary-foreground active:scale-[0.99]">
            <Camera className="size-5" aria-hidden /> Scan with camera
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
