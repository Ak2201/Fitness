"use client";

import { useState } from "react";
import { caption, errorText } from "@/components/food/surfaces";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FoodItem } from "@/lib/food/types";
import { CameraScanner } from "./CameraScanner";

export function BarcodeTab({
  onSelect,
}: {
  onSelect: (item: FoodItem) => void;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const valid = /^\d{6,14}$/.test(code);

  const find = async (value: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/foods/off/${value}`);
      const body = await res.json();
      if (res.ok) onSelect(body.item);
      else setError(body.error ?? "Lookup failed.");
    } catch {
      setError("Lookup failed. Check your connection.");
    } finally {
      setLoading(false);
    }
  };

  const lookUp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return setError("Barcodes are 6–14 digits.");
    void find(code);
  };

  return (
    <div className="grid gap-4">
      <CameraScanner
        onCode={(scanned) => {
          setCode(scanned);
          void find(scanned);
        }}
      />
      <form onSubmit={lookUp} className="grid gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="barcode">Barcode number</Label>
          <Input
            id="barcode"
            inputMode="numeric"
            autoComplete="off"
            placeholder="e.g. 8901058000290"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            aria-invalid={Boolean(error)}
            className="tabular-nums"
          />
          <p className={caption}>Or type the digits under the barcode. Looked up in Open Food Facts.</p>
        </div>
        {error && (
          <p role="alert" className={errorText}>
            {error}
          </p>
        )}
        <Button type="submit" variant="secondary" size="lg" disabled={loading || !valid}>
          {loading ? "Looking up…" : "Look up"}
        </Button>
      </form>
    </div>
  );
}
