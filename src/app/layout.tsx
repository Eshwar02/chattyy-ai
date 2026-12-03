import type { Metadata } from "next";
import "./globals.css";
import "./share-controls.css";

export const metadata: Metadata = {
  title: "Orbit — your thinking space",
  description: "A thoughtful AI workspace for the ideas you are exploring.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
