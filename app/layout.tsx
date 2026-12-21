import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ThemeProvider, themeScript } from "@/components/ThemeProvider";

export const metadata: Metadata = {
  title: {
    default: "InterviewIQPlus — Prepare to be interviewed",
    template: "%s · InterviewIQPlus",
  },
  description:
    "An AI interviewer that reads your resume, challenges your answers, adapts to how you respond, and shows you exactly what to improve.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafbfd" },
    { media: "(prefers-color-scheme: dark)", color: "#0d1017" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/*
          Applies the stored theme class before first paint. Without this the
          page renders light, then snaps to dark once React hydrates — visible
          on every navigation. `suppressHydrationWarning` above is required
          because this script intentionally mutates <html> pre-hydration.
        */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh bg-canvas font-sans text-content antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-surface focus:px-4 focus:py-2 focus:text-base focus:font-semibold focus:shadow-lg"
        >
          Skip to content
        </a>

        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
