import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Prodquiz — Product Recommendation Quizzes",
  description: "In-house product recommendation quiz platform for Shopify.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
