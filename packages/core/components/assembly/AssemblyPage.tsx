"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { AssemblyVersion } from "../../lib/assembly/versions";
import { ROBOT_BUILDS } from "../../lib/assembly/benches";
import AssemblyWorkbench from "./AssemblyWorkbench";
import { RobotRunner } from "./robotRunner";

// The assembly guide: one address, a version picker, then the version's lessons. The newest version opens first;
// ?v=0.1.0 opens another, ?lesson=3 opens a lesson (the picker and the lesson list keep the address in step).
const noSubscribe = () => () => {};
const param = (name: string) => () => new URLSearchParams(window.location.search).get(name);

function setParams(patch: Record<string, string | null>) {
  const url = new URL(window.location.href);
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) url.searchParams.delete(k);
    else url.searchParams.set(k, v);
  }
  window.history.pushState(null, "", url);
}

export default function AssemblyPage({ versions }: { versions: AssemblyVersion[] }) {
  const newest = versions[versions.length - 1]?.version ?? "";
  // ?v= and ?lesson= from the address (null while prerendering); a choice on the page wins over them
  const fromUrl = useSyncExternalStore(noSubscribe, param("v"), () => null);
  const lessonFromUrl = useSyncExternalStore(noSubscribe, param("lesson"), () => null);
  const [picked, setPicked] = useState<string | null>(null);
  const [pickedLesson, setPickedLesson] = useState<number | null | undefined>(undefined);
  const known = (v: string | null) => (v && versions.some((x) => x.version === v) ? v : null);
  const version = known(picked) ?? known(fromUrl) ?? newest;

  const current = versions.find((v) => v.version === version);
  const build = current ? ROBOT_BUILDS[current.version] : undefined;
  const written = new Set(current?.lessons.map((l) => l.n));
  const urlLesson = Number(lessonFromUrl);
  const lessonN = pickedLesson !== undefined ? pickedLesson : written.has(urlLesson) ? urlLesson : null;
  const lessonData = build?.lessons.find((l) => l.n === lessonN);
  const lessonText = current?.lessons.find((l) => l.n === lessonN);

  const [runner] = useState(() => new RobotRunner());
  useEffect(() => () => runner.dispose(), [runner]);
  // back / forward between lessons: follow the address again
  useEffect(() => {
    const onPop = () => {
      setPicked(null);
      setPickedLesson(undefined);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  function pick(v: string) {
    setPicked(v);
    setPickedLesson(null);
    setParams({ v: v === newest ? null : v, lesson: null });
  }
  function openLesson(n: number | null) {
    setPickedLesson(n);
    setParams({ lesson: n === null ? null : String(n) });
  }

  return (
    <main className="flex flex-1 flex-col">
      <header className="flex h-16 items-center gap-2 border-b border-line px-3 sm:gap-4 sm:px-4">
        <p className="shrink-0 font-display text-xl font-extrabold tracking-tight max-sm:text-lg">iCodeJuniors</p>
        <p className="text-sm text-muted max-md:hidden">Build the robot, one lesson at a time.</p>
        <label className="ml-auto flex min-w-0 items-center gap-2 text-sm">
          <span className="text-muted max-sm:sr-only">Version</span>
          <select value={version} onChange={(e) => pick(e.target.value)} className="h-9 min-w-0 rounded-md border border-line bg-paper px-2 font-semibold max-sm:w-32">
            {[...versions].reverse().map((v) => (
              <option key={v.version} value={v.version}>
                {v.version} · {v.title}
              </option>
            ))}
          </select>
        </label>
      </header>
      {current && build ? (
        <AssemblyWorkbench
          key={version}
          version={version}
          info={current}
          build={build}
          lesson={lessonData ?? null}
          text={lessonText ?? null}
          runner={runner}
          onLesson={(n) => openLesson(n !== null && written.has(n) ? n : null)}
        />
      ) : (
        <p className="p-8 text-muted">No assembly guide yet.</p>
      )}
    </main>
  );
}
