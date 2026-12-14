import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Prenotazione aule — I.I.S. Delpozzo",
    template: "%s — Prenotazione aule",
  },
  description: "Prenotazione di aule e laboratori dell'I.I.S. \"M. Delpozzo\" di Cuneo",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="it" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
