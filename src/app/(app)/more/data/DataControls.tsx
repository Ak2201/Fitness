"use client";

import { strToU8, zipSync } from "fflate";
import { Download, Images, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { SectionHeader } from "@/components/layout/SectionHeader";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon-tile";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatusMessage } from "@/components/ui/status";
import { clearDeviceData } from "@/components/pwa/deviceData";
import { cn } from "@/lib/utils";
import { cardSection, fieldErrorText, pageGrid } from "../styles";
import { deleteAccount, photoDownloadLinks } from "./actions";

function saveFile(data: Blob, name: string) {
  const url = URL.createObjectURL(data);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function DataControls() {
  const [photoState, setPhotoState] = useState<string | null>(null);
  const [confirm, setConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // Photos are zipped here in the browser, straight from private storage; they never pass through our server.
  const downloadPhotos = () =>
    start(async () => {
      setPhotoState("Preparing…");
      const r = await photoDownloadLinks();
      if (!r.ok) return setPhotoState(r.error);
      if (r.files.length === 0) return setPhotoState("You don't have any photos.");
      const files: Record<string, Uint8Array> = {};
      for (const [i, f] of r.files.entries()) {
        setPhotoState(`Downloading ${i + 1} of ${r.files.length}…`);
        const res = await fetch(f.url);
        if (!res.ok) return setPhotoState("A photo couldn't be downloaded. Please try again.");
        files[f.name] = new Uint8Array(await res.arrayBuffer());
      }
      files["README.txt"] = strToU8("Your FitPlan photos. Progress photos are named date-pose.jpg; workout photos are in workouts/, named date-n.jpg.\n");
      saveFile(new Blob([zipSync(files, { level: 0 }) as BlobPart], { type: "application/zip" }), `fitplan-photos-${new Date().toISOString().slice(0, 10)}.zip`);
      setPhotoState(`Saved ${r.files.length} ${r.files.length === 1 ? "photo" : "photos"}.`);
    });

  const remove = () =>
    start(async () => {
      setError(null);
      const r = await deleteAccount({ confirm });
      if (!r.ok) return setError(r.error);
      await clearDeviceData({ tellServer: false }); // the server copy is already gone
      window.location.replace("/goodbye");
    });

  return (
    <div className={pageGrid}>
      <section className={cardSection} aria-labelledby="export-h">
        <div className="flex min-w-0 items-center gap-3">
          <IconTile size="lg">
            <Download />
          </IconTile>
          <SectionHeader id="export-h" title="Download a copy" />
        </div>
        <p className="text-sm text-muted-foreground">
          A ZIP of spreadsheet files (CSV): food, workouts and sets, weigh-ins, measurements, activity, plans and settings.
        </p>
        <div className="grid gap-3">
          <a href="/api/export" download className={cn(buttonVariants({ variant: "secondary", size: "lg" }), "w-full")}>
            <Download aria-hidden /> Download my data
          </a>
          <Button variant="outline" size="lg" className="w-full" onClick={downloadPhotos} disabled={pending}>
            <Images aria-hidden /> Download photos
          </Button>
        </div>
        {photoState && (
          <StatusMessage tone="info" role="status" className="rounded-2xl">
            {photoState}
          </StatusMessage>
        )}
      </section>

      <section className={cn(cardSection, "border-destructive/40")} aria-labelledby="delete-h">
        <h2 id="delete-h" className="text-base font-semibold text-danger-text">
          Delete my account
        </h2>
        <p className="text-sm text-muted-foreground">
          Permanently deletes your account and everything in it: every log, plan, photo and setting. This can&apos;t be undone. Download a copy first if you
          might want it.
        </p>
        {deleting ? (
          <Card variant="tint" tone="danger" role="alertdialog" aria-labelledby="delete-q" className="gap-3">
            <Label id="delete-q" htmlFor="delete-confirm" className="gap-1 leading-5">
              Type <span className="font-mono">DELETE</span> to confirm
            </Label>
            <Input id="delete-confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" autoCapitalize="characters" />
            <div className="flex flex-wrap gap-3">
              <Button variant="outline" className="flex-1" onClick={() => setDeleting(false)} disabled={pending}>
                Keep my account
              </Button>
              <Button variant="destructive-solid" className="flex-1" onClick={remove} disabled={pending || confirm !== "DELETE"}>
                {pending ? "Deleting…" : "Delete everything"}
              </Button>
            </div>
          </Card>
        ) : (
          <Button variant="destructive" size="lg" className="w-full" onClick={() => setDeleting(true)}>
            <Trash2 aria-hidden /> Delete my account…
          </Button>
        )}
        {error && (
          <p role="alert" className={fieldErrorText}>
            {error}
          </p>
        )}
      </section>
    </div>
  );
}
