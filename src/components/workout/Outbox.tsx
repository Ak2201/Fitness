"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { saveSet } from "@/app/(app)/workout/actions";
import { enqueue, flushQueue, removeKey, setKey, type FlushResult, type QueuedSet, type SendResult } from "@/lib/offline/outbox";
import { loadQueue, saveQueue } from "@/lib/offline/store";
import type { SaveSetInput } from "@/lib/validation/workout";

export type SubmitResult = { status: "saved"; id?: string } | { status: "queued" } | { status: "error"; error: string };

export interface OutboxApi {
  /** The saved queue has been read from the phone. */
  loaded: boolean;
  /** Snapshot of what was queued when the page opened (used once to restore rows after a reload). */
  restored: readonly QueuedSet[];
  queue: readonly QueuedSet[];
  online: boolean;
  failed: FlushResult["failed"];
  submit: (input: SaveSetInput) => Promise<SubmitResult>;
  /** Drops a set from the queue; `id` is its server id if it was already uploaded from the queue. */
  discard: (key: string) => Promise<{ wasQueued: boolean; id?: string }>;
  discardWhere: (match: (q: QueuedSet) => boolean) => Promise<void>;
  /** Tries to upload everything now; resolves with what's still waiting. */
  flush: () => Promise<readonly QueuedSet[]>;
  isQueued: (key: string) => boolean;
  dismissFailed: () => void;
}

const SEND_TIMEOUT_MS = 8000;
const RETRY_MS = 20_000;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

const toSend = (r: Awaited<ReturnType<typeof saveSet>>): SendResult => (r.ok ? { ok: true, id: r.id } : { ok: false, error: r.error });

/** Without a provider (e.g. in isolated component tests) sets are sent straight away, no queue. */
const direct: OutboxApi = {
  loaded: true,
  restored: [],
  queue: [],
  online: true,
  failed: [],
  submit: async (input) => {
    const r = await saveSet(input);
    return r.ok ? { status: "saved", id: r.id } : { status: "error", error: r.error };
  },
  discard: async () => ({ wasQueued: false }),
  discardWhere: async () => {},
  flush: async () => [],
  isQueued: () => false,
  dismissFailed: () => {},
};

const OutboxContext = createContext<OutboxApi>(direct);
export const useOutbox = () => useContext(OutboxContext);

export interface OutboxStore {
  load: () => Promise<QueuedSet[]>;
  save: (q: QueuedSet[]) => Promise<void>;
}
const phoneStore: OutboxStore = { load: loadQueue, save: saveQueue };

/**
 * Saves sets through a queue that survives losing signal: if the server can't be reached (offline,
 * or no answer within 8 s) the set is kept on the phone and uploaded later, in order, one at a time.
 */
export function OutboxProvider({
  children,
  send = async (i) => toSend(await saveSet(i)),
  store = phoneStore,
  timeoutMs = SEND_TIMEOUT_MS,
}: {
  children: ReactNode;
  send?: (input: SaveSetInput) => Promise<SendResult>;
  store?: OutboxStore;
  timeoutMs?: number;
}) {
  const [queue, setQueue] = useState<QueuedSet[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [restored, setRestored] = useState<QueuedSet[]>([]);
  const [online, setOnline] = useState(true);
  const [failed, setFailed] = useState<FlushResult["failed"]>([]);
  const queueRef = useRef<QueuedSet[]>([]);
  const uploaded = useRef(new Map<string, string | undefined>());
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const sendRef = useRef(send);
  useEffect(() => {
    sendRef.current = send;
  }, [send]);

  // Every send and queue change runs one at a time, so an older copy of a set can't land after a newer one.
  const serial = useCallback(<T,>(op: () => Promise<T>): Promise<T> => {
    const next = chain.current.then(op, op);
    chain.current = next.catch(() => undefined);
    return next;
  }, []);

  // Resolves once the queue is written to the phone, so a set is never shown as "saved on this
  // phone" before it really is (closing the app right after tapping ✓ must not lose it).
  const persist = useCallback(
    (q: QueuedSet[]) => {
      queueRef.current = q;
      setQueue(q);
      return store.save(q);
    },
    [store],
  );

  const flush = useCallback(
    () =>
      serial(async () => {
        if (queueRef.current.length === 0) return queueRef.current;
        const r = await flushQueue(queueRef.current, (i) => withTimeout(sendRef.current(i), timeoutMs));
        for (const s of r.saved) uploaded.current.set(s.key, s.id);
        await persist(r.remaining);
        if (r.failed.length) setFailed((f) => [...f, ...r.failed]);
        setOnline(!r.offline);
        return r.remaining;
      }),
    [serial, timeoutMs, persist],
  );

  const submit = useCallback(
    (input: SaveSetInput) =>
      serial(async (): Promise<SubmitResult> => {
        const key = setKey(input);
        const queueIt = async (): Promise<SubmitResult> => {
          await persist(enqueue(queueRef.current, input, Date.now()));
          setOnline(false);
          return { status: "queued" };
        };
        if (typeof navigator !== "undefined" && navigator.onLine === false) return queueIt();
        let r: SendResult;
        try {
          r = await withTimeout(sendRef.current(input), timeoutMs);
        } catch {
          return queueIt();
        }
        if (!r.ok) return { status: "error", error: r.error };
        uploaded.current.set(key, r.id);
        const { queue: rest, removed } = removeKey(queueRef.current, key);
        if (removed) await persist(rest);
        setOnline(true);
        return { status: "saved", id: r.id };
      }),
    [serial, timeoutMs, persist],
  );

  const discard = useCallback(
    (key: string) =>
      serial(async () => {
        const { queue: rest, removed } = removeKey(queueRef.current, key);
        if (removed) await persist(rest);
        return { wasQueued: removed, id: uploaded.current.get(key) };
      }),
    [serial, persist],
  );

  const discardWhere = useCallback(
    (match: (q: QueuedSet) => boolean) =>
      serial(async () => {
        const rest = queueRef.current.filter((q) => !match(q));
        if (rest.length !== queueRef.current.length) await persist(rest);
      }),
    [serial, persist],
  );

  // Read the saved queue once, then try to upload it.
  useEffect(() => {
    let cancelled = false;
    void store.load().then((saved) => {
      if (cancelled) return;
      // Anything submitted in the moment before loading finished is newer: it wins.
      const merged = queueRef.current.reduce((q, item) => enqueue(q, item.input, item.queuedAt), saved);
      queueRef.current = merged;
      setQueue(merged);
      setRestored(saved);
      setLoaded(true);
      if (merged.length) void flush();
    });
    return () => {
      cancelled = true;
    };
  }, [store, flush]);

  // Retry when the connection comes back, when the app returns to the foreground, and every 20 s.
  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      void flush();
    };
    const onOffline = () => setOnline(false);
    const onVisible = () => {
      if (document.visibilityState === "visible") void flush();
    };
    const first = setTimeout(() => setOnline(navigator.onLine !== false), 0);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(first);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [flush]);

  useEffect(() => {
    if (queue.length === 0) return;
    const id = setInterval(() => void flush(), RETRY_MS);
    return () => clearInterval(id);
  }, [queue.length, flush]);

  const api = useMemo<OutboxApi>(
    () => ({
      loaded,
      restored,
      queue,
      online,
      failed,
      submit,
      discard,
      discardWhere,
      flush,
      isQueued: (key) => queue.some((q) => q.key === key),
      dismissFailed: () => setFailed([]),
    }),
    [loaded, restored, queue, online, failed, submit, discard, discardWhere, flush],
  );
  return <OutboxContext.Provider value={api}>{children}</OutboxContext.Provider>;
}
