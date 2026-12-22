"use client";

import { useSearchParams } from "next/navigation";
import {
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Badge, Button, Input } from "@/components/ui";
import { cn } from "@/lib/cn";
import { SoundBoard } from "./audio";
import { Leaderboard } from "./board";
import { type RoundMode, chicagoDate, courseFor, maxStrokesFor } from "./challenge";
import {
  OB_PENALTY,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  course,
  coursePar,
} from "./course";
import { type PersonalBests, loadBests, rememberHole, rememberRound, serverBests, subscribeBests } from "./records";
import {
  ArrowRightIcon,
  CloseIcon,
  FlagIcon,
  ResetIcon,
  ScorecardIcon,
  SoundOffIcon,
  SoundOnIcon,
} from "./icons";
import { powerColor, renderHole } from "./render";
import { ScorecardTable } from "./scorecard";
import {
  type ResultTone,
  type Scores,
  bestHoles,
  emptyScores,
  formatToPar,
  scoreLabel,
  totalsFor,
} from "./scoring";
import { HoleSession } from "./session";
import { PLAYER_BALLS } from "./theme";

type Phase = "lobby" | "play" | "final";
type Player = { name: string };
type HoleResult = {
  player: number;
  hole: number;
  strokes: number;
  holedOut: boolean;
  label: string;
  tone: ResultTone;
};

const MAX_PLAYERS = 4;

function parseHole(value: string | null) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= course.length ? n - 1 : null;
}

function ensureSound(ref: RefObject<SoundBoard | null>) {
  ref.current ??= new SoundBoard();
  return ref.current;
}

function displayName(player: Player, index: number) {
  return player.name.trim() || `Player ${index + 1}`;
}

