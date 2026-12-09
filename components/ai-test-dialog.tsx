"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "./icons";
import { buttonPrimary, buttonSecondary, inputClass, labelClass } from "./ui";
import { useBodyScrollLock } from "./use-body-scroll-lock";
import type { AiTask } from "@/lib/settings";

type TestTask = AiTask;

const TEST_TASKS: Array<{ value: TestTask; label: string }> = [
  { value: "chamados", label: "Chamados" },
  { value: "email", label: "E-mails" },
  { value: "teams", label: "Chats do Teams" },
];

type StepStatus = "ok" | "warn" | "error" | "running";

interface AnalysisData {
  sample: string;
  subject: string;
  category: string;
  priority: string;
  criticality: string;
  team: string;
  branch: string;
  equipment: string;
  confidence: number | null;
  reasons: string[];
}

interface StepEvent {
  step?: number;
  status?: StepStatus;
  detail?: string;
  latencyMs?: number;
  /** Provedor e modelo que atenderam a chamada, enviados no passo 1. */
  ai?: { provider: string; model: string };
  data?: AnalysisData;
  done?: boolean;
  ok?: boolean;
}

const STEPS = [
  "Chave e configuração",
  "Preferência do administrador",
  "Conexão com o provedor",
  "Resposta em JSON estruturado",
  "Campos coerentes com o cadastro",
  "Análise de exemplo concluída",
];

const CRITICALITY_LABELS: Record<string, string> = {
  critica: "Crítica",
  alta: "Alta",
  media: "Média",
  baixa: "Baixa",
};

