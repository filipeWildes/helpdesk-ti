import type { NextConfig } from "next";

// Em desenvolvimento remoto (preview), informe os hosts extras separados por vírgula.
const allowedDevOrigins = (process.env.NEXT_ALLOWED_DEV_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

// O selo de desenvolvimento do Next não é exibido: ele não pode ser restrito por papel.
const nextConfig: NextConfig = {
  devIndicators: false,
  experimental: {
    serverActions: {
      // O formulário aceita vários anexos de até 25 MB, incluindo vídeos.
      bodySizeLimit: "150mb",
    },
  },
  ...(allowedDevOrigins.length ? { allowedDevOrigins } : {}),
};

export default nextConfig;
