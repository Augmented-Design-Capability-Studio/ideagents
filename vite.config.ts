import { resolve } from "path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

// Demo links like /prototype9/drone-demo are served by the prototype's page,
// in dev and preview the same way vercel.json does it in production.
const demoRoutes: Plugin = {
  name: "demo-routes",
  configureServer(server) {
    server.middlewares.use(rewriteDemo);
  },
  configurePreviewServer(server) {
    server.middlewares.use(rewriteDemo);
  },
};

function rewriteDemo(req: { url?: string }, _res: unknown, next: () => void) {
  if (req.url && /^\/prototype9\/[^/?.]+-demo\/?(\?.*)?$/.test(req.url)) {
    req.url = "/prototype9/index.html";
  }
  next();
}

export default defineConfig({
  plugins: [react(), demoRoutes],
  server: {
    port: 5180,
    strictPort: true,
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        prototype1: resolve(__dirname, "prototype1/index.html"),
        prototype2: resolve(__dirname, "prototype2/index.html"),
        prototype3: resolve(__dirname, "prototype3/index.html"),
        prototype4: resolve(__dirname, "prototype4/index.html"),
        prototype5: resolve(__dirname, "prototype5/index.html"),
        prototype6: resolve(__dirname, "prototype6/index.html"),
        prototype7: resolve(__dirname, "prototype7/index.html"),
        prototype8_1: resolve(__dirname, "prototype8-1/index.html"),
        prototype8_2: resolve(__dirname, "prototype8-2/index.html"),
        prototype9: resolve(__dirname, "prototype9/index.html"),
      },
    },
  },
});
