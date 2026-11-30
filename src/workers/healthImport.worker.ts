/// <reference lib="webworker" />
import { readHealthExport } from "@/lib/activity/readExport";

export type WorkerRequest = { file: File; minDate: string; maxDate: string };
export type WorkerMessage =
  | { kind: "progress"; fraction: number }
  | { kind: "done"; summary: Awaited<ReturnType<typeof readHealthExport>> }
  | { kind: "error"; message: string };

// Parses the export off the main thread so the page stays responsive. Nothing leaves the device here.
self.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const post = (m: WorkerMessage) => (self as unknown as Worker).postMessage(m);
  try {
    const summary = await readHealthExport(e.data.file, {
      minDate: e.data.minDate,
      maxDate: e.data.maxDate,
      onProgress: (fraction) => post({ kind: "progress", fraction }),
    });
    post({ kind: "done", summary });
  } catch (err) {
    post({
      kind: "error",
      message:
        err instanceof Error && err.message === "NO_EXPORT_XML"
          ? "Couldn't find the health data (export.xml) in that file. Choose the export.zip from the Health app."
          : "Couldn't read that file. Make sure it's the export.zip (or export.xml) from the Health app.",
    });
  }
};
