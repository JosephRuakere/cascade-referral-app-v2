import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Cascade Referral League",
  description: "Automated referral system for Cascade"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
