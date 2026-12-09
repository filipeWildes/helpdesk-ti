/** Marcas com logotipo disponível em public/brand/logos (arquivos SVG locais). */
const BRAND_SLUGS: Array<[RegExp, string]> = [
  [/apple|macbook|imac|iphone|ipad/i, "apple"],
  [/dell/i, "dell"],
  [/\bhp\b|hewlett/i, "hp"],
  [/lenovo/i, "lenovo"],
  [/samsung/i, "samsung"],
  [/motorola|\bmoto\b/i, "motorola"],
  [/xiaomi|redmi|poco/i, "xiaomi"],
  [/acer/i, "acer"],
  [/asus/i, "asus"],
  [/\blg\b/i, "lg"],
  [/nokia/i, "nokia"],
  [/huawei/i, "huawei"],
  [/toshiba/i, "toshiba"],
  [/oneplus/i, "oneplus"],
  [/oppo/i, "oppo"],
  [/panasonic/i, "panasonic"],
  [/google|pixel|chromebook/i, "google"],
  [/epson/i, "epson"],
  [/brother/i, "brother"],
  [/elgin/i, "elgin"],
  [/zebra/i, "zebra"],
];

/**
 * Marcas cujo logotipo veio como imagem (PNG) em vez de SVG: o arquivo guarda a
 * extensão própria, e as demais continuam em SVG.
 */
const LOGO_EXTENSIONS: Record<string, string> = {
  brother: "png",
  elgin: "png",
  zebra: "png",
};

function logoFile(slug: string): string {
  return `/brand/logos/${slug}.${LOGO_EXTENSIONS[slug] ?? "svg"}`;
}

/** Arquivo do logotipo da marca, quando houver. */
export function brandLogoSlug(brand: string): string | null {
  const text = brand.trim();
  if (!text) return null;
  for (const [pattern, slug] of BRAND_SLUGS) {
    if (pattern.test(text)) return slug;
  }
  return null;
}

/** Logos redondas: o quadro todo as deixaria maiores que as demais marcas. */
const ROUND_LOGO_SLUGS = new Set(["motorola", "dell", "hp", "oneplus", "xiaomi"]);

function monogram(brand: string): string {
  const parts = brand.split(/[\s/-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return brand.slice(0, 2).toUpperCase();
}

/**
 * Logotipo da marca usado nas colunas "Marca" das listas. Marcas sem arquivo
 * local aparecem como um selo com as iniciais, para a coluna nunca ficar vazia.
 */
export function BrandLogo({ brand }: { brand?: string | null }) {
  const text = (brand ?? "").trim();
  if (!text) return <span className="text-slate-400">—</span>;
  const slug = brandLogoSlug(text);
  if (slug) {
    // `w-full` faz o logo ocupar a largura útil da coluna e `h-full` limita a altura ao
    // espaço livre da linha: ele chega perto das laterais, mas nunca rompe a borda de
    // altura. A folga lateral da célula (4,5 px) é um quarto da folga do ícone de tipo
    // (12 px de padding + 6 px de centralização = 18 px até a borda da coluna).
    // As logos redondas (Motorola, Dell, HP…) preenchem o quadrado inteiro e ficariam
    // muito maiores que as demais; elas usam um quadro menor, com a mesma altura de
    // antes, para a coluna não ficar desproporcional.
    const round = ROUND_LOGO_SLUGS.has(slug);
    return (
      <span
        className={`flex w-full items-center justify-center ${round ? "h-9" : "h-12"}`}
        title={text}
      >
        <img
          src={logoFile(slug)}
          alt={text}
          loading="lazy"
          className={`object-contain ${round ? "h-9 w-9" : "h-full w-full"}`}
        />
      </span>
    );
  }
  return (
    <span
      title={text}
      className="mx-auto flex h-9 w-full items-center justify-center rounded-md border border-slate-200 bg-slate-50 px-2 text-xs font-bold uppercase tracking-wide text-slate-600"
    >
      {monogram(text)}
    </span>
  );
}
