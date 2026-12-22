import { cn } from "@/lib/cn";
import { backPar, course, coursePar, frontPar } from "./course";
import { type Scores, formatToPar, totalsFor } from "./scoring";
import { PLAYER_BALLS } from "./theme";

type Player = { name: string };

function scoreTone(strokes: number | null, par: number) {
  if (strokes === null) return "text-muted-foreground";
  if (strokes === 1) return "bg-warning/20 font-semibold text-foreground ring-1 ring-warning/60";
  if (strokes < par) return "bg-primary/12 font-semibold text-primary ring-1 ring-primary/40";
  if (strokes > par) return "text-foreground";
  return "text-foreground";
}

export function ScorecardTable({
  players,
  scores,
  currentHole,
}: {
  players: Player[];
  scores: Scores;
  currentHole?: number;
}) {
  const front = course.slice(0, 9);
  const back = course.slice(9);
  const cell = "px-2 py-2 text-center tabular-nums";
  const holeCell = (index: number) =>
    cn(cell, "min-w-9", currentHole === index && "bg-secondary text-secondary-foreground");

  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full min-w-[46rem] border-collapse text-base">
        <caption className="sr-only">
          Scorecard: strokes per hole for each player, with front nine, back nine and total.
        </caption>
        <thead>
          <tr className="border-b border-border bg-muted text-sm text-muted-foreground">
            <th scope="col" className="px-3 py-2 text-left font-medium">
              Hole
            </th>
            {front.map((hole, i) => (
              <th key={hole.slug} scope="col" className={holeCell(i)}>
                {hole.number}
              </th>
            ))}
            <th scope="col" className={cn(cell, "font-semibold text-foreground")}>
              Out
            </th>
            {back.map((hole, i) => (
              <th key={hole.slug} scope="col" className={holeCell(i + 9)}>
                {hole.number}
              </th>
            ))}
            <th scope="col" className={cn(cell, "font-semibold text-foreground")}>
              In
            </th>
            <th scope="col" className={cn(cell, "font-semibold text-foreground")}>
              Tot
            </th>
            <th scope="col" className={cn(cell, "font-semibold text-foreground")}>
              ±
            </th>
          </tr>
          <tr className="border-b border-border text-sm text-muted-foreground">
            <th scope="row" className="px-3 py-1.5 text-left font-medium">
              Par
            </th>
            {front.map((hole) => (
              <td key={hole.slug} className={cell}>
                {hole.par}
              </td>
            ))}
            <td className={cn(cell, "font-medium")}>{frontPar}</td>
            {back.map((hole) => (
              <td key={hole.slug} className={cell}>
                {hole.par}
              </td>
            ))}
            <td className={cn(cell, "font-medium")}>{backPar}</td>
            <td className={cn(cell, "font-medium")}>{coursePar}</td>
            <td className={cell} />
          </tr>
        </thead>
        <tbody>
          {players.map((player, p) => {
            const row = scores[p] ?? [];
            const totals = totalsFor(row);
            const renderScore = (strokes: number | null, i: number) => (
              <td key={i} className={cn(cell, currentHole === i && "bg-secondary/60")}>
                <span
                  className={cn(
                    "inline-flex size-7 items-center justify-center rounded-full",
                    scoreTone(strokes, course[i].par),
                  )}
                >
                  {strokes ?? "–"}
                </span>
              </td>
            );
            return (
              <tr key={p} className="border-b border-border last:border-b-0">
                <th scope="row" className="px-3 py-2 text-left font-medium whitespace-nowrap">
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden
                      className="size-3 shrink-0 rounded-full border border-foreground/25"
                      style={{ backgroundColor: PLAYER_BALLS[p].color }}
                    />
                    {player.name}
                  </span>
                </th>
                {row.slice(0, 9).map((s, i) => renderScore(s, i))}
                <td className={cn(cell, "font-semibold")}>{totals.front ?? "–"}</td>
                {row.slice(9).map((s, i) => renderScore(s, i + 9))}
                <td className={cn(cell, "font-semibold")}>{totals.back ?? "–"}</td>
                <td className={cn(cell, "font-semibold")}>{totals.total ?? "–"}</td>
                <td className={cn(cell, "font-semibold")}>
                  {totals.played ? formatToPar(totals.toPar) : "–"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
