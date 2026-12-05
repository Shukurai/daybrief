import type { Metadata } from "next";
import type { ReactNode } from "react";
import Header from "@/components/Header";
import { FirstVisit } from "@/components/Survey";
import { PrefsProvider } from "@/lib/prefs";
import "./globals.css";

export const metadata: Metadata = {
  title: "Daybrief — your morning news",
  description: "A daily news briefing for the topics and languages you choose.",
  icons: {
    icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='9' fill='%231b1b1b'/><path d='M16 7v18M7 16h18M9.6 9.6l12.8 12.8M22.4 9.6L9.6 22.4' stroke='%23e2f48a' stroke-width='3' stroke-linecap='round'/></svg>",
  },
};

// Applies a saved theme and side bar width before the page is painted, to avoid a flash.
const themeScript = `try{var t=localStorage.getItem("daybrief.theme");if(t)document.documentElement.dataset.theme=t;if(localStorage.getItem("daybrief.rail")==="mini")document.documentElement.dataset.rail="mini"}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <PrefsProvider>
          <div className="shell">
            <Header />
            <div className="content">
              <main>{children}</main>
              <footer className="footer">
                Headlines and teasers belong to their publishers. Every card links to the original. Translations are made
                by a machine (Meta NLLB-200, CC BY-NC 4.0) and can be wrong.
              </footer>
            </div>
          </div>
          <FirstVisit />
        </PrefsProvider>
      </body>
    </html>
  );
}
