import type { NextConfig } from "next";

// Hosts extras informados manualmente (túneis, domínios ou IPs específicos),
// separados por vírgula em NEXT_ALLOWED_DEV_ORIGINS.
const extraDevOrigins = (process.env.NEXT_ALLOWED_DEV_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

/*
 * O Next 16 bloqueia, em desenvolvimento, os recursos internos (/_next/*, HMR)
 * quando a página é aberta por outro host que não o localhost. Sem esses
 * recursos o React não hidrata e os botões param de responder. Por isso os
 * acessos por IP (rede local, VPN), por nomes .local e por túneis
 * cloudflared (quick tunnels usam <aleatório>.trycloudflare.com) são liberados
 * por padrão em desenvolvimento; hosts extras podem ser informados em
 * NEXT_ALLOWED_DEV_ORIGINS.
 */
const LAN_DEV_ORIGINS = [
  "*.*.*.*",
  "*.local",
  "**.local",
  "*.trycloudflare.com",
  "**.trycloudflare.com",
];

const allowedDevOrigins = Array.from(new Set([...LAN_DEV_ORIGINS, ...extraDevOrigins]));

// O selo de desenvolvimento do Next não é exibido: ele não pode ser restrito por papel.
const nextConfig: NextConfig = {
  devIndicators: false,
  allowedDevOrigins,
  // O cliente do Turso carrega um binário nativo: fica fora do empacotamento.
  serverExternalPackages: ["libsql"],
  experimental: {
    serverActions: {
      // O formulário aceita vários anexos de até 25 MB, incluindo vídeos.
      bodySizeLimit: "150mb",
      // Aceita os formulários (server actions) quando o proxy do túnel
      // reescreve o Host, mantendo a origem pública no cabeçalho Origin.
      allowedOrigins: allowedDevOrigins,
    },
  },
};

export default nextConfig;
