"use client";

import { Download, Share2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { Sheet } from "@/components/ui/sheet";
import { StatusMessage } from "@/components/ui/status";
import { CARD_FONTS, CARD_HEIGHT, CARD_WIDTH, layoutShareCard, shareCardAlt, type CardTheme, type ShareCardData } from "@/lib/workouts/shareCard";
import { cssFont, drawShareCard, loadCardFonts, resolveCardFonts } from "./drawShareCard";

const THEMES = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
] as const;

type Status = { tone: "error" | "success"; text: string } | null;

/**
 * "Share" on a finished workout: previews the workout as a 1080 × 1350 image drawn in the browser, then hands the PNG
 * to the system share sheet (Web Share with files) or saves it. Nothing is uploaded by the app.
 */
export function ShareWorkout({ card }: { card: ShareCardData }) {
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<CardTheme>("light");
  const [file, setFile] = useState<File | null>(null);
  const [canShare, setCanShare] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Draw the image whenever the sheet opens or the card style changes. The PNG is made here, ahead of the tap,
  // because Safari only allows sharing straight from a tap (awaiting the encode inside it can lose that).
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const render = async () => {
      setBusy(true);
      setFile(null);
      setStatus(null);
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d") ?? null;
      if (!canvas || !ctx) {
        if (!cancelled) {
          setBusy(false);
          setStatus({ tone: "error", text: "This browser can't make the image." });
        }
        return;
      }
      const fonts = resolveCardFonts();
      await loadCardFonts(CARD_FONTS, fonts);
      if (cancelled) return;
      const ops = layoutShareCard(card, (text, font) => {
        ctx.font = cssFont(font, fonts);
        return ctx.measureText(text).width;
      });
      drawShareCard(ctx, ops, theme, fonts);
      const blob = await new Promise<Blob | null>((resolve) => {
        try {
          canvas.toBlob(resolve, "image/png");
        } catch {
          resolve(null);
        }
      });
      if (cancelled) return;
      setBusy(false);
      if (!blob) {
        setStatus({ tone: "error", text: "This browser can't make the image." });
        return;
      }
      const made = new File([blob], card.fileName, { type: "image/png" });
      setFile(made);
      setCanShare(typeof navigator !== "undefined" && typeof navigator.canShare === "function" && navigator.canShare({ files: [made] }));
    };
    void render();
    return () => {
      cancelled = true;
    };
  }, [open, theme, card]);

  const share = async () => {
    if (!file) return;
    setStatus(null);
    try {
      await navigator.share({ files: [file], title: card.name });
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") return; // closed the share sheet
      setStatus({ tone: "error", text: "Couldn't open sharing. Use Download image instead." });
    }
  };

  const download = () => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = card.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setStatus({ tone: "success", text: "Image saved." });
  };

  return (
    <>
      <Button type="button" variant="outline" size="lg" className="w-full" onClick={() => setOpen(true)}>
        <Share2 aria-hidden /> Share
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Share workout" description="The image is made on this device. Nothing is uploaded unless you share it.">
        <Segmented label="Card style" options={THEMES} value={theme} onChange={setTheme} />
        <canvas
          ref={canvasRef}
          width={CARD_WIDTH}
          height={CARD_HEIGHT}
          role="img"
          aria-label={shareCardAlt(card)}
          className="mx-auto block aspect-[4/5] h-auto w-full max-w-[min(100%,calc(55dvh*0.8))] rounded-xl border border-border/70 bg-surface-2"
        />
        <div aria-live="polite" className="min-h-0 empty:hidden">
          {busy && <p className="text-sm text-muted-foreground">Making image…</p>}
          {status && <StatusMessage tone={status.tone}>{status.text}</StatusMessage>}
        </div>
        <div className="sticky bottom-0 -mx-4 -mb-4 grid gap-2 border-t border-border/70 bg-card px-4 pt-3 pb-4 min-[30rem]:grid-flow-col min-[30rem]:auto-cols-fr">
          {canShare && (
            <Button type="button" size="lg" disabled={!file} onClick={share}>
              <Share2 aria-hidden /> Share image
            </Button>
          )}
          <Button type="button" variant={canShare ? "outline" : "default"} size="lg" disabled={!file} onClick={download}>
            <Download aria-hidden /> Download image
          </Button>
        </div>
      </Sheet>
    </>
  );
}
