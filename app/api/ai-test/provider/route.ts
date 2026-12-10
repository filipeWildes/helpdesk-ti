import { NextResponse } from "next/server";
import { logActivity } from "@/lib/activity";
import { getCurrentUser } from "@/lib/auth";
import { aiProviderTestConfig, probeAiTriage } from "@/lib/ai-triage";
import { listBranches, listCategories, listEquipment, listPriorities, listTeams } from "@/lib/queries";
import { AI_PROVIDERS, aiProviderLabel } from "@/lib/settings";

export const dynamic = "force-dynamic";

const SAMPLE_TEXT =
  "A impressora do financeiro parou de imprimir ontem à tarde e está com a luz vermelha piscando. " +
  "Já desliguei e liguei e continua igual. O setor está sem emitir as notas do dia.";

/**
 * Teste individual de uma I.A. do quadro de status dos serviços. Usa a chave (ou a
 * conta Microsoft) daquele provedor, mesmo quando ele está desativado, e devolve o
 * resultado em JSON.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (user.role !== "admin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as { provider?: unknown };
  const value = typeof body.provider === "string" ? body.provider.trim() : "";
  const known = AI_PROVIDERS.find((provider) => provider.value === value);
  if (!known) {
    return NextResponse.json(
      { ok: false, detail: "Escolha uma I.A. da lista." },
      { status: 400 },
    );
  }

  const config = aiProviderTestConfig(known.value);
  if (!config) {
    return NextResponse.json({
      ok: false,
      detail:
        known.value === "copilot"
          ? "A conta Microsoft do administrador primário não está vinculada."
          : `Nenhuma chave do ${known.label} está salva ou no ambiente.`,
    });
  }

  const categories = listCategories();
  const priorities = listPriorities();
  const teams = listTeams();
  const equipment = listEquipment();
  const branches = listBranches();

  const probe = await probeAiTriage(config, SAMPLE_TEXT, {
    requesterName: user.name,
    categories: categories.map((category) => category.name),
    teams: teams.map((team) => ({ id: team.id, name: team.name })),
    priorities: priorities.map((priority) => ({ slug: priority.slug, name: priority.name })),
    equipment: equipment.map((item) => ({
      id: item.id,
      name: item.name,
      asset_tag: item.asset_tag,
      model: item.model,
      user_name: item.user_name ?? "",
    })),
    branches: branches.map((branch) => ({
      id: branch.id,
      name: branch.name,
      city: branch.city_name,
    })),
  });

  logActivity({
    kind: "sistema",
    action: "Teste de serviço de I.A.",
    summary: `${user.name} testou ${aiProviderLabel(known.value)}: ${
      probe.ok ? "conexão aprovada" : "falha na conexão"
    }`,
    detail: `Provedor: ${known.value} · modelo ${probe.model}${
      probe.ok ? ` · ${probe.latencyMs} ms` : ` · ${probe.error ?? "sem resposta"}`
    }.`,
    actorId: user.id,
    actorName: user.name,
    userId: user.id,
    userName: user.name,
  });

  return NextResponse.json({
    ok: probe.ok,
    provider: known.value,
    model: probe.model,
    latencyMs: probe.latencyMs,
    detail: probe.ok
      ? `${known.label} respondeu em ${probe.latencyMs} ms${
          probe.payload?.subject ? ` · “${probe.payload.subject}”` : ""
        }.`
      : (probe.error ?? "O provedor não devolveu uma análise válida."),
  });
}
