"use client";

import { useState } from "react";
import { setAiProviderEnabledAction } from "@/lib/actions";
import { Icon } from "./icons";
import { buttonSecondary } from "./ui";

export interface AiServiceStatus {
  value: string;
  label: string;
  note: string;
  ready: boolean;
  reason: string;
  disabled: boolean;
  /** Quantas chaves de API deste provedor estão na lista. */
  keys: number;
}

type TestResult = { ok: boolean; text: string };

/**
 * Status dos serviços de I.A.: cada provedor cadastrado pode ser testado sozinho e
 * desativado sem apagar a chave nem a prioridade salva.
 */
export function AiServicesStatus({ services }: { services: AiServiceStatus[] }) {
  const [testing, setTesting] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, TestResult>>({});

  async function test(value: string) {
    setTesting(value);
    try {
      const response = await fetch("/api/ai-test/provider", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ provider: value }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        detail?: string;
        error?: string;
      };
      setResults((previous) => ({
        ...previous,
        [value]: {
          ok: Boolean(body.ok),
          text: body.detail || body.error || `Falha no teste (HTTP ${response.status}).`,
        },
      }));
    } catch {
      setResults((previous) => ({
        ...previous,
        [value]: { ok: false, text: "Não foi possível executar o teste." },
      }));
    } finally {
      setTesting(null);
    }
  }

  return (
    <ul className="mt-3 divide-y divide-slate-100 border-t border-slate-100">
      {services.map((service) => {
        const result = results[service.value];
        const badge = service.disabled
          ? { label: "Desativada", className: "bg-slate-100 text-slate-600" }
          : service.ready
            ? { label: "Disponível", className: "bg-emerald-50 text-emerald-700" }
            : { label: "Indisponível", className: "bg-amber-50 text-amber-700" };
        return (
          <li key={service.value} className="flex flex-wrap items-start gap-3 px-1 py-3">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-800">
                {service.label}
                <span
                  className={`inline-flex items-center rounded-lg px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}
                >
                  {badge.label}
                </span>
              </p>
              <p className="mt-0.5 text-xs text-slate-500">{service.note}</p>
              <p className="mt-0.5 text-xs text-slate-500">
                {service.disabled
                  ? "Desativada pelo administrador: não analisa chamados, e-mails nem chats."
                  : service.reason}
                {service.value === "copilot"
                  ? ""
                  : ` · ${service.keys} ${service.keys === 1 ? "chave cadastrada" : "chaves cadastradas"}`}
              </p>
              {result ? (
                <p
                  className={`mt-1 text-xs font-medium ${
                    result.ok ? "text-emerald-700" : "text-rose-700"
                  }`}
                >
                  {result.text}
                </p>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => void test(service.value)}
                disabled={testing !== null}
                className={buttonSecondary}
              >
                <Icon name="olho" className="h-4 w-4" />
                {testing === service.value ? "Testando…" : "Testar"}
              </button>
              <form action={setAiProviderEnabledAction}>
                <input type="hidden" name="provider" value={service.value} />
                <input type="hidden" name="enabled" value={service.disabled ? "1" : "0"} />
                <button
                  type="submit"
                  className={
                    service.disabled
                      ? "inline-flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100"
                      : buttonSecondary
                  }
                >
                  <Icon name={service.disabled ? "check" : "fechar"} className="h-4 w-4" />
                  {service.disabled ? "Ativar" : "Desativar"}
                </button>
              </form>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
