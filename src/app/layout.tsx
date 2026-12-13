import type { Metadata } from "next";
import "@fontsource-variable/source-sans-3";
import "@fontsource-variable/source-serif-4";
import "@fontsource-variable/noto-sans-jp";
import "@fontsource-variable/noto-serif-jp";
import "./globals.css";
import "./command-room.css";
import "./cabinet.css";
import "./empire.css";
import "./decisions.css";
export const metadata: Metadata = {
  title: "Can 1937 Go Right?",
  description: "A bilingual classroom game of diplomacy and strategy.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
