import type { Metadata } from "next";
import AssemblyPage from "@icodejuniors/core/components/assembly/AssemblyPage";
import { loadAssemblyVersions } from "@/lib/content";

// The robot's assembly guide (plan W10). No link points here, and search engines are asked not to list it.
// Later only signed-in users with the "assembly" privilege may open it (Clerk): that needs the content served
// from behind the sign-in, so all of it stays in content/assembly/ and lib/assembly/.
export const metadata: Metadata = {
  title: "Assembly · iCodeJuniors",
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
};

export default function Assembly() {
  return <AssemblyPage versions={loadAssemblyVersions()} />;
}
