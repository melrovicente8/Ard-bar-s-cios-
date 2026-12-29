import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Em pré-visualização o proxy público entrega Host: <porta>-<id>.dominio, e o
// id muda quando o sandbox é recriado — por isso usamos o wildcard do domínio.
const sandboxDomain = process.env.BASE44_SANDBOX_HOST_DOMAIN;
const previewMode = process.env.BASE44_PREVIEW_MODE === "1";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
    allowedHosts:
      previewMode && sandboxDomain ? [`.${sandboxDomain}`, "localhost"] : true,
    proxy: {
      "/api": {
        target: process.env.API_URL || "http://api:8000",
        changeOrigin: true,
      },
    },
  },
});
