import { NextResponse } from "next/server";
import { logActivity } from "@/lib/activity";
import { getCurrentUser } from "@/lib/auth";
import { aiTriageConfigs, aiTriageKeySource, probeAiTriage } from "@/lib/ai-triage";
import { listBranches, listCategories, listEquipment, listPriorities, listTeams } from "@/lib/queries";
import { aiProviderLabel, isAiTriageEnabled, type AiTask } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** Relato fictício usado para exercitar a mesma chamada da abertura de chamado. */
const SAMPLE_TEXT =
  "A impressora do financeiro parou de imprimir ontem à tarde e está com a luz vermelha piscando. " +
  "Já desliguei e liguei e continua igual. O setor está sem emitir as notas do dia.";

const SAMPLE_BY_TASK: Record<AiTask, string> = {
  chamados: SAMPLE_TEXT,
  email:
    "Assunto: impressora sem imprimir no financeiro. Bom dia, a impressora do financeiro parou " +
    "de imprimir e está com a luz vermelha piscando. Podem verificar, por favor? O setor está " +
    "sem emitir as notas do dia.",
  teams:
    "Bom dia, a impressora do financeiro parou de imprimir e está com a luz vermelha piscando. " +
    "Já reiniciei e continua igual. Consegue olhar? Estamos sem emitir as notas do dia.",
};

function taskFromBody(value: unknown): AiTask {
  return value === "email" || value === "teams" ? value : "chamados";
}

type StepStatus = "ok" | "warn" | "error" | "running";

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Busca tolerante a acentos e a nomes parcialmente citados, como na abertura real. */
function findNamed<T>(
  list: T[],
  getName: (item: T) => string,
  value: string | null | undefined,
): T | undefined {
  if (!value) return undefined;
  const key = normalize(value);
  if (!key) return undefined;
  return (
    list.find((item) => normalize(getName(item)) === key) ??
    list.find((item) => {
      const candidate = normalize(getName(item));
      return candidate.includes(key) || key.includes(candidate);
    })
  );
}

function describeFailure(status: number | null, message: string): string {
  if (status === 401 || status === 403) {
    return `O provedor recusou a chave (HTTP ${status}). Confira se ela está correta, ativa e sem espaços extras.`;
  }
  if (status === 404) {
    return "Modelo não encontrado (HTTP 404). Ajuste o modelo em AI_MODEL ou use o padrão do provedor.";
  }
  if (status === 503) {
    return "O modelo está com alta demanda no provedor (HTTP 503). Tente novamente em alguns instantes.";
  }
  if (status === 429) {
    return "Cota ou limite de uso atingido (HTTP 429). Aguarde ou confira o saldo no provedor.";
  }
  if (status === 400) {
    return `O provedor recusou a requisição (HTTP 400): ${message}`;
  }
  if (status === null) return message;
  return `O provedor respondeu com erro: ${message}`;
}

