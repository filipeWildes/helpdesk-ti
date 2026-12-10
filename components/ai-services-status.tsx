"use client";

import { setAiProviderEnabledAction } from "@/lib/actions";
import { Icon } from "./icons";
import { buttonSecondary } from "./ui";
import { AiTestDialog } from "./ai-test-dialog";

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

/**
 * Status dos serviços de I.A.: cada provedor cadastrado pode ser testado sozinho e
 * desativado sem apagar a chave nem a prioridade salva. O teste abre o modal com os
 * serviços de leitura, elaboração e autopreenchimento em cada canal.
 */
export function AiServicesStatus({ services }: { services: AiServiceStatus[] }) {
  return (
    <ul className="mt-2 divide-y divide-slate-100 border-t border-slate-100">
      {services.map((service) => {
        const badge = service.disabled
          ? { label: "Desativada", className: "bg-slate-100 text-slate-600" }
          : service.ready
            ? { label: "Disponível", className: "bg-emerald-50 text-emerald-700" }
            : { label: "Indisponível", className: "bg-amber-50 text-amber-700" };
        return (
          <li key={service.value} className="flex items-center gap-2 py-2">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-slate-800">
                <span className="truncate">{service.label}</span>
                <span
                  className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${badge.className}`}
                >
                  {badge.label}
                </span>
              </p>
              <p className="truncate text-xs text-slate-500">
                {service.disabled
                  ? "Desativada: não analisa chamados, e-mails nem chats."
                  : service.reason}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <AiTestDialog provider={service.value} label={service.label} />
              <form action={setAiProviderEnabledAction}>
                <input type="hidden" name="provider" value={service.value} />
                <input type="hidden" name="enabled" value={service.disabled ? "1" : "0"} />
                <button
                  type="submit"
                  className={
                    service.disabled
                      ? "inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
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
