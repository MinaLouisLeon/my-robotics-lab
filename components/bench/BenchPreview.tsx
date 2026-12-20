"use client";

import dynamic from "next/dynamic";

// three.js needs the browser (WebGL), so the 3D scene is never prerendered.
const BenchScene = dynamic(() => import("./BenchScene"), {
  ssr: false,
  loading: () => <p className="p-6 text-sm opacity-70">Loading the workbench…</p>,
});

export default function BenchPreview() {
  return (
    <div className="h-[420px] w-full overflow-hidden rounded-xl border border-black/10 dark:border-white/15">
      <BenchScene />
    </div>
  );
}
