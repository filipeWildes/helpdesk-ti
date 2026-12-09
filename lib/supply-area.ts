/**
 * Configuração das áreas de estoque.
 *
 * Impressão e informática usam o mesmo modelo (catálogo, mínimo, filial e livro de
 * movimentações); cada área tem o próprio painel, lista e telas de movimentação.
 */

import {
  IT_SUPPLIES_LIST_PATH,
  IT_SUPPLIES_PATH,
  PRINTING_LIST_PATH,
  PRINTING_PATH,
  SUPPLIES_MOVEMENTS_PATH,
} from "./routes";
import type { SupplyArea } from "./types";

export interface SupplyAreaConfig {
  area: SupplyArea;
  /** Nome da seção, como aparece no menu e nos títulos. */
  label: string;
  /** Substantivo usado nas frases ("insumos de impressão"). */
  noun: string;
  panelPath: string;
  listPath: string;
  /** Histórico de movimentações: a mesma tela unificada para as duas áreas. */
  movementsPath: string;
  /** Painel de quadros personalizáveis usado pela seção. */
  dashboardScope: "insumos" | "informatica";
}

export const SUPPLY_AREA_CONFIG: Record<SupplyArea, SupplyAreaConfig> = {
  impressao: {
    area: "impressao",
    label: "Insumos de impressão",
    noun: "impressão",
    panelPath: PRINTING_PATH,
    listPath: PRINTING_LIST_PATH,
    movementsPath: SUPPLIES_MOVEMENTS_PATH,
    dashboardScope: "insumos",
  },
  informatica: {
    area: "informatica",
    label: "Insumos de informática",
    noun: "informática",
    panelPath: IT_SUPPLIES_PATH,
    listPath: IT_SUPPLIES_LIST_PATH,
    movementsPath: SUPPLIES_MOVEMENTS_PATH,
    dashboardScope: "informatica",
  },
};

export function supplyAreaConfig(area: SupplyArea): SupplyAreaConfig {
  return SUPPLY_AREA_CONFIG[area];
}
