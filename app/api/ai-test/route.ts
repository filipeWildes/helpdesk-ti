import { NextResponse } from "next/server";
import { logActivity } from "@/lib/activity";
import { getCurrentUser } from "@/lib/auth";
import { aiProviderTestConfig, probeAiRevision, probeAiTriage } from "@/lib/ai-triage";
import { listBranches, listCategories, listEquipment, listPriorities, listTeams } from "@/lib/queries";
import { AI_PROVIDERS, aiProviderLabel } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** Serviços testáveis: o que a I.A. faz com a mensagem que chega. */
type TestService = "leitura" | "elaboracao" | "autopreenchimento";
/** Canais por onde a mensagem entra no sistema. */
type TestChannel = "email" | "teams" | "whatsapp" | "site";

const SERVICE_LABELS: Record<TestService, string> = {
  leitura: "leitura",
  elaboracao: "elaboração",
  autopreenchimento: "autopreenchimento",
};

const CHANNEL_LABELS: Record<TestChannel, string> = {
  email: "e-mail",
  teams: "Teams",
  whatsapp: "WhatsApp",
  site: "site",
};

/** Mensagem de exemplo de cada canal, no tom em que ela costuma chegar. */
const SAMPLE_BY_CHANNEL: Record<TestChannel, string> = {
  email:
    "Assunto: impressora sem imprimir no financeiro. Bom dia, a impressora do financeiro parou " +
    "de imprimir e está com a luz vermelha piscando. Podem verificar, por favor? O setor está " +
    "sem emitir as notas do dia.",
  teams:
    "Bom dia, a impressora do financeiro parou de imprimir e está com a luz vermelha piscando. " +
    "Já reiniciei e continua igual. Consegue olhar? Estamos sem emitir as notas do dia.",
  whatsapp:
    "Oi, boa tarde. A impressora aqui do financeiro não imprime mais, fica com a luz vermelha " +
    "piscando. Já desliguei e liguei de novo. O pessoal está sem tirar as notas do dia.",
  site:
    "Relato: desde ontem à tarde a impressora do setor financeiro não imprime e mostra a luz " +
    "vermelha piscando. Já reiniciei o equipamento. Precisamos imprimir as notas do dia.",
};

