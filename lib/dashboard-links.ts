import { cache } from "react";
import { listChannels, listEquipment, listPriorities, listSectors, listTeams } from "./queries";
import { supplyAreaConfig } from "./supply-area";
import { STATUS_LABELS, supplyCategoryLabel, supplyCategoriesFor, type SupplyArea } from "./types";

// Uma consulta por render: os quadros chamam o mapeamento linha a linha.
const channels = cache(() => listChannels());
const priorities = cache(() => listPriorities());
const teams = cache(() => listTeams());
const sectors = cache(() => listSectors());
const equipment = cache(() => listEquipment());

const SAME_PAGE = "/chamados?status=todos";
const ENC = encodeURIComponent;

// Linhas sem valor gravado não têm destino: o filtro da lista trabalha com nomes.
const NO_VALUE = new Set(["Sem equipamento", "Sem setor", "Sem fila", "Não classificada", "—"]);

/** Destino de cada linha dos quadros de chamados, já com o filtro da lista. */
export function ticketBreakdownHref(key: string, label: string): string | undefined {
  if (!label || NO_VALUE.has(label)) return undefined;

  switch (key) {
    case "status": {
      const entry = Object.entries(STATUS_LABELS).find(([, name]) => name === label);
      return entry ? `/chamados?status=${entry[0]}` : undefined;
    }
    case "priority": {
      const priority = priorities().find(
        (option) => option.name === label || option.slug === label,
      );
      return priority ? `${SAME_PAGE}&prioridade=${ENC(priority.slug)}` : undefined;
    }
    case "sla": {
      const slugs: Record<string, string> = {
        Violado: "violado",
        "Em risco": "risco",
        Cumprido: "cumprido",
        "No prazo": "prazo",
      };
      const slug = slugs[label];
      return slug ? `${SAME_PAGE}&sla=${slug}` : undefined;
    }
    case "team": {
      const team = teams().find((item) => item.name === label);
      return team ? `${SAME_PAGE}&fila=${team.id}` : undefined;
    }
    case "channel": {
      const channel = channels().find(
        (option) => option.name === label || option.slug === label,
      );
      return channel ? `${SAME_PAGE}&canal=${ENC(channel.slug)}` : undefined;
    }
    case "category":
      return `${SAME_PAGE}&categoria=${ENC(label)}`;
    case "user":
      return `${SAME_PAGE}&solicitante=${ENC(label)}`;
    case "sector": {
      const sector = sectors().find((item) => item.name === label);
      return sector ? `${SAME_PAGE}&setor=${sector.id}` : undefined;
    }
    case "equipment": {
      const item = equipment().find((row) => row.name === label);
      return item ? `${SAME_PAGE}&equipamento=${item.id}` : undefined;
    }
    default:
      return undefined;
  }
}

/** Destino de cada linha dos quadros de equipamentos. */
export function equipmentBreakdownHref(key: string, label: string): string | undefined {
  if (!label || NO_VALUE.has(label)) return undefined;

  switch (key) {
    case "equipmentCategory": {
      const pages: Record<string, string> = {
        Computadores: "/admin/equipamentos/computadores",
        Smartphones: "/admin/equipamentos/smartphones",
        Impressoras: "/admin/equipamentos/impressoras",
        "TVs e Monitores": "/admin/equipamentos/monitores",
        Rede: "/admin/equipamentos/rede",
        Outros: "/admin/equipamentos/outros",
      };
      return pages[label];
    }
    default:
      return undefined;
  }
}

/** Destino de cada linha dos quadros de insumos, na área do painel. */
export function supplyBreakdownHref(
  key: string,
  label: string,
  area: SupplyArea = "impressao",
): string | undefined {
  if (!label) return undefined;
  const config = supplyAreaConfig(area);

  switch (key) {
    case "supplyCategory": {
      const category = supplyCategoriesFor(area).find(
        (item) => item.label === label || item.value === label,
      );
      return category
        ? `${config.listPath}?categoria=${category.value}`
        : `${config.listPath}?q=${ENC(label)}`;
    }
    case "supplyBalance":
      return `${config.listPath}?q=${ENC(label)}`;
    case "supplyPrinter":
      return `${config.movementsPath}?impressoraNome=${ENC(label)}`;
    default:
      return undefined;
  }
}
