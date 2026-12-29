import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "KILI-NAV 3D | Mount Kilimanjaro",
  description:
    "A real 3D terrain view of Mount Kilimanjaro built from elevation tiles.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://s3.amazonaws.com" />
        <link rel="preconnect" href="https://server.arcgisonline.com" />
      </head>
      <body>{children}</body>
    </html>
  );
}
