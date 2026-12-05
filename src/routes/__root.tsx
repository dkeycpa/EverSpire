import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { AuthProvider } from "@/lib/auth/provider";
import { PreviewHostBridge } from "@/components/preview-host-bridge";
import { publicAsset } from "@/lib/public-asset";
import appCss from "../styles.css?url";

const APP_NAME = "EverSpire";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: APP_NAME },
      {
        name: "description",
        content:
          "EverSpire is a turn-based deckbuilding climb. Four fighters hold the gap against five.",
      },
      { name: "theme-color", content: "#12100e" },
    ],
    links: [
      { rel: "icon", type: "image/svg+xml", href: publicAsset("/favicon.svg") },
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: publicAsset("/__grok/manifest.webmanifest") },
      { rel: "apple-touch-icon", href: publicAsset("/__grok/icon-180.png") },
    ],
  }),
  component: () => (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body className="antialiased">
        <PreviewHostBridge />
        <AuthProvider>
          <Outlet />
        </AuthProvider>
        <Scripts />
      </body>
    </html>
  ),
});
