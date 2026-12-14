import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "StackVerdict",
  description: "Sourced, evaluated tech decisions as ADRs.",
};

interface RootLayoutProps {
  children: ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="en">
      <body className="bg-bg font-sans text-fg">{children}</body>
    </html>
  );
}
