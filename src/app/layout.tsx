import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "TeamBoard",
  description: "Your team's internal announcements portal.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <main className="shell">
          <div className="brand">
            <span className="mark" aria-hidden="true"><span /><span /></span>
            TeamBoard
          </div>
          <section className="panel">{children}</section>
        </main>
      </body>
    </html>
  );
}
