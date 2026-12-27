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
          href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=Outfit:wght@300;400;500;600&family=Noto+Sans+Myanmar:wght@400;500&family=Noto+Serif+Myanmar:wght@500&display=swap"
          rel="stylesheet"
        />
        <link rel="icon" href="/cards/back.svg" type="image/svg+xml" />
      </head>
      <body>{children}</body>
    </html>
  );
}
