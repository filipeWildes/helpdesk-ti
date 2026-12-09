"use client";

import type { ReactNode } from "react";
import {
  activateAiKeyAction,
  deleteAiKeyAction,
  updateAiKeyAction,
} from "@/lib/actions";
import { ConfirmAction } from "./confirm-action";
import { Icon } from "./icons";
import { ModalCancel, ModalForm } from "./modal-form";
import { buttonPrimary, inputClass, labelClass } from "./ui";

export interface AiApiKeyView {
  id: string;
  label: string;
  key: string;
  active: boolean;
}

/**
 * Lista das configurações de API da IA no mesmo padrão das demais listas do
 * site: um quadro com rolagem própria, linhas com os botões de ação e o cadastro
 * fora do quadro, no botão "Nova chave". A configuração da Microsoft aparece
 * junto das chaves do Gemini e, no botão de editar, abre o quadro completo
 * (credenciais do Graph, endereço fixo, conta Microsoft, prompt e tempo entre
 * análises). A chave em uso aparece como qualquer outra linha.
 */
export function AiKeysList({
  keys,
  microsoftRow,
}: {
  keys: AiApiKeyView[];
  /** Linha da API Microsoft montada no servidor, antes das chaves do Gemini. */
  microsoftRow?: ReactNode;
}) {
  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-slate-200">
      {keys.length || microsoftRow ? (
        <div className="table-scroll max-h-72 overflow-auto">
          <table
            data-columns-table
            className="min-w-full divide-y divide-slate-200/70 text-sm [&_td]:border-r [&_td]:border-slate-100 [&_td:last-child]:border-r-0 [&_th]:border-r [&_th]:border-slate-100 [&_th:last-child]:border-r-0"
          >
            <thead className="sticky top-0 z-10 bg-white">
              <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th data-column="numero" data-sort="none" className="w-16 px-3 py-3 text-center">Nº</th>
                <th data-column="nome" className="px-5 py-3">Nome</th>
                <th data-column="chave" className="px-3 py-3">Chave da API</th>
                <th data-column="situacao" className="px-3 py-3">Situação</th>
                <th data-column="acoes" className="w-full px-5 py-3 text-right">
                  Ações
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {microsoftRow}
              {keys.map((key) => (
                <tr key={key.id} className="align-middle hover:bg-slate-50">
                  <td
                    data-column="numero"
                    data-row-number
                    className="px-3 py-3 text-center text-xs text-slate-500 tabular-nums"
                  />
                  <td data-column="nome" className="px-5 py-3">
                    <p className="font-medium text-slate-800">{key.label}</p>
                  </td>
                  <td data-column="chave" className="max-w-[18rem] px-3 py-3">
                    <p className="break-all font-mono text-xs text-slate-600">{key.key}</p>
                  </td>
                  <td data-column="situacao" className="whitespace-nowrap px-3 py-3">
                    {key.active ? (
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                        Em uso
                      </span>
                    ) : null}
                  </td>
                  <td data-column="acoes" className="px-5 py-2">
                    <div className="flex flex-row flex-nowrap items-center justify-end gap-1.5">
                      {key.active ? null : (
                        <form action={activateAiKeyAction}>
                          <input type="hidden" name="id" value={key.id} />
                          <button
                            type="submit"
                            title="Selecionar esta chave"
                            aria-label="Selecionar esta chave"
                            className="grid h-8 w-8 place-items-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-100"
                          >
                            <Icon name="check" className="h-4 w-4" />
                          </button>
                        </form>
                      )}
                      <ModalForm
                        label="Editar"
                        title="Editar chave de API"
                        description={key.label}
                        icon="editar"
                        variant="link"
                        iconOnly
                        triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-sky-200 bg-sky-50 text-sky-700 shadow-sm transition hover:border-sky-300 hover:bg-sky-100"
                      >
                        <form action={updateAiKeyAction} className="space-y-3">
                          <input type="hidden" name="id" value={key.id} />
                          <div>
                            <label className={labelClass} htmlFor={`key-label-${key.id}`}>
                              Nome
                            </label>
                            <input
                              id={`key-label-${key.id}`}
                              name="label"
                              maxLength={60}
                              defaultValue={key.label}
                              className={inputClass}
                            />
                          </div>
                          <div>
                            <label className={labelClass} htmlFor={`key-value-${key.id}`}>
                              Chave da API
                            </label>
                            <input
                              id={`key-value-${key.id}`}
                              name="api_key"
                              minLength={20}
                              autoComplete="off"
                              spellCheck={false}
                              placeholder="Deixe em branco para manter a chave atual"
                              className={`${inputClass} font-mono`}
                            />
                            <p className="mt-1 text-xs text-slate-500">
                              A chave completa fica só no servidor. Preencha apenas para substituí-la.
                            </p>
                          </div>
                          <div className="flex justify-end gap-2 pt-1">
                            <ModalCancel />
                            <button type="submit" className={buttonPrimary}>
                              <Icon name="check" className="h-4 w-4" />
                              Salvar alterações
                            </button>
                          </div>
                        </form>
                      </ModalForm>
                      <ConfirmAction
                        action={deleteAiKeyAction}
                        fields={{ id: key.id }}
                        title="Excluir chave de API"
                        description={key.label}
                        label="Excluir"
                        confirmLabel="Excluir chave"
                        variant="link"
                        iconOnly
                        triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 shadow-sm transition hover:border-rose-300 hover:bg-rose-100"
                        warning={
                          key.active
                            ? "Esta é a chave em uso. Ao excluir, a triagem passa a usar a próxima chave da lista ou volta às regras locais."
                            : "A chave sai da lista e não pode ser recuperada."
                        }
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="px-6 py-10 text-center">
          <p className="text-sm font-semibold text-slate-700">Nenhuma chave cadastrada</p>
          <p className="mt-1 text-sm text-slate-500">
            Use o botão <span className="font-medium">Nova chave</span> para cadastrar a primeira.
            Sem chave, a triagem segue pelas regras locais.
          </p>
        </div>
      )}
    </div>
  );
}