/** Relato digitado com erros, para o teste de elaboração. */
const SAMPLE_FOR_ELABORATION =
  "oi preciso imprimir um documento urgente mas a impressora do financeiro num ta funcionando " +
  "fica piscando vermelho ja tentei dligar e ligar de novo e nada";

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
 * Teste de um serviço de I.A. em um canal. Usa a chave (ou a conta Microsoft) do
 * provedor escolhido, mesmo quando ele está desativado, e transmite cada etapa em
 * NDJSON para a janela de teste do administrador.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (user.role !== "admin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    provider?: unknown;
    service?: unknown;
    channel?: unknown;
  };

  const providerValue = typeof body.provider === "string" ? body.provider.trim() : "";
  const known = AI_PROVIDERS.find((provider) => provider.value === providerValue);
  if (!known) {
    return NextResponse.json({ error: "Escolha uma I.A. da lista." }, { status: 400 });
  }

  const service: TestService =
    body.service === "elaboracao" || body.service === "autopreenchimento"
      ? body.service
      : "leitura";
  const channel: TestChannel =
    body.channel === "teams" || body.channel === "whatsapp" || body.channel === "site"
      ? body.channel
      : "email";
  const target = `${SERVICE_LABELS[service]} de ${CHANNEL_LABELS[channel]}`;

  const config = aiProviderTestConfig(known.value);

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const encoder = new TextEncoder();
      let closed = false;
      const send = (event: unknown) => {
        if (closed) return;
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      const finish = (ok: boolean) => {
        send({ done: true, ok });
        logActivity({
          kind: "sistema",
          action: "Teste de serviço de I.A.",
          summary: `${user.name} testou a ${target} com ${aiProviderLabel(known.value)}: ${
            ok ? "aprovado" : "falha"
          }`,
          detail: `Provedor: ${known.value}${config ? ` · modelo ${config.model}` : ""} · serviço ${
            SERVICE_LABELS[service]
          } · canal ${CHANNEL_LABELS[channel]}.`,
          actorId: user.id,
          actorName: user.name,
          userId: user.id,
          userName: user.name,
        });
        closed = true;
        controller.close();
      };

      send({
        step: 1,
        status: "ok" satisfies StepStatus,
        detail: `Teste de ${target} com ${known.label}. O exemplo enviado imita uma entrada desse canal.`,
      });

      if (!config) {
        send({
          step: 2,
          status: "error" satisfies StepStatus,
          detail:
            known.value === "copilot"
              ? "A conta Microsoft do administrador primário não está vinculada; o Copilot não pode ser testado."
              : `Nenhuma chave do ${known.label} está salva ou no ambiente.`,
        });
        finish(false);
        return;
      }

      send({
        step: 2,
        status: "ok" satisfies StepStatus,
        ai: { provider: aiProviderLabel(config.provider), model: config.model },
        detail:
          config.provider === "copilot"
            ? "Provedor Microsoft 365 Copilot: usa a conta Microsoft vinculada do administrador primário, com as permissões delegadas do Graph."
            : `Provedor ${aiProviderLabel(config.provider)}, modelo ${config.model}, endpoint ${
                config.baseUrl
              }. A chave usada é a deste provedor, mesmo que ele esteja desativado na lista.`,
      });

      const sample = service === "elaboracao" ? SAMPLE_FOR_ELABORATION : SAMPLE_BY_CHANNEL[channel];

      send({
        step: 3,
        status: "running" satisfies StepStatus,
        detail:
          service === "elaboracao"
            ? "Enviando o relato de exemplo para elaboração…"
            : `Enviando a mensagem de exemplo de ${CHANNEL_LABELS[channel]}…`,
      });

      if (service === "elaboracao") {
        const probe = await probeAiRevision(config, sample);

        if (!probe.ok || !probe.text) {
          send({
            step: 3,
            status: "error" satisfies StepStatus,
            latencyMs: probe.latencyMs,
            detail: describeFailure(probe.httpStatus, probe.error ?? "Falha desconhecida."),
          });
          finish(false);
          return;
        }

        send({
          step: 3,
          status: "ok" satisfies StepStatus,
          latencyMs: probe.latencyMs,
          detail: `Resposta recebida em ${probe.latencyMs} ms (HTTP ${probe.httpStatus}).`,
        });

        send({
          step: 4,
          status: "ok" satisfies StepStatus,
          detail: `O provedor devolveu um texto com ${probe.text.length} caracteres, no formato esperado.`,
        });

        send({
          step: 5,
          status: "ok" satisfies StepStatus,
          detail: `Elaboração concluída: a próxima revisão de relato feita por ${known.label} usa esta mesma chamada.`,
          data: {
            sample,
            subject: "",
            category: "",
            priority: "",
            criticality: "",
            team: "",
            branch: "",
            equipment: "",
            confidence: null,
            reasons: [],
            create: null,
            text: probe.text,
          },
        });

        finish(true);
        return;
      }

      const categories = listCategories();
      const priorities = listPriorities();
      const teams = listTeams();
      const equipment = listEquipment();
      const branches = listBranches();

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

      const creates = payload.create !== false;
      const ok = service === "leitura" ? creates : unknown.length === 0;

      send({
        step: 5,
        status: (ok ? "ok" : "warn") satisfies StepStatus,
        detail:
          service === "leitura"
            ? creates
              ? `Pedido de suporte reconhecido: “${
                  payload.subject?.trim() || "sem título sugerido"
                }”. Um chamado seria aberto neste canal.`
              : "A mensagem foi tratada como conversa sem pedido de suporte; nenhum chamado seria aberto neste canal."
            : unknown.length === 0
              ? "Categoria, prioridade e fila devolvidas pelo modelo existem no cadastro atual."
              : `Fora do cadastro: ${unknown.join(", ")}. Esses campos usariam o valor das regras locais.`,
        data: {
          sample,
          subject: payload.subject?.trim() ?? "",
          category: category?.name ?? payload.category ?? "",
          priority: priority?.name ?? payload.priority ?? "",
          criticality: payload.criticality ?? "",
          team: team?.name ?? payload.team ?? "",
          branch: branch ? `${branch.city_name} · ${branch.name}` : "",
          equipment: equipmentItem
            ? `${equipmentItem.name}${
                equipmentItem.asset_tag ? ` · ${equipmentItem.asset_tag}` : ""
              }${equipmentItem.user_name ? ` · responsável: ${equipmentItem.user_name}` : ""}`
            : "",
          confidence: typeof payload.confidence === "number" ? payload.confidence : null,
          reasons: payload.reasons ?? [],
          create: creates,
        },
      });

      finish(true);
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store, no-transform",
    },
  });
}
