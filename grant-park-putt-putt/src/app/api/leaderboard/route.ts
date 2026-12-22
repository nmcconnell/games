import { chicagoDate } from "@/game/challenge";
import { type BoardRow, isRoundMode, readSubmission } from "@/game/leaderboard";
import { sql } from "@/lib/db";

const hits = new Map<string, number[]>();

function clientKey(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || "local";
}

function limited(key: string) {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((at) => now - at < 60 * 60 * 1000);
  if (recent.length >= 20 || (recent.length > 0 && now - recent[recent.length - 1] < 8000)) {
    hits.set(key, recent);
    return true;
  }
  recent.push(now);
  hits.set(key, recent);
  return false;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("mode") ?? "day";
  const scope = url.searchParams.get("scope") ?? "today";
  if (!isRoundMode(mode) || (scope !== "today" && scope !== "all")) {
    return Response.json({ error: "Unknown board." }, { status: 400 });
  }
  const date = chicagoDate();
  const rows =
    scope === "today"
      ? await sql<BoardRow>(
          `select name, total, to_par as "toPar", challenge_date::text as "playedOn"
           from rounds
           where mode = $1 and challenge_date = $2
           order by total asc, created_at asc
           limit 20`,
          [mode, date],
        )
      : await sql<BoardRow>(
          `select distinct on (name_key) name, total, to_par as "toPar", challenge_date::text as "playedOn"
           from rounds
           where mode = $1
           order by name_key, total asc, created_at asc`,
          [mode],
        );
  const board =
    scope === "all"
      ? [...rows].sort((a, b) => a.total - b.total || a.playedOn.localeCompare(b.playedOn)).slice(0, 20)
      : rows;
  return Response.json({ date, mode, scope, board });
}

export async function POST(request: Request) {
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > 2000) return Response.json({ error: "That card is too large." }, { status: 413 });
  if (limited(clientKey(request))) {
    return Response.json({ error: "Wait a moment before posting another round." }, { status: 429 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send a finished round." }, { status: 400 });
  }
  const parsed = readSubmission(body);
  if ("error" in parsed) return Response.json({ error: parsed.error }, { status: 400 });

  await sql(
    `insert into rounds (name, name_key, mode, challenge_date, total, to_par, scores)
     values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (name_key, mode, challenge_date)
     do update set
       name = excluded.name,
       total = excluded.total,
       to_par = excluded.to_par,
       scores = excluded.scores,
       created_at = now()
     where rounds.total > excluded.total`,
    [parsed.name, parsed.nameKey, parsed.mode, parsed.challengeDate, parsed.total, parsed.toPar, parsed.scores],
  );
  return Response.json({ ok: true });
}
