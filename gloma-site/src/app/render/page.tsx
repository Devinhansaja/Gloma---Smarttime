import { notFound } from "next/navigation";
import RenderClient from "./RenderClient";

// Development-only tool used by scripts/render-media.js to export
// original video loops and poster stills from the Gloma Core shader.
export const metadata = { robots: { index: false, follow: false } };

export default function RenderPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <RenderClient />;
}
