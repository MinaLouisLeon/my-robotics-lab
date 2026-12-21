import Workbench from "@icodejuniors/core/components/bench/Workbench";
import { loadLessons } from "@/lib/content";
import UpdateNotice from "./UpdateNotice";

export default function Home() {
  const lessons = loadLessons();
  return (
    <main className="flex flex-1 flex-col">
      <header className="flex h-16 items-center gap-4 border-b border-line px-4">
        <p className="font-display text-xl font-extrabold tracking-tight">iCodeJuniorsAdvanced</p>
        <p className="text-sm text-muted max-sm:hidden">Wire an Arduino Uno, read the code, press Run.</p>
        <UpdateNotice />
      </header>
      <Workbench lessons={lessons} />
    </main>
  );
}
