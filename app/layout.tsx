import type { Metadata } from "next";
import { Public_Sans } from "next/font/google";
import "./globals.css";

// Scaricato in fase di build e servito dall'app stessa (niente richieste a Google dal browser).
const publicSans = Public_Sans({
  subsets: ["latin"],
  variable: "--font-public-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Prenotazione aule — I.I.S. Delpozzo",
    template: "%s — Prenotazione aule",
  },
  description: "Prenotazione di aule e laboratori dell'I.I.S. \"M. Delpozzo\" di Cuneo",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="it" className={`${publicSans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
