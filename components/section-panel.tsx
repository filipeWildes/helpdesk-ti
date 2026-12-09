import type { ReactNode } from "react";
import Link from "next/link";
import {
  EQUIPMENT_CATEGORY_PATHS,
  EQUIPMENT_MOVEMENTS_PATH,
  IT_SUPPLIES_LIST_PATH,
  PRINTING_LIST_PATH,
  PRINTERS_PATH,
  SUPPLIES_MOVEMENTS_PATH,
} from "@/lib/routes";

/**
 * Painel horizontal de categorias de uma seção, logo abaixo da barra de
 * pesquisa: os botões ficam lado a lado, no mesmo estilo em todas as telas
 * (equipamentos, insumos e lista de chamados), em vez de uma cascata no menu
 * lateral.
 */
export function SectionPanel({
  items,
  active,
  right,
  rightDivider = false,
  variant = "chips",
}: {
  items: Array<{ href: string; label: string }>;
  active?: string;
  /** Ações da tela (ex.: cadastrar), alinhadas à direita na mesma linha. */
  right?: ReactNode;
  /** Separa as ações das categorias com uma linha vertical, como nas abas. */
  rightDivider?: boolean;
  /** `tabs` desenha a barra única das lixeiras; `chips` mantém os botões soltos. */
  variant?: "chips" | "tabs";
}) {
  const isTabs = variant === "tabs";
  return (
    <div
      className={`section-panel mb-5 grid grid-cols-[minmax(0,1fr)_auto] items-start rounded-xl ${
        isTabs ? "gap-2 border border-slate-200 bg-white p-1.5 shadow-sm" : "gap-2"
      }`}
    >
      {/* As categorias ficam à esquerda, quebrando em outra linha quando não
          cabem; a ação da tela fica sempre à direita, dentro da mesma barra.
          O quadro usa as mesmas medidas da barra de busca (p-1.5, gap-2, borda
          fina e a mesma sombra), para as duas barras ficarem alinhadas. */}
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={item.href === active ? "page" : undefined}
            className={
              isTabs
                ? `inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition ${
                    item.href === active
                      ? "bg-indigo-500/10 text-indigo-700 ring-1 ring-inset ring-indigo-200"
                      : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                  }`
                : `rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
                    item.href === active
                      ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                      : "border-slate-200 bg-white text-slate-600 hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
                  }`
            }
          >
            {item.label}
          </Link>
        ))}
      </div>
      {right ? (
        <div
          className={`flex shrink-0 items-center gap-2 ${
            isTabs && rightDivider ? "border-l border-slate-200 pl-3" : ""
          }`}
        >
          {right}
        </div>
      ) : null}
    </div>
  );
}

/** Categorias de Equipamentos, iguais nas telas de cada categoria e na de impressoras. */
export const equipmentSectionItems = [
  { href: EQUIPMENT_CATEGORY_PATHS.computador, label: "Computadores" },
  { href: EQUIPMENT_CATEGORY_PATHS.smartphone, label: "Smartphones" },
  { href: EQUIPMENT_CATEGORY_PATHS.monitor, label: "TVs e Monitores" },
  { href: PRINTERS_PATH, label: "Impressoras" },
  { href: EQUIPMENT_CATEGORY_PATHS.rede, label: "Rede" },
  { href: EQUIPMENT_CATEGORY_PATHS.outro, label: "Outros" },
  { href: EQUIPMENT_MOVEMENTS_PATH, label: "Movimentações" },
];

/** Categorias de Insumos: as duas áreas e o histórico único de movimentações. */
export const supplySectionItems = [
  { href: IT_SUPPLIES_LIST_PATH, label: "Informática" },
  { href: PRINTING_LIST_PATH, label: "Impressão" },
  { href: SUPPLIES_MOVEMENTS_PATH, label: "Movimentações" },
];