export function PuttPuttGame() {
  const searchParams = useSearchParams();
  const [initialHole] = useState(() => parseHole(searchParams.get("hole")));
  const [phase, setPhase] = useState<Phase>(initialHole === null ? "lobby" : "play");
  const [players, setPlayers] = useState<Player[]>([{ name: "" }]);
  const [holeIndex, setHoleIndex] = useState(initialHole ?? 0);
  const [playerIndex, setPlayerIndex] = useState(0);
  const [round, setRound] = useState(0);
  const [scores, setScores] = useState<Scores>(() => emptyScores(1));
  const [strokes, setStrokes] = useState(0);
  const [result, setResult] = useState<HoleResult | null>(null);
  const [muted, setMuted] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [scorecardOpen, setScorecardOpen] = useState(false);
  const [holesOpen, setHolesOpen] = useState(false);
  const [mode, setMode] = useState<RoundMode>("day");
  const [challengeDate] = useState(() => chicagoDate());
  const [fullRound, setFullRound] = useState(initialHole === null);
  const bests = useSyncExternalStore(subscribeBests, loadBests, serverBests);
  const [boardNote, setBoardNote] = useState("");
  const [boardEpoch, setBoardEpoch] = useState(0);
  const holes = useMemo(() => courseFor(challengeDate, mode), [challengeDate, mode]);
  const maxStrokes = maxStrokesFor(mode);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const powerFillRef = useRef<HTMLDivElement>(null);
  const powerMeterRef = useRef<HTMLDivElement>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const sessionRef = useRef<HoleSession | null>(null);
  const soundRef = useRef<SoundBoard | null>(null);
  const inputEnabledRef = useRef(false);
  const ballColorRef = useRef<string>(PLAYER_BALLS[0].color);
  const portraitRef = useRef(false);

  const hole = holes[holeIndex];
  const names = players.map(displayName);
  const currentName = names[playerIndex] ?? names[0];
  const roundToPar = totalsFor(scores[playerIndex] ?? []);

  useEffect(() => {
    inputEnabledRef.current = phase === "play" && !result && !scorecardOpen && !holesOpen;
    ballColorRef.current = PLAYER_BALLS[playerIndex]?.color ?? PLAYER_BALLS[0].color;
  });

  useEffect(() => {
    const sound = ensureSound(soundRef);
    const current = holes[holeIndex];
    sessionRef.current = new HoleSession(current, sound, {
      onStroke: setStrokes,
      onAnnounce: setAnnouncement,
      onComplete: (count, holedOut) => {
        const { label, tone } = scoreLabel(count, current.par, holedOut, maxStrokes);
        rememberHole(holeIndex, count);
        sound.fanfare(tone);
        setScores((prev) =>
          prev.map((row, p) => (p === playerIndex ? row.map((s, h) => (h === holeIndex ? count : s)) : row)),
        );
        setResult({ player: playerIndex, hole: holeIndex, strokes: count, holedOut, label, tone });
        setAnnouncement(
          `${label}. ${count} ${count === 1 ? "stroke" : "strokes"} on hole ${current.number}.`,
        );
      },
    }, maxStrokes);
  }, [holeIndex, playerIndex, round, holes, maxStrokes]);

  useEffect(() => {
    ensureSound(soundRef).setMuted(muted);
  }, [muted]);

  useEffect(() => {
    if (result) nextButtonRef.current?.focus();
  }, [result]);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (phase === "lobby") url.searchParams.delete("hole");
    else url.searchParams.set("hole", String(holeIndex + 1));
    if (url.href !== window.location.href) window.history.replaceState(null, "", url);
  }, [holeIndex, phase]);

  // Render loop: fixed-step physics inside HoleSession, drawn every animation frame.
  useEffect(() => {
    const canvas = canvasRef.current;
    const frame = frameRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !frame || !ctx) return;
    const fontFamily = getComputedStyle(canvas).fontFamily || "sans-serif";
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const wide = window.matchMedia("(min-width: 40rem)");
    const view = { scale: 0, dpr: 1, portrait: false };
    const resize = () => {
      const width = frame.clientWidth;
      if (!width) return;
      const portrait = !wide.matches;
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const across = portrait ? WORLD_HEIGHT : WORLD_WIDTH;
      const along = portrait ? WORLD_WIDTH : WORLD_HEIGHT;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(width * (along / across) * dpr);
      view.scale = width / across;
      view.dpr = dpr;
      view.portrait = portrait;
      portraitRef.current = portrait;
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(frame);
    wide.addEventListener("change", resize);

    let raf = 0;
    let last = performance.now();
    let lastPower = -1;
    const loop = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const session = sessionRef.current;
      if (session && view.scale > 0) {
        session.inputEnabled = inputEnabledRef.current;
        session.update(dt);
        renderHole(ctx, session, {
          ...view,
          fontFamily,
          reducedMotion: motion.matches,
          ballColor: ballColorRef.current,
        });
        const power = session.canAim ? Math.round(session.power * 100) : 0;
        if (power !== lastPower && powerFillRef.current && powerMeterRef.current) {
          powerFillRef.current.style.width = `${power}%`;
          powerFillRef.current.style.backgroundColor = powerColor(power / 100);
          powerMeterRef.current.setAttribute("aria-valuenow", String(power));
          lastPower = power;
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      wide.removeEventListener("change", resize);
    };
  }, []);

  // Keyboard play: arrows aim and set power, Space charges, Enter putts, R resets.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true'], dialog")) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "m" || e.key === "M") {
        setMuted((m) => !m);
        return;
      }
      const session = sessionRef.current;
      if (!session || !inputEnabledRef.current) return;
      const onControl = Boolean(target?.closest("button, a"));
      const fine = e.shiftKey;
      switch (e.key) {
        case "ArrowLeft":
        case "ArrowRight":
          e.preventDefault();
          session.rotateAim(((e.key === "ArrowLeft" ? -1 : 1) * (fine ? 0.25 : 1.5) * Math.PI) / 180);
          break;
        case "ArrowUp":
        case "ArrowDown":
          e.preventDefault();
          session.nudgePower((e.key === "ArrowUp" ? 1 : -1) * (fine ? 0.01 : 0.04));
          break;
        case " ":
          if (onControl) return;
          e.preventDefault();
          ensureSound(soundRef).unlock();
          if (!e.repeat) session.startCharge();
          break;
        case "Enter":
          if (onControl) return;
          e.preventDefault();
          ensureSound(soundRef).unlock();
          session.shoot();
          break;
        case "r":
        case "R":
          session.resetShot();
          break;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key !== " ") return;
      const session = sessionRef.current;
      if (session?.charging) {
        e.preventDefault();
        session.releaseCharge();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  const focusCanvas = () => requestAnimationFrame(() => canvasRef.current?.focus());

  const startRound = (startHole = 0, nextMode: RoundMode = mode) => {
    ensureSound(soundRef).unlock();
    setMode(nextMode);
    setScores(emptyScores(players.length));
    setHoleIndex(startHole);
    setPlayerIndex(0);
    setStrokes(0);
    setResult(null);
    setFullRound(startHole === 0);
    setBoardNote("");
    setRound((r) => r + 1);
    setPhase("play");
    focusCanvas();
  };

  const teeOff = (e: FormEvent) => {
    e.preventDefault();
    startRound(0);
  };

  const advance = () => {
    setResult(null);
    setStrokes(0);
    if (playerIndex < players.length - 1) {
      setPlayerIndex(playerIndex + 1);
    } else if (holeIndex < course.length - 1) {
      setHoleIndex(holeIndex + 1);
      setPlayerIndex(0);
    } else {
      setPhase("final");
      return;
    }
    focusCanvas();
  };

  const jumpTo = (index: number) => {
    setHolesOpen(false);
    if (phase !== "play") {
      startRound(index);
      return;
    }
    setFullRound(false);
    setHoleIndex(index);
    setPlayerIndex(0);
    setStrokes(0);
    setResult(null);
    setRound((r) => r + 1);
    focusCanvas();
  };

  const setPlayerCount = (count: number) => {
    setPlayers((prev) =>
      Array.from({ length: count }, (_, i) => prev[i] ?? { name: "" }),
    );
  };

  const onPointer = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (portraitRef.current) {
      const scale = rect.width / WORLD_HEIGHT;
      return {
        point: { x: (e.clientY - rect.top) / scale, y: WORLD_HEIGHT - (e.clientX - rect.left) / scale },
        scale,
      };
    }
    const scale = rect.width / WORLD_WIDTH;
    return { point: { x: (e.clientX - rect.left) / scale, y: (e.clientY - rect.top) / scale }, scale };
  };

  const nextLabel = (() => {
    if (!result) return "";
    if (playerIndex < players.length - 1) return `Next up: ${names[playerIndex + 1]}`;
    if (holeIndex < holes.length - 1) return `Hole ${holeIndex + 2}: ${holes[holeIndex + 1].name}`;
    return "See final scorecard";
  })();

  const strokesLeft = maxStrokes - strokes;

  return (
    <div className="flex flex-col gap-6">
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>

      {phase === "lobby" && (
        <>
          <Lobby
            players={players}
            mode={mode}
            challengeDate={challengeDate}
            bests={bests}
            onMode={setMode}
            onCount={setPlayerCount}
            onName={(i, name) =>
              setPlayers((prev) => prev.map((p, j) => (j === i ? { name } : p)))
            }
            onSubmit={teeOff}
            onBrowseHoles={() => setHolesOpen(true)}
          />
          <Leaderboard mode={mode} refresh={boardEpoch} />
        </>
      )}

      {phase === "final" && (
        <>
          <FinalScorecard
            names={names}
            scores={scores}
            mode={mode}
            maxStrokes={maxStrokes}
            fullRound={fullRound}
            challengeDate={challengeDate}
            boardNote={boardNote}
            onPosted={(note) => {
              setBoardNote(note);
              setBoardEpoch((n) => n + 1);
            }}
            onPlayAgain={() => startRound(0, mode)}
            onNightRound={() => startRound(0, "night")}
            onChangePlayers={() => setPhase("lobby")}
          />
          <Leaderboard mode={mode} refresh={boardEpoch} />
        </>
      )}

      <section
        aria-labelledby="hole-title"
        className={cn(
          "flex flex-col gap-4 rounded-xl border border-border bg-surface p-2 pt-4 shadow-card sm:p-5",
          phase === "final" && "hidden",
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 px-1">
          <div className="flex min-w-0 flex-col gap-1.5">
            <h2 id="hole-title" className="flex items-baseline gap-3 text-2xl font-semibold tracking-tight text-balance">
              <span className="tabular-nums text-muted-foreground">
                {phase === "lobby" ? "Preview" : hole.number}
              </span>
              <span>{phase === "lobby" ? `Hole 1 · ${hole.name}` : hole.name}</span>
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="tabular-nums">
                Par {hole.par}
              </Badge>
              {hole.signature && <Badge variant="warning">City Mini Golf signature</Badge>}
              <span className="text-sm text-muted-foreground tabular-nums">
                Hole {hole.number} of {holes.length}
                {mode === "night" ? " · Night round" : ""}
              </span>
            </div>
          </div>
          {phase === "play" && (
            <dl className="flex flex-wrap items-center gap-x-6 gap-y-2">
              {players.length > 1 && (
                <Stat label="Putting">
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden
                      className="size-3.5 rounded-full border border-foreground/30"
                      style={{ backgroundColor: PLAYER_BALLS[playerIndex].color }}
                    />
                    {currentName}
                  </span>
                </Stat>
              )}
              <Stat label="Strokes">
                <span className="tabular-nums">
                  {strokes}
                  <span className="text-muted-foreground"> / {maxStrokes}</span>
                </span>
              </Stat>
              <Stat label="Round">
                <span className="tabular-nums">
                  {roundToPar.played ? formatToPar(roundToPar.toPar) : "E"}
                </span>
              </Stat>
            </dl>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 px-1">
          <Button variant="outline" size="sm" onClick={() => setHolesOpen(true)}>
            <FlagIcon />
            Holes
          </Button>
          <Button variant="outline" size="sm" onClick={() => setScorecardOpen(true)}>
            <ScorecardIcon />
            Scorecard
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-pressed={!muted}
            onClick={() => {
              ensureSound(soundRef).unlock();
              setMuted((m) => !m);
            }}
          >
            {muted ? <SoundOffIcon /> : <SoundOnIcon />}
            {muted ? "Sound off" : "Sound on"}
          </Button>
          {phase === "play" && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                sessionRef.current?.resetShot();
                focusCanvas();
              }}
              disabled={!!result}
            >
              <ResetIcon />
              Reset shot
            </Button>
          )}
        </div>

        <div className="relative">
          <div
            ref={frameRef}
            className="overflow-hidden rounded-lg border border-border bg-muted"
          >
            <canvas
              ref={canvasRef}
              tabIndex={0}
              role="application"
              aria-roledescription="mini golf hole"
              aria-label={`Hole ${hole.number}, ${hole.name}, par ${hole.par}. Drag back from the ball to putt, or use the arrow keys to aim and set power, hold Space to charge, Enter to putt, R to reset.`}
              aria-describedby="hole-tip"
              className="block aspect-[3/5] w-full cursor-crosshair sm:aspect-[5/3] touch-none select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              onPointerDown={(e) => {
                ensureSound(soundRef).unlock();
                const { point, scale } = onPointer(e);
                if (sessionRef.current?.pointerDown(point, scale)) {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  e.currentTarget.focus({ preventScroll: true });
                }
              }}
              onPointerMove={(e) => {
                if (sessionRef.current?.dragging) sessionRef.current.pointerMove(onPointer(e).point);
              }}
              onPointerUp={() => sessionRef.current?.pointerUp()}
              onPointerCancel={() => sessionRef.current?.cancelDrag()}
            />
          </div>

          {phase === "play" && result && (
            <div className="absolute inset-x-0 bottom-3 flex justify-center px-3 sm:bottom-5 sm:px-5">
              <div
                role="status"
                className="flex w-full max-w-lg flex-col gap-3 rounded-xl border border-border bg-surface p-4 shadow-card sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:p-5"
              >
                <div className="flex flex-col gap-0.5">
                  <p
                    className={cn(
                      "text-2xl font-semibold tracking-tight",
                      result.tone === "ace" && "text-warning",
                      result.tone === "good" && "text-primary",
                    )}
                  >
                    {result.label}
                  </p>
                  <p className="text-base text-muted-foreground tabular-nums">
                    {players.length > 1 ? `${names[result.player]} · ` : ""}
                    {result.strokes} {result.strokes === 1 ? "stroke" : "strokes"} · Par{" "}
                    {holes[result.hole].par}
                  </p>
                </div>
                <Button ref={nextButtonRef} onClick={advance} className="shrink">
                  {nextLabel}
                  <ArrowRightIcon />
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="grid gap-4 px-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-8">
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <span id="power-label" className="text-sm font-medium text-muted-foreground">
                Power
              </span>
              <div
                ref={powerMeterRef}
                role="meter"
                aria-labelledby="power-label"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={0}
                className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted ring-1 ring-border"
              >
                <div ref={powerFillRef} className="h-full w-0 rounded-full" />
              </div>
            </div>
            <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
              <li>
                <Kbd>Drag</Kbd> back from the ball to putt
              </li>
              <li>
                <Kbd>←</Kbd> <Kbd>→</Kbd> aim
              </li>
              <li>
                <Kbd>↑</Kbd> <Kbd>↓</Kbd> power
              </li>
              <li>
                Hold <Kbd>Space</Kbd> to charge
              </li>
              <li>
                <Kbd>Enter</Kbd> putt
              </li>
              <li>
                <Kbd>R</Kbd> reset
              </li>
              <li>
                <Kbd>M</Kbd> mute
              </li>
            </ul>
          </div>
          <div className="flex flex-col gap-1.5" id="hole-tip">
            <p className="text-base text-pretty">{hole.blurb}</p>
            <p className="text-base text-pretty text-muted-foreground">
              <span className="font-medium text-foreground">Tip:</span> {hole.tip}
              {phase === "play" && strokes > 0 && strokesLeft > 0 && (
                <span className="tabular-nums">
                  {" "}
                  {strokesLeft} {strokesLeft === 1 ? "stroke" : "strokes"} left before the{" "}
                  {maxStrokes}-stroke max.
                </span>
              )}
            </p>
          </div>
        </div>
      </section>

      <Modal
        open={scorecardOpen}
        onClose={() => setScorecardOpen(false)}
        title="Scorecard"
        description={`Par ${coursePar} · ${maxStrokes}-stroke max per hole · +${OB_PENALTY} for water or out of bounds`}
      >
        <ScorecardTable
          players={names.map((name) => ({ name }))}
          scores={scores}
          currentHole={phase === "play" ? holeIndex : undefined}
        />
      </Modal>

      <Modal
        open={holesOpen}
        onClose={() => setHolesOpen(false)}
        title="Jump to a hole"
        description="Play any landmark hole right away. Scores you've already posted stay on the card."
      >
        <ol className="grid gap-1 sm:grid-cols-2">
          {holes.map((h, i) => {
            const posted = scores[0]?.[i] ?? null;
            const current = phase === "play" && i === holeIndex;
            return (
              <li key={h.slug}>
                <button
                  type="button"
                  onClick={() => jumpTo(i)}
                  aria-current={current ? "step" : undefined}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-muted",
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    current && "bg-secondary text-secondary-foreground hover:bg-secondary-hover",
                  )}
                >
                  <span className="w-6 shrink-0 text-right font-semibold tabular-nums text-muted-foreground">
                    {h.number}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-medium">{h.name}</span>
                    <span className="text-sm text-muted-foreground tabular-nums">
                      Par {h.par}
                      {h.signature ? " · Signature" : ""}
                      {posted !== null ? ` · You: ${posted}` : ""}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </Modal>
    </div>
  );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-lg font-semibold">{children}</dd>
    </div>
  );
}

function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex min-w-6 items-center justify-center rounded-md border border-border bg-muted px-1.5 py-0.5 font-sans text-xs font-medium text-foreground">
      {children}
    </kbd>
  );
}

