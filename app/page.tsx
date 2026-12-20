import BenchPreview from "@/components/bench/BenchPreview";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-6 py-12">
      <header>
        <p className="text-sm font-medium opacity-70">iCodeJuniors</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Arduino Uno workbench</h1>
        <p className="mt-2 max-w-2xl opacity-80">
          Wire an Arduino Uno on a 3D bench, read the code and press Run. Work in progress: build step 1.
        </p>
      </header>
      <BenchPreview />
    </main>
  );
}
