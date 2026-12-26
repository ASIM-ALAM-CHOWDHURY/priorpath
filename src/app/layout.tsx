import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Provider } from "@/components/store";
import { Toast } from "@/components/ui";
export const metadata: Metadata = { title: { default: "PriorPath: complete prior authorization requests", template: "%s | PriorPath" }, description: "A messy clinical note becomes a complete insurance request, and no payer deadline passes unseen.", icons: { icon: "/icon.svg" } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#12284c" };
export default function Root({ children }: { children: React.ReactNode }) { return <html lang="en"><body><Provider>{children}<Toast /></Provider></body></html>; }
