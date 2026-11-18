import { Icon } from "./icons";

/** Miniatura padronizada usada em todas as listagens. */
export function EntityPhoto({
  path,
  alt,
  size = "md",
  rounded = false,
  toggleable = true,
}: {
  path?: string | null;
  alt: string;
  size?: "sm" | "md" | "lg";
  rounded?: boolean;
  toggleable?: boolean;
}) {
  const dimensions =
    size === "sm" ? "h-9 w-9" : size === "lg" ? "h-16 w-16" : "h-12 w-12";
  const radius = rounded ? "rounded-full" : "rounded-lg";
  // O tema zera cantos por padrão; esta marca mantém a miniatura de perfil redonda.
  const roundAttribute = rounded ? { "data-photo-round": "true" } : {};
  const toggleAttribute = toggleable ? { "data-photo-toggle": "true" } : {};

  if (!path) {
    return (
      <span
        {...toggleAttribute}
        {...roundAttribute}
        title="Sem imagem"
        aria-label="Sem imagem"
        className={`grid ${dimensions} shrink-0 place-items-center ${radius} border border-slate-200 bg-slate-100 text-slate-400`}
      >
        <Icon name="fechar" className="h-4 w-4" />
      </span>
    );
  }

  return (
    <img
      {...toggleAttribute}
      {...roundAttribute}
      src={path}
      alt={alt}
      loading="lazy"
      className={`${dimensions} shrink-0 ${radius} border border-slate-200 bg-slate-100 object-cover`}
    />
  );
}