function StepMark({ index, status }: { index: number; status: StepStatus | "pending" }) {
  if (status === "running") {
    return (
      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-indigo-100">
        <span className="h-3 w-3 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
      </span>
    );
  }
  if (status === "pending") {
    return (
      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-500">
        {index}
      </span>
    );
  }
  const tone =
    status === "ok"
      ? "bg-emerald-100 text-emerald-700"
      : status === "warn"
        ? "bg-amber-100 text-amber-700"
        : "bg-rose-100 text-rose-700";
  const icon = status === "ok" ? "check" : status === "warn" ? "alerta" : "fechar";
  return (
    <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${tone}`}>
      <Icon name={icon} className="h-3.5 w-3.5" />
    </span>
  );
}

/**
 * Teste da análise por IA: executa a mesma chamada da abertura de chamado e
 * mostra, passo a passo, onde o fluxo passou ou parou. Só o administrador vê.
 */
export function AiTestDialog() {
  const [open, setOpen] = useState(false);
  const [task, setTask] = useState<TestTask>("chamados");
  const [attempt, setAttempt] = useState(0);
  const [events, setEvents] = useState<Record<number, StepEvent>>({});
  const [analysis, setAnalysis] = useState<AnalysisData | null>(null);
  const [running, setRunning] = useState(false);
  const [summary, setSummary] = useState<"ok" | "error" | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const run = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setEvents({});
    setAnalysis(null);
    setSummary(null);
    setFatal(null);
    setRunning(true);

    try {
      const response = await fetch("/api/ai-test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ task }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        throw new Error(
          response.status === 403
            ? "Apenas o administrador pode executar este teste."
            : `Não foi possível iniciar o teste (HTTP ${response.status}).`,
        );
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let done = false;

      while (!done) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });

        let newline = buffer.indexOf("\n");
        while (newline >= 0) {
          const line = buffer.slice(0, newline).trim();
          buffer = buffer.slice(newline + 1);
          newline = buffer.indexOf("\n");
          if (!line) continue;

          const event = JSON.parse(line) as StepEvent;
          if (event.done) {
            setSummary(event.ok ? "ok" : "error");
            done = true;
            break;
          }
          if (typeof event.step === "number") {
            const step = event.step;
            setEvents((previous) => ({ ...previous, [step]: event }));
          }
          if (event.data) setAnalysis(event.data);
        }
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      setFatal(error instanceof Error ? error.message : "Falha inesperada durante o teste.");
      setSummary("error");
    } finally {
      if (!controller.signal.aborted) setRunning(false);
    }
  }, [task]);

  useEffect(() => {
    if (!open) return;
    void run();
  }, [open, attempt, run]);

  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useBodyScrollLock(open);

  function close() {
    abortRef.current?.abort();
    setRunning(false);
    setOpen(false);
  }

  const reached = Object.keys(events).length;
  const failedStep = Object.entries(events).find(([, event]) => event.status === "error")?.[0];
  const ai = events[1]?.ai ?? null;

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonSecondary}>
        <Icon name="olho" className="h-4 w-4" />
        Testar análise por IA
      </button>

      {open ? (
        <div
          role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Testar análise por IA"
            className="modal-panel my-auto flex max-h-[calc(100dvh-4rem)] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Testar análise por IA</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Executa a mesma chamada da abertura de chamado, com um relato de exemplo, e valida
                  a resposta contra o cadastro.
                </p>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="Fechar"
                title="Fechar"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <Icon name="fechar" className="h-4 w-4" />
              </button>
            </div>

            <div className="modal-scroll min-h-0 flex-1 px-6 py-5">
              <div className="mb-4">
                <label className={labelClass} htmlFor="ai-test-task">
                  Serviço analisado
                </label>
                <select
                  id="ai-test-task"
                  value={task}
                  onChange={(event) => setTask(event.target.value as TestTask)}
                  className={inputClass}
                >
                  {TEST_TASKS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-slate-500">
                  O teste usa a prioridade e o tempo de espera configurados para o serviço escolhido
                  em “Análise por I.A.”.
                </p>
              </div>

              {ai ? (
                <div className="mb-4 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-indigo-700">
                    I.A. utilizada no teste
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-sm text-indigo-900">
                    <span className="font-semibold">{ai.provider}</span>
                    {ai.model ? (
                      <span className="text-xs font-medium text-indigo-700">modelo {ai.model}</span>
                    ) : null}
                  </p>
                </div>
              ) : null}

              <ol className="space-y-3">
                {STEPS.map((title, index) => {
                  const step = index + 1;
                  const event = events[step];
                  const status: StepStatus | "pending" = event?.status ?? "pending";
                  return (
                    <li key={title} className="flex gap-3">
                      <StepMark index={step} status={status} />
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-800">
                          {title}
                          {event?.latencyMs != null ? (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                              {event.latencyMs} ms
                            </span>
                          ) : null}
                        </p>
                        {event?.detail ? (
                          <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                            {event.detail}
                          </p>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ol>

              {fatal ? <div className="alert-inline alert-inline-error mt-4">{fatal}</div> : null}

              {summary === "ok" ? (
                <div className="alert-inline alert-inline-success mt-4">
                  Teste concluído: a análise por IA está funcionando para{" "}
                  {TEST_TASKS.find((option) => option.value === task)?.label.toLowerCase()}.
                </div>
              ) : null}

              {summary === "error" && !fatal ? (
                <div className="alert-inline alert-inline-error mt-4">
                  O teste parou{failedStep ? ` no passo ${failedStep}` : ""}. Corrija o ponto acima e
                  teste novamente; até lá, a abertura de chamado segue pelas regras locais.
                </div>
              ) : null}

              {analysis ? (
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Resultado do relato de teste
                  </p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {analysis.subject || "Sem título sugerido"}
                  </p>
                  <dl className="mt-3 grid gap-x-4 gap-y-1.5 text-xs sm:grid-cols-2">
                    {[
                      [
                        "I.A. utilizada",
                        ai ? `${ai.provider}${ai.model ? ` · ${ai.model}` : ""}` : "—",
                      ],
                      ["Categoria", analysis.category],
                      ["Prioridade", analysis.priority],
                      ["Criticidade", CRITICALITY_LABELS[analysis.criticality] ?? analysis.criticality],
                      ["Fila", analysis.team],
                      ["Filial", analysis.branch],
                      ["Equipamento", analysis.equipment],
                      [
                        "Confiança",
                        analysis.confidence != null
                          ? `${Math.round(analysis.confidence * 100)}%`
                          : "não informada",
                      ],
                    ].map(([label, value]) => (
                      <div key={label} className="flex justify-between gap-2 border-t border-slate-200 pt-1.5">
                        <dt className="text-slate-500">{label}</dt>
                        <dd className="truncate text-right font-medium text-slate-800">
                          {value || "—"}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {analysis.reasons.length ? (
                    <ul className="mt-3 list-disc space-y-0.5 pl-4 text-xs text-slate-600">
                      {analysis.reasons.map((reason) => (
                        <li key={reason}>{reason}</li>
                      ))}
                    </ul>
                  ) : null}
                  <p className="mt-3 border-t border-slate-200 pt-2 text-[11px] italic text-slate-500">
                    Relato enviado: “{analysis.sample}”
                  </p>
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-6 py-4">
              <p className="text-xs text-slate-500">
                Cada teste consome uma chamada real ao provedor.
              </p>
              <div className="flex items-center gap-2">
                <button type="button" onClick={close} className={buttonSecondary}>
                  Fechar
                </button>
                <button
                  type="button"
                  onClick={() => setAttempt((value) => value + 1)}
                  disabled={running}
                  className={buttonPrimary}
                >
                  <Icon name="olho" className="h-4 w-4" />
                  {running ? "Testando…" : reached === 0 ? "Iniciar teste" : "Testar novamente"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