/**
 * Teste de conexão da análise por IA. Roda a mesma chamada da abertura de
 * chamado e transmite cada etapa em NDJSON para a janela de teste do
 * administrador acompanhar o progresso.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (user.role !== "admin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  // A caixa de teste escolhe qual serviço validar; a chamada usa a prioridade
  // configurada no quadro “Análise por I.A.” para aquele serviço.
  const body = (await request.json().catch(() => ({}))) as { task?: unknown };
  const task = taskFromBody(body.task);
  const taskLabel =
    task === "email" ? "e-mails" : task === "teams" ? "chats do Teams" : "chamados";

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const encoder = new TextEncoder();
      let closed = false;
      let providerLabel = "nenhuma chave configurada";
      const send = (event: unknown) => {
        if (closed) return;
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      const finish = (ok: boolean) => {
        send({ done: true, ok });
        logActivity({
          kind: "sistema",
          action: "Teste de análise por IA",
          summary: ok
            ? `${user.name} testou a análise por IA: conexão aprovada`
            : `${user.name} testou a análise por IA: falha na conexão`,
          detail: `Provedor: ${providerLabel}`,
          actorId: user.id,
          actorName: user.name,
          userId: user.id,
          userName: user.name,
        });
        closed = true;
        controller.close();
      };

      try {
        // Primeira I.A. disponível na prioridade do serviço escolhido, exatamente
        // como a análise real daquele serviço faria.
        const configs = aiTriageConfigs(task);
        const config = configs[0] ?? null;
        const source = aiTriageKeySource();
        const enabled = isAiTriageEnabled();
        if (config) providerLabel = `${config.provider} · ${config.model}`;

        if (!config) {
          send({
            step: 1,
            status: "error" satisfies StepStatus,
            detail: `Nenhuma I.A. disponível para ${taskLabel}. Confira a prioridade em Análise por I.A.: o Copilot precisa da conta Microsoft do administrador primário vinculada e os demais provedores precisam da chave do próprio provedor salva ou no ambiente.`,
          });
          finish(false);
          return;
        }

        const chain = configs.map((item) => aiProviderLabel(item.provider)).join(" → ");

        send({
          step: 1,
          status: "ok" satisfies StepStatus,
          // Provedor e modelo realmente usados nesta chamada, para a janela de
          // teste mostrar qual I.A. respondeu.
          ai: { provider: aiProviderLabel(config.provider), model: config.model },
          detail:
            config.provider === "copilot"
              ? "Provedor Microsoft 365 Copilot: usa a conta Microsoft vinculada do administrador primário, com as permissões delegadas do Graph (endpoint beta do Copilot)."
              : `Provedor ${aiProviderLabel(config.provider)}, modelo ${config.model}, endpoint ${config.baseUrl}. Chave ${
                  source === "configuracao" ? "salva em Configurações" : "definida no ambiente"
                } com ${config.apiKey.length} caracteres.`,
        });

        send({
          step: 2,
          status: (enabled ? "ok" : "warn") satisfies StepStatus,
          detail: enabled
            ? `Análise por IA ativada. Ordem configurada para ${taskLabel}: ${chain} → regras locais.`
            : `Análise por IA desativada. A conexão pode ser testada, mas a análise de ${taskLabel} continuará usando as regras locais até você ativar acima.`,

        });

        send({
          step: 3,
          status: "running" satisfies StepStatus,
          detail: `Enviando a análise de um exemplo de ${taskLabel}…`,
        });

        const categories = listCategories();
        const priorities = listPriorities();
        const teams = listTeams();
        const equipment = listEquipment();
        const branches = listBranches();

        const sample = SAMPLE_BY_TASK[task];
        const probe = await probeAiTriage(config, sample, {
          requesterName: user.name,
          categories: categories.map((category) => category.name),
          teams: teams.map((team) => ({ id: team.id, name: team.name })),
          priorities: priorities.map((priority) => ({
            slug: priority.slug,
            name: priority.name,
          })),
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

        if (!probe.ok || !probe.payload) {
          send({
            step: 3,
            status: "error" satisfies StepStatus,
            latencyMs: probe.latencyMs,
            detail: describeFailure(probe.httpStatus, probe.error ?? "Falha desconhecida."),
          });
          finish(false);
          return;
        }

        const payload = probe.payload;

        send({
          step: 3,
          status: "ok" satisfies StepStatus,
          latencyMs: probe.latencyMs,
          detail: `Resposta recebida em ${probe.latencyMs} ms (HTTP ${probe.httpStatus}).`,
        });

        send({
          step: 4,
          status: "ok" satisfies StepStatus,
          detail: "O modelo devolveu um objeto JSON válido com os campos esperados.",
        });

        const category = findNamed(categories, (item) => item.name, payload.category);
        const priority =
          findNamed(priorities, (item) => item.slug, payload.priority) ??
          findNamed(priorities, (item) => item.name, payload.priority);
        const team = findNamed(teams, (item) => item.name, payload.team);
        const branch = findNamed(branches, (item) => item.name, payload.branch);
        const equipmentId = Number(payload.equipment_id ?? 0) || 0;
        const equipmentItem = equipmentId
          ? equipment.find((item) => item.id === equipmentId)
          : undefined;

        const unknown: string[] = [];
        if (payload.category && !category) unknown.push(`categoria “${payload.category}”`);
        if (payload.priority && !priority) unknown.push(`prioridade “${payload.priority}”`);
        if (payload.team && !team) unknown.push(`fila “${payload.team}”`);
        if (payload.branch && !branch) unknown.push(`filial “${payload.branch}”`);
        if (equipmentId && !equipmentItem) unknown.push(`equipamento #${equipmentId}`);

        send({
          step: 5,
          status: (unknown.length ? "warn" : "ok") satisfies StepStatus,
          detail:
            unknown.length === 0
              ? "Categoria, prioridade e fila devolvidas pelo modelo existem no cadastro atual."
              : `Fora do cadastro: ${unknown.join(", ")}. Esses campos usariam o valor das regras locais.`,
        });

        send({
          step: 6,
          status: "ok" satisfies StepStatus,
          detail: `Análise concluída e validada contra o cadastro — a próxima análise de ${taskLabel} usará este motor.`,
          data: {
            sample,
            subject: payload.subject?.trim() ?? "",
            category: category?.name ?? payload.category ?? "",
            priority: priority?.name ?? payload.priority ?? "",
            criticality: payload.criticality ?? "",
            team: team?.name ?? payload.team ?? "",
            branch: branch ? `${branch.city_name} · ${branch.name}` : "",
            equipment: equipmentItem
              ? `${equipmentItem.name}${equipmentItem.asset_tag ? ` · ${equipmentItem.asset_tag}` : ""}${
                  equipmentItem.user_name ? ` · responsável: ${equipmentItem.user_name}` : ""
                }`
              : "",
            confidence: typeof payload.confidence === "number" ? payload.confidence : null,
            reasons: payload.reasons ?? [],
          },
        });

        finish(true);
      } catch (error) {
        send({
          step: 3,
          status: "error" satisfies StepStatus,
          detail: `Falha inesperada durante o teste: ${
            error instanceof Error ? error.message : "erro desconhecido"
          }`,
        });
        finish(false);
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store, no-transform",
    },
  });
}
