"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import type { RoundMode } from "./challenge";
import type { BoardRow } from "./leaderboard";
import { formatToPar } from "./scoring";

export function Leaderboard({ mode, refresh = 0 }: { mode: RoundMode; refresh?: number }) {
  const [scope, setScope] = useState<"today" | "all">("today");
  const [result, setResult] = useState<{ key: string; rows: BoardRow[]; error: string } | null>(null);
  const key = `${mode}:${scope}:${refresh}`;

  useEffect(() => {
    let cancel = false;
    fetch(`/api/leaderboard?mode=${mode}&scope=${scope}`)
      .then(async (res) => {
        const data = (await res.json()) as { board?: BoardRow[]; error?: string };
        if (!res.ok) throw new Error(data.error || "Could not load the board.");
        if (!cancel) setResult({ key, rows: data.board ?? [], error: "" });
      })
      .catch((err: unknown) => {
        if (!cancel) {
          setResult({
            key,
            rows: [],
            error: err instanceof Error ? err.message : "Could not load the board.",
          });
        }
      });
    return () => {
      cancel = true;
    };
  }, [mode, scope, refresh, key]);

  const fresh = result?.key === key ? result : null;
  const rows = fresh?.rows ?? null;
  const error = fresh?.error ?? "";

  return (
    <section aria-labelledby="board-title" className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-5 shadow-card">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="board-title" className="text-lg font-semibold tracking-tight">
            Leaderboard
          </h2>
          <p className="text-sm text-muted-foreground">
            Casual board. Finished 18-hole rounds only. Scores are checked for a possible card, not replayed.
          </p>
        </div>
        <div className="flex gap-1 rounded-lg bg-muted p-1">
          {(["today", "all"] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setScope(value)}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium",
                scope === value ? "bg-surface text-foreground shadow-card" : "text-muted-foreground",
              )}
            >
              {value === "today" ? "Today" : "All time"}
            </button>
          ))}
        </div>
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
      {rows && rows.length === 0 && !error && (
        <p className="text-sm text-muted-foreground">No rounds posted yet. Finish 18 and put a name up.</p>
      )}
      {rows && rows.length > 0 && (
        <ol className="flex flex-col divide-y divide-border">
          {rows.map((row, i) => (
            <li key={`${row.name}-${row.playedOn}-${i}`} className="flex items-center gap-3 py-2 pr-1 text-base">
              <span className="w-6 text-right tabular-nums text-muted-foreground">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate font-medium">{row.name}</span>
              <span className="tabular-nums">{row.total}</span>
              <span className="w-10 text-right tabular-nums text-muted-foreground">{formatToPar(row.toPar)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