function Lobby({
  players,
  mode,
  challengeDate,
  bests,
  onMode,
  onCount,
  onName,
  onSubmit,
  onBrowseHoles,
}: {
  players: Player[];
  mode: RoundMode;
  challengeDate: string;
  bests: PersonalBests | null;
  onMode: (mode: RoundMode) => void;
  onCount: (count: number) => void;
  onName: (index: number, name: string) => void;
  onSubmit: (e: FormEvent) => void;
  onBrowseHoles: () => void;
}) {
  const facts = [
    { value: String(course.length), label: "Holes" },
    { value: String(coursePar), label: "Par" },
    { value: String(maxStrokesFor(mode)), label: "Stroke max per hole" },
    { value: `+${OB_PENALTY}`, label: "Water or out of bounds" },
  ];
  const bestRound = mode === "night" ? bests?.nightRound : bests?.dayRound;
  return (
    <section
      aria-labelledby="lobby-title"
      className="grid gap-8 rounded-xl border border-border bg-surface p-6 shadow-card sm:p-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-12"
    >
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-3">
          <h2 id="lobby-title" className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
            Eighteen holes of Chicago, from the Bean to a six-foot hot dog.
          </h2>
          <p className="text-base text-pretty text-muted-foreground">
            Bank off Cloud Gate, putt under Willis Tower, bounce down the Picasso Plinko and time
            the Wells Street Bridge. Play solo or pass the device between up to four players.
          </p>
          <p className="text-sm text-muted-foreground">
            Today&apos;s pins · {challengeDate}. Everyone playing today gets the same cups.
            {bestRound != null ? ` Your best ${mode === "night" ? "night" : "day"} round is ${bestRound}.` : ""}
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-border pt-5 sm:grid-cols-4">
          {facts.map((fact) => (
            <div key={fact.label} className="flex flex-col gap-0.5">
              <dt className="order-2 text-sm text-muted-foreground">{fact.label}</dt>
              <dd className="order-1 text-3xl font-semibold tracking-tight tabular-nums">{fact.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-5">
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-base font-medium">Round</legend>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
            {(
              [
                ["day", "Day round"],
                ["night", "Night round"],
              ] as const
            ).map(([value, label]) => (
              <label
                key={value}
                className={cn(
                  "flex h-10 cursor-pointer items-center justify-center rounded-md text-base font-medium transition-colors",
                  "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring",
                  mode === value ? "bg-surface text-foreground shadow-card" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <input
                  type="radio"
                  name="round-mode"
                  value={value}
                  checked={mode === value}
                  onChange={() => onMode(value)}
                  className="sr-only"
                />
                {label}
              </label>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            Night round: same holes, faster bridge, wheel, pinwheel, and train, and a 5-stroke max.
          </p>
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-base font-medium">Players</legend>
          <div className="grid grid-cols-4 gap-1 rounded-lg bg-muted p-1">
            {Array.from({ length: MAX_PLAYERS }, (_, i) => i + 1).map((count) => (
              <label
                key={count}
                className={cn(
                  "flex h-10 cursor-pointer items-center justify-center rounded-md text-base font-medium tabular-nums transition-colors",
                  "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring",
                  players.length === count
                    ? "bg-surface text-foreground shadow-card"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <input
                  type="radio"
                  name="player-count"
                  value={count}
                  checked={players.length === count}
                  onChange={() => onCount(count)}
                  className="sr-only"
                />
                {count === 1 ? "Solo" : count}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-col gap-2">
          {players.map((player, i) => (
            <div key={i} className="flex items-center gap-3">
              <span
                aria-hidden
                className="size-5 shrink-0 rounded-full border border-foreground/25 shadow-card"
                style={{ backgroundColor: PLAYER_BALLS[i].color }}
              />
              <label htmlFor={`player-${i}`} className="sr-only">
                Player {i + 1} name ({PLAYER_BALLS[i].name} ball)
              </label>
              <Input
                id={`player-${i}`}
                value={player.name}
                placeholder={`Player ${i + 1}`}
                maxLength={18}
                autoComplete="off"
                onChange={(e) => onName(i, e.target.value)}
                className="text-base"
              />
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button type="submit" size="lg">
            Tee Off — Hole 1
            <ArrowRightIcon />
          </Button>
          <Button type="button" variant="ghost" size="lg" onClick={onBrowseHoles}>
            Pick a hole
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          Pass and play: each player putts out before the next one tees off.
        </p>
      </form>
    </section>
  );
}

function FinalScorecard({
  names,
  scores,
  mode,
  maxStrokes,
  fullRound,
  challengeDate,
  boardNote,
  onPosted,
  onPlayAgain,
  onNightRound,
  onChangePlayers,
}: {
  names: string[];
  scores: Scores;
  mode: RoundMode;
  maxStrokes: number;
  fullRound: boolean;
  challengeDate: string;
  boardNote: string;
  onPosted: (note: string) => void;
  onPlayAgain: () => void;
  onNightRound: () => void;
  onChangePlayers: () => void;
}) {
  const standings = names
    .map((name, p) => ({ name, p, totals: totalsFor(scores[p] ?? []), best: bestHoles(scores[p] ?? []) }))
    .sort((a, b) => a.totals.toPar - b.totals.toPar);
  const skipped = course.length - Math.max(...standings.map((s) => s.totals.played));
  const complete = fullRound && standings.every((s) => s.totals.played === course.length && s.totals.total !== null);
  const postedRef = useRef(false);

  useEffect(() => {
    if (!complete || postedRef.current) return;
    postedRef.current = true;
    for (const s of standings) {
      if (s.totals.total === null) continue;
      rememberRound(mode, s.totals.total);
    }
    if (!complete) return;
    const posts = standings.map(async (s) => {
      const res = await fetch("/api/leaderboard", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: s.name,
          mode,
          challengeDate,
          scores: scores[s.p],
          total: s.totals.total,
          toPar: s.totals.toPar,
          website: "",
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not post that round.");
    });
    Promise.all(posts)
      .then(() => {
        onPosted("Posted to the leaderboard.");
      })
      .catch((err: unknown) => {
        onPosted(err instanceof Error ? err.message : "Could not post that round.");
      });
    // Post once when the finished card appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [complete]);

  return (
    <section
      aria-labelledby="final-title"
      className="flex flex-col gap-6 rounded-xl border border-border bg-surface p-6 shadow-card sm:p-8"
    >
      <div className="flex flex-col gap-2">
        <h2 id="final-title" className="text-3xl font-semibold tracking-tight text-balance">
          Round complete. That&apos;s a wrap at the hot dog stand.
        </h2>
        <p className="text-base text-pretty text-muted-foreground">
          Eighteen Chicago landmarks, one six-foot Chicago-style dog, zero ketchup.
          {skipped > 0 &&
            ` ${skipped} ${skipped === 1 ? "hole was" : "holes were"} skipped and aren't counted.`}
        </p>
      </div>

      <ol className="flex flex-col divide-y divide-border rounded-lg border border-border">
        {standings.map((s, rank) => (
          <li key={s.p} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-6">
            <div className="flex min-w-40 items-center gap-3">
              <span className="w-5 text-right text-base font-semibold text-muted-foreground tabular-nums">
                {rank + 1}
              </span>
              <span
                aria-hidden
                className="size-4 rounded-full border border-foreground/25"
                style={{ backgroundColor: PLAYER_BALLS[s.p].color }}
              />
              <span className="text-lg font-semibold">{s.name}</span>
            </div>
            <dl className="flex flex-wrap gap-x-8 gap-y-2">
              <Stat label="Front 9">
                <span className="tabular-nums">{s.totals.front ?? "–"}</span>
              </Stat>
              <Stat label="Back 9">
                <span className="tabular-nums">{s.totals.back ?? "–"}</span>
              </Stat>
              <Stat label="Total">
                <span className="tabular-nums">{s.totals.total ?? "–"}</span>
              </Stat>
              <Stat label="To par">
                <span className={cn("tabular-nums", s.totals.toPar < 0 && "text-primary")}>
                  {formatToPar(s.totals.toPar)}
                </span>
              </Stat>
            </dl>
            <p className="text-base text-muted-foreground sm:ml-auto sm:max-w-xs sm:text-right">
              {s.best.length
                ? `Best: ${s.best
                    .map((b) => `${b.hole.name} (${scoreLabel(b.strokes, b.hole.par, true, maxStrokes).label})`)
                    .join(", ")}`
                : "No holes at par or better this time."}
            </p>
          </li>
        ))}
      </ol>

      <ScorecardTable players={names.map((name) => ({ name }))} scores={scores} />
      {boardNote && <p className="text-sm text-muted-foreground">{boardNote}</p>}
      {!complete && (
        <p className="text-sm text-muted-foreground">
          The leaderboard takes a full 18 from hole 1, with no holes skipped.
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <Button size="lg" onClick={onPlayAgain}>
          Play Again
          <ArrowRightIcon />
        </Button>
        {mode === "day" && complete && (
          <Button size="lg" variant="secondary" onClick={onNightRound}>
            Play the night round
          </Button>
        )}
        <Button size="lg" variant="outline" onClick={onChangePlayers}>
          Change players
        </Button>
      </div>
    </section>
  );
}

function Modal({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-labelledby={titleId}
      className="m-auto w-[min(60rem,calc(100%-2rem))] rounded-xl border border-border bg-surface p-0 text-foreground shadow-card backdrop:bg-foreground/45"
    >
      <div className="flex flex-col gap-5 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h2 id={titleId} className="text-xl font-semibold tracking-tight text-balance">
              {title}
            </h2>
            {description && <p className="text-base text-muted-foreground">{description}</p>}
          </div>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label={`Close ${title.toLowerCase()}`}>
            <CloseIcon />
          </Button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
