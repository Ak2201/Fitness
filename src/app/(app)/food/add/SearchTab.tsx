"use client";

import { CircleAlert, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import type { FoodItem, SearchResult } from "@/lib/food/types";
import { caption, errorText } from "@/components/food/surfaces";
import { SOURCE_LABELS } from "@/lib/food/urls";
import { FoodList } from "./FoodList";

export function SearchTab({ onSelect, onActive, autoFocus = true }: { onSelect: (item: FoodItem) => void; onActive?: (searching: boolean) => void; autoFocus?: boolean }) {
  const [q, setQ] = useState("");
  const [result, setResult] = useState<SearchResult | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) return;
    const timer = setTimeout(async () => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setStatus("loading");
      try {
        const res = await fetch(`/api/foods/search?q=${encodeURIComponent(query)}`, { signal: ctrl.signal });
        const body = await res.json();
        if (!res.ok) {
          setStatus("error");
          setMessage(body.error ?? "Search failed.");
          return;
        }
        setResult(body);
        setStatus("idle");
      } catch (e) {
        if ((e as Error).name !== "AbortError") {
          setStatus("error");
          setMessage("Search failed. Check your connection.");
        }
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [q]);

  /** USDA search results lack household servings; fetch them before showing the amount picker. */
  const select = async (item: FoodItem) => {
    if (item.source !== "usda") return onSelect(item);
    setBusyId(item.sourceId);
    try {
      const res = await fetch(`/api/foods/usda/${item.sourceId}`);
      onSelect(res.ok ? (await res.json()).item : item);
    } catch {
      onSelect(item);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="grid gap-3">
      <div className="sticky top-0 z-10 bg-background py-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            autoFocus={autoFocus}
            placeholder="Search foods: roti, dal, idli, banana…"
            aria-label="Search foods"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              onActive?.(e.target.value.trim().length >= 2);
              if (e.target.value.trim().length < 2) {
                setResult(null);
                setStatus("idle");
              }
            }}
            className="pl-10"
          />
        </div>
      </div>

      {status === "loading" && <p className={caption} aria-live="polite">Searching…</p>}
      {status === "error" && (
        <p role="alert" className={errorText}>
          {message}
        </p>
      )}
      {result && result.unavailable.length > 0 && (
        <p className="flex items-start gap-1.5 text-[13px] leading-[18px] font-medium text-warning-text">
          <CircleAlert className="mt-px size-4 shrink-0" aria-hidden />
          {result.unavailable.map((s) => SOURCE_LABELS[s]).join(" and ")} didn&apos;t respond, so results may be incomplete.
        </p>
      )}
      {result && result.items.length === 0 && status === "idle" && (
        <p className="text-sm text-muted-foreground">No matches. Try a simpler word, or add it under My foods.</p>
      )}
      {result && result.items.length > 0 && <FoodList items={result.items} onSelect={select} busyId={busyId} />}
    </div>
  );
}
