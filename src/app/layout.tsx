import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Tarot Card Reader",
  description: "Reveal your path through the cards.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,500;6..72,600&family=Manrope:wght@400;500;600;700&family=Noto+Sans+Myanmar:wght@400;500&display=swap"
          rel="stylesheet"
        />
        <link rel="icon" href="/cards/back.svg" type="image/svg+xml" />
      </head>
      <body>{children}</body>
    </html>
  );
}
