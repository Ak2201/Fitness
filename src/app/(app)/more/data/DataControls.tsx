"use client";

import { strToU8, zipSync } from "fflate";
import { Download, Images, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { clearDeviceData } from "@/components/pwa/deviceData";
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
      if (r.files.length === 0) return setPhotoState("You don't have any progress photos.");
      const files: Record<string, Uint8Array> = {};
      for (const [i, f] of r.files.entries()) {
        setPhotoState(`Downloading ${i + 1} of ${r.files.length}…`);
        const res = await fetch(f.url);
        if (!res.ok) return setPhotoState("A photo couldn't be downloaded. Please try again.");
        files[f.name] = new Uint8Array(await res.arrayBuffer());
      }
      files["README.txt"] = strToU8("Your FitPlan progress photos, named date-pose.jpg.\n");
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
    <div className="grid gap-5">
      <section className="grid gap-3 rounded-xl border bg-card p-4" aria-labelledby="export-h">
        <h2 id="export-h" className="font-semibold">
          Download a copy
        </h2>
        <p className="text-sm text-muted-foreground">
          A ZIP of spreadsheet files (CSV): food, workouts and sets, weigh-ins, measurements, activity, plans and settings.
        </p>
        <a href="/api/export" download className="flex h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">
          <Download className="size-4" aria-hidden /> Download my data
        </a>
        <Button variant="outline" className="h-11" onClick={downloadPhotos} disabled={pending}>
          <Images aria-hidden /> Download photos
        </Button>
        {photoState && (
          <p role="status" className="text-sm text-muted-foreground">
            {photoState}
          </p>
        )}
      </section>

      <section className="grid gap-3 rounded-xl border border-destructive/40 bg-card p-4" aria-labelledby="delete-h">
        <h2 id="delete-h" className="font-semibold text-destructive">
          Delete my account
        </h2>
        <p className="text-sm text-muted-foreground">
          Permanently deletes your account and everything in it: every log, plan, photo and setting. This can&apos;t be undone. Download a copy first if you
          might want it.
        </p>
        {deleting ? (
          <div role="alertdialog" aria-labelledby="delete-q" className="grid gap-2">
            <label id="delete-q" htmlFor="delete-confirm" className="text-sm font-medium">
              Type <span className="font-mono">DELETE</span> to confirm
            </label>
            <Input id="delete-confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" autoCapitalize="characters" className="h-11 text-base" />
            <div className="flex gap-2">
              <Button variant="outline" className="h-11 flex-1" onClick={() => setDeleting(false)} disabled={pending}>
                Keep my account
              </Button>
              <Button variant="destructive" className="h-11 flex-1" onClick={remove} disabled={pending || confirm !== "DELETE"}>
                {pending ? "Deleting…" : "Delete everything"}
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="outline" className="h-11 border-destructive/40 text-destructive" onClick={() => setDeleting(true)}>
            <Trash2 aria-hidden /> Delete my account…
          </Button>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </section>
    </div>
  );
}
