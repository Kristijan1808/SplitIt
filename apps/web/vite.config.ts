import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

// Content-Security-Policy samo za produkcijski build (npm run build). U razvoju (vite dev)
// Vite ubacuje vlastite inline skripte pa bi ih ovo pravilo blokiralo.
// Svrha: ako bi netko ipak uspio podmetnuti HTML, preglednik ne izvršava strane skripte
// pa ne može ukrasti prijavu iz localStoragea ni poslati je na tuđi server skriptom s tuđe domene.
const csp = [
  "default-src 'self'",
  "script-src 'self' https://accounts.google.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  // API može biti na drugoj adresi (VITE_API_URL, tunel), zato https/http općenito.
  "connect-src 'self' https: http: ws: wss:",
  "frame-src https://accounts.google.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const contentSecurityPolicy = (): Plugin => ({
  name: "splitit-csp",
  apply: "build",
  transformIndexHtml: (html) =>
    html.replace("<head>", `<head>\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`),
});

// VITE_API_URL="/api": web i API idu preko iste adrese (npr. jedan tunel na port 5173),
// a Vite prosljeđuje /api/... na API (API_PROXY_TARGET, zadano http://localhost:4000) bez "/api".
const apiProxy = {
  "/api": {
    target: process.env.API_PROXY_TARGET ?? "http://localhost:4000",
    changeOrigin: true,
    // Proslijedi stvarnu adresu korisnika (X-Forwarded-For) da ograničenje pokušaja radi po korisniku.
    xfwd: true,
    rewrite: (path: string) => path.replace(/^\/api/, "") || "/",
  },
};

export default defineConfig({
  plugins: [react(), contentSecurityPolicy()],
  preview: { proxy: apiProxy },
  resolve: { dedupe: ["react", "react-dom"] },
  build: {
    rollupOptions: {
      output: {
        // React i router se rijetko mijenjaju: zaseban paket ostaje u pregledniku između objava.
        manualChunks: (id) =>
          /node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(id) ? "vendor" : undefined,
      },
    },
  },
  // VS Code tunel (testiranje na mobitelu)
  server: { allowedHosts: [".devtunnels.ms"], proxy: apiProxy },
});
