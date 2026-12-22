import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "F.E.K Autopflege | Politur & Keramikversiegelung",
  description: "Fahrzeugpolitur, Keramikversiegelung und KFZ-Service in Allmersbach im Tal. Termin anfragen bei F.E.K Autopflege."
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="de" suppressHydrationWarning><body className="font-sans">{children}</body></html>;
}
