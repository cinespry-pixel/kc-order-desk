import type { Metadata } from "next";
import "@fontsource-variable/inter/wght.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/syne/700.css";
import "@fontsource/syne/800.css";
import "./globals.css";
import { MotionRoot } from "@/components/ui/motion-root";
import { PwaRegister } from "@/components/pwa-register";
import { ThemeProvider } from "@/components/theme-provider";
import { ToastProvider } from "@/components/toast-provider";

export const metadata: Metadata = {
  title: "KC Workspace by Siva Keerthivasan — K. Chinnadurai & Co.",
  description:
    "Modern ecommerce operations, creative studio, team chat, Shopify sync, and WhatsApp reporting platform by Siva Keerthivasan & KC IT Team.",
};

const themeInitScript = `
(function() {
  try {
    var pref = localStorage.getItem('kc_theme') || 'system';
    var isDark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', isDark);
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen bg-canvas font-sans text-ink antialiased">
        <MotionRoot>
          <PwaRegister />
          <ThemeProvider>
            <ToastProvider>{children}</ToastProvider>
          </ThemeProvider>
        </MotionRoot>
      </body>
    </html>
  );
}
