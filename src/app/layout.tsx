import type { Metadata } from "next";
import "@fontsource-variable/inter/wght.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/syne/700.css";
import "@fontsource/syne/800.css";
import "./globals.css";
import { DisplayPreferencesProvider } from "@/components/display-preferences-provider";
import { MotionRoot } from "@/components/ui/motion-root";
import { PwaRegister } from "@/components/pwa-register";
import { ThemeProvider } from "@/components/theme-provider";
import { ToastProvider } from "@/components/toast-provider";

export const metadata: Metadata = {
  title: "KC Order Desk — K. Chinnadurai & Co.",
  description:
    "Focused Shopify order management and India Post dispatch desk for K. Chinnadurai & Co.",
};

const themeInitScript = `
(function() {
  try {
    localStorage.setItem('kc_theme', 'light');
    document.documentElement.classList.remove('dark');
    document.documentElement.dataset.density = 'comfortable';
    document.documentElement.style.setProperty('--kc-font-scale', '1');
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
            <DisplayPreferencesProvider>
              <ToastProvider>{children}</ToastProvider>
            </DisplayPreferencesProvider>
          </ThemeProvider>
        </MotionRoot>
      </body>
    </html>
  );
}
