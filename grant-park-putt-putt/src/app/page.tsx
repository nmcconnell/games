import { Suspense } from "react";
import { COURSE_ADDRESS, COURSE_CREDIT, COURSE_NAME } from "@/game/course";
import { PuttPuttGame } from "@/game/game";
import { Skyline } from "@/game/skyline";
import { ThemeToggle } from "@/game/theme-toggle";

export default function HomePage() {
  return (
    <div className="flex flex-1 flex-col bg-background text-foreground">
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
        <header className="relative overflow-hidden rounded-xl border border-border bg-surface shadow-card">
          <Skyline className="absolute inset-x-0 bottom-0 h-20 w-full sm:h-36" />
          <div className="relative flex flex-col gap-4 px-5 pt-6 pb-22 sm:flex-row sm:items-start sm:justify-between sm:px-8 sm:pt-9 sm:pb-40">
            <div className="flex flex-col gap-2">
              <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-5xl">
                {COURSE_NAME}
              </h1>
              <p className="max-w-2xl text-base text-pretty text-muted-foreground sm:text-lg">
                {COURSE_CREDIT}. {COURSE_ADDRESS}.
              </p>
            </div>
            <ThemeToggle />
          </div>
        </header>

        <Suspense
          fallback={
            <div className="flex aspect-[3/5] items-center sm:aspect-[5/3] justify-center rounded-xl border border-border bg-surface text-base text-muted-foreground">
              Setting up the course…
            </div>
          }
        >
          <PuttPuttGame />
        </Suspense>
      </main>
    </div>
  );
}
