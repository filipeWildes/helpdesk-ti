import { createTicketAction } from "@/lib/actions";
import {
  listActiveRequesters,
  listBranches,
  listCategories,
  listChannels,
  listEquipment,
  listEquipmentByUser,
  listFormFields,
  listPriorities,
  listSectors,
  listTeams,
} from "@/lib/queries";
import { triageEngineEnabled, triageEngineLabel, type TicketIntake } from "@/lib/ticket-intake";
import { triagePriorityLabel } from "@/lib/triage";
import { branchScope } from "@/lib/branch-scope";
import { Icon } from "@/components/icons";
import { ModalCancel } from "@/components/modal-form";
import { ScreenRecorder } from "@/components/screen-recorder";
import { AutoSubjectPreview } from "@/components/auto-subject-preview";
import { UserPicker } from "@/components/user-picker";
import { buttonPrimary, inputClass, labelClass } from "@/components/ui";
import type { FormFieldRow, UserRow } from "@/lib/types";
import type { TicketDraftPayload } from "@/lib/ticket-drafts";

const helpClass = "mt-1 text-xs text-slate-500";

/**
 * Chamado preparado a partir de uma entrada de e-mail/Teams: a análise da IA já
 * foi feita no clique em “Gerar chamado” e abre o formulário preenchido.
 */
export interface TicketPrefill {
  itemId: number;
  subject: string;
  description: string;
  categoryId: number | null;
  priority: string;
  teamId: number | null;
  equipmentId: number | null;
  channel: string;
  requesterId: number;
  requesterName: string;
  branchId: number | null;
  /** Origem da entrada, mostrada no modal e gravada no histórico do chamado. */
  note: string;
  /** Remetente encontrado no cadastro, mesmo inativo: entra nas opções do seletor. */
  requesterOption?: { id: number; name: string; login?: string | null; detail?: string | null };
  analysis: { engine: string; intake: TicketIntake };
}

/**
 * Formulário de abertura de chamado, usado na página e no modal da lista.
 *
 * O solicitante digita apenas o relato: o título e o enquadramento (categoria,
 * criticidade/prioridade, fila e equipamento) são gerados pela triagem do texto.
 * Todos esses campos continuam disponíveis em “Ajustar manualmente”.
 */
export function TicketCreateForm({
  user,
  draft,
  prefill,
  returnTo,
  returnPath,
}: {
  user: UserRow;
  /** Tela de origem (ex.: rascunhos): o fluxo volta para ela ao concluir. */
  returnTo?: string;
  /** Página onde o modal foi aberto: o fluxo volta para ela ao concluir. */
  returnPath?: string;
  /** Rascunho reaberto após cancelar a confirmação: os campos voltam preenchidos. */
  draft?: { id: number; payload: TicketDraftPayload };
  /** Entrada de e-mail/Teams já analisada pela IA: o formulário abre preenchido. */
  prefill?: TicketPrefill;
}) {
  const prefilledPayload: TicketDraftPayload | undefined = prefill
    ? {
        subject: prefill.subject,
        description: prefill.description,
        priority: prefill.priority,
        channel: prefill.channel,
        requesterId: prefill.requesterId,
        requesterName: prefill.requesterName,
        teamId: prefill.teamId,
        teamName: prefill.analysis.intake.teamName,
        categoryId: prefill.categoryId,
        categoryName: prefill.analysis.intake.categoryName,
        equipmentId: prefill.equipmentId,
        equipmentName: prefill.analysis.intake.equipmentName,
        sectorId: null,
        sectorName: "",
        branchId: prefill.branchId,
        branchName: prefill.analysis.intake.branchName,
        createdDetail: prefill.note,
        customValues: [],
      }
    : undefined;
  const initial = draft?.payload ?? prefilledPayload;
  const staff = user.role !== "solicitante";
  const categories = listCategories();
  const priorities = listPriorities();
  const channels = listChannels();
  // Chamado aberto no próprio sistema (site) entra sempre pelo canal do portal,
  // independente da ordem em que os canais foram cadastrados.
  const portalChannel =
    channels.find(
      (option) => option.slug === "portal" || /portal|site|web/i.test(option.name),
    ) ?? channels[0];
  const sectors = listSectors();
  const teams = staff ? listTeams() : [];
  const requesters = staff ? listActiveRequesters() : [];
  // Quem abre o chamado é o solicitante padrão. Técnicos e administradores não
  // aparecem em `listActiveRequesters`, então o próprio usuário entra na lista.
  const requesterOptions =
    staff && !requesters.some((requester) => requester.id === user.id)
      ? [user, ...requesters]
      : requesters;
  // A busca do seletor cobre nome e login; o setor (ou o papel) vai ao lado.
  const requesterPickerOptions = requesterOptions.map((requester) => ({
    id: requester.id,
    name: requester.name,
    login: requester.login,
    detail: requester.sector_name,
  }));
  // Remetente do cadastro que não está na lista de ativos continua escolhível:
  // o chamado nasce do e-mail dele, e o técnico pode ajustar o solicitante.
  if (
    prefill?.requesterOption &&
    !requesterPickerOptions.some((option) => option.id === prefill.requesterOption?.id)
  ) {
    requesterPickerOptions.push({
      id: prefill.requesterOption.id,
      name: prefill.requesterOption.name,
      login: prefill.requesterOption.login ?? "",
      detail: prefill.requesterOption.detail ?? null,
    });
  }
  // A filial do chamado é a do usuário que o abriu; a escolha manual continua
  // disponível e limitada às filiais em que o técnico atua.
  const branches = listBranches();
  const defaultBranchId =
    initial?.branchId != null
      ? String(initial.branchId)
      : user.branch_id != null
        ? String(user.branch_id)
        : "";
  // Técnico vincula apenas equipamentos das filiais pelas quais responde.
  const scope = branchScope(user);
  // Técnico só aponta filiais pelas quais responde.
  const allowedBranches = branches.filter((branch) => !scope || scope.includes(branch.id));
  const equipment = staff
    ? listEquipment(scope ? { branchIds: scope } : undefined)
    : listEquipmentByUser(user.id);
  const fields = listFormFields(false);
  // Setor vem do cadastro de quem abriu; a equipe de TI começa com o campo em
  // branco e escolhe o setor quando quiser.
  const defaultSectorId = initial?.sectorId ?? (staff ? null : user.sector_id);

  const descriptionField = fields.find((field) => field.field_key === "description");
  const subjectField = fields.find((field) => field.field_key === "subject");
  const systemFields = fields.filter(
    (field) =>
      field.system && field.field_key !== "description" && field.field_key !== "subject",
  );
  const customFields = fields.filter((field) => !field.system);
  const engineLabel = triageEngineLabel();
  // A revisão do texto só faz sentido quando a IA está ativa no sistema.
  const aiEnabled = triageEngineEnabled();

  function renderSystemField(field: FormFieldRow) {
    const wrapper = field.width === "full" ? "sm:col-span-2" : "";

    switch (field.field_key) {
      case "category_id":
        return (
          <div key={field.field_key} className={wrapper}>
            <label className={labelClass} htmlFor="category_id">
              {field.label}
            </label>
            <select
              id="category_id"
              name="category_id"
              className={inputClass}
              defaultValue={initial?.categoryId != null ? String(initial.categoryId) : ""}
            >
              <option value="">Automático pela triagem</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
            <p className={helpClass}>A categoria também pode vir da fila e do texto do chamado.</p>
          </div>
        );

      case "priority":
        return (
          <div key={field.field_key} className={wrapper}>
            <label className={labelClass} htmlFor="priority">
              {field.label}
            </label>
            <select
              id="priority"
              name="priority"
              defaultValue={initial?.priority ?? ""}
              className={inputClass}
            >
              <option value="">Automático pela triagem</option>
              {priorities.map((priority) => (
                <option key={priority.id} value={priority.slug}>
                  {priority.name}
                </option>
              ))}
            </select>
            <p className={helpClass}>
              A criticidade detectada no relato define a prioridade e o fator de SLA.
            </p>
          </div>
        );

      case "requester_id":
        if (!staff || !requesterOptions.length) return null;
        return (
          <div key={field.field_key} className={wrapper}>
            <UserPicker
              name="requester_id"
              label={field.label}
              hint="Digite o nome ou o login e escolha o solicitante."
              options={requesterPickerOptions}
              defaultValue={initial?.requesterId ?? user.id}
            />
          </div>
        );

      case "team_id":
        if (!staff) return <input key={field.field_key} type="hidden" name="team_id" value="" />;
        return (
          <div key={field.field_key} className={wrapper}>
            <label className={labelClass} htmlFor="team_id">
              {field.label}
            </label>
            <select
              id="team_id"
              name="team_id"
              defaultValue={initial?.teamId != null ? String(initial.teamId) : ""}
              className={inputClass}
            >
              <option value="">Automático pela triagem</option>
              <option value="0">Sem fila</option>
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </select>
            <p className={helpClass}>A fila define o SLA aplicado ao chamado.</p>
          </div>
        );

      case "channel":
        if (!staff) {
          return (
            <input
              key={field.field_key}
              type="hidden"
              name="channel"
              value={portalChannel?.slug ?? "portal"}
            />
          );
        }
        return (
          <div key={field.field_key} className={wrapper}>
            <label className={labelClass} htmlFor="channel">
              {field.label}
            </label>
            <select
              id="channel"
              name="channel"
              defaultValue={initial?.channel ?? portalChannel?.slug ?? ""}
              className={inputClass}
            >
              {channels.map((channel) => (
                <option key={channel.id} value={channel.slug}>
                  {channel.name}
                </option>
              ))}
            </select>
          </div>
        );

      case "sector_id":
        return (
          <div key={field.field_key} className={wrapper}>
            <label className={labelClass} htmlFor={staff ? "sector_id" : undefined}>
              {field.label}
            </label>
            {staff ? (
              <select
                id="sector_id"
                name="sector_id"
                defaultValue={
                  initial?.sectorId != null
                    ? String(initial.sectorId)
                    : defaultSectorId
                      ? String(defaultSectorId)
                      : ""
                }
                className={inputClass}
              >
                <option value="">Não informado</option>
                {sectors.map((sector) => (
                  <option key={sector.id} value={sector.id}>
                    {sector.name}
                  </option>
                ))}
              </select>
            ) : (
              <p className={`${inputClass} bg-slate-50 text-slate-700`}>
                {user.sector_name ?? "Não informado"}
              </p>
            )}
            <p className={helpClass}>
              {staff
                ? "Em branco por padrão para a equipe; escolha um setor se necessário."
                : "Definido automaticamente pelo seu cadastro de usuário."}
            </p>
          </div>
        );

      case "equipment_id":
        return (
          <div key={field.field_key} className={wrapper}>
            <label className={labelClass} htmlFor="equipment_id">
              {field.label}
            </label>
            <select
              id="equipment_id"
              name="equipment_id"
              defaultValue={initial?.equipmentId != null ? String(initial.equipmentId) : ""}
              className={inputClass}
              disabled={equipment.length === 0}
            >
              <option value="">Automático pela triagem</option>
              <option value="0">Sem equipamento</option>
              {equipment.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                  {item.asset_tag ? ` · ${item.asset_tag}` : ""}
                  {staff && item.user_name ? ` — ${item.user_name}` : ""}
                </option>
              ))}
            </select>
            <p className={helpClass}>
              {equipment.length === 0
                ? "Nenhum equipamento disponível para vincular. A equipe de TI pode cadastrar em Equipamentos."
                : "O sistema vincula o equipamento citado no relato quando encontrar um equivalente."}
            </p>
          </div>
        );

      default:
        return null;
    }
  }

  function renderCustomField(field: FormFieldRow) {
    const wrapper = field.width === "full" ? "sm:col-span-2" : "";
    const placeholder = field.placeholder || undefined;

    let control = null;
    if (field.field_type === "textarea") {
      control = (
        <textarea
          id={field.field_key}
          name={field.field_key}
          rows={4}
          required={field.required === 1}
          placeholder={placeholder}
          defaultValue={initial?.customValues.find((item) => item.fieldId === field.id)?.value ?? ""}
          className={`${inputClass} resize-y`}
        />
      );
    } else if (field.field_type === "select") {
      control = (
        <select
          id={field.field_key}
          name={field.field_key}
          required={field.required === 1}
          defaultValue={initial?.customValues.find((item) => item.fieldId === field.id)?.value ?? ""}
          className={inputClass}
        >
          <option value="">Selecione…</option>
          {field.options
            .split("\n")
            .map((option) => option.trim())
            .filter(Boolean)
            .map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
        </select>
      );
    } else {
      control = (
        <input
          id={field.field_key}
          name={field.field_key}
          type={field.field_type === "number" ? "number" : field.field_type === "date" ? "date" : "text"}
          required={field.required === 1}
          placeholder={placeholder}
          defaultValue={initial?.customValues.find((item) => item.fieldId === field.id)?.value ?? ""}
          className={inputClass}
        />
      );
    }

    return (
      <div key={field.field_key} className={wrapper}>
        <label className={labelClass} htmlFor={field.field_key}>
          {field.label}
        </label>
        {control}
      </div>
    );
  }

  return (
    <form action={createTicketAction} className="space-y-4">
      {draft ? <input type="hidden" name="draft_id" value={draft.id} /> : null}
      {returnTo ? <input type="hidden" name="return_to" value={returnTo} /> : null}
      {returnPath ? <input type="hidden" name="return_path" value={returnPath} /> : null}
      {prefill ? (
        <>
          <input
            type="hidden"
            name="intake_analysis"
            value={JSON.stringify(prefill.analysis.intake)}
          />
          <input type="hidden" name="intake_note" value={prefill.note} />
          <input type="hidden" name="intake_item" value={prefill.itemId} />
        </>
      ) : draft?.payload.intakeItemId ? (
        <>
          {/* Rascunho gerado por “Gerar chamado”: a edição mantém o vínculo com a entrada. */}
          <input type="hidden" name="intake_note" value={draft.payload.createdDetail} />
          <input type="hidden" name="intake_item" value={draft.payload.intakeItemId} />
        </>
      ) : null}

      {prefill ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-700">
          <p className="text-sm font-semibold text-slate-900">
            Análise da I.A.{" "}
            <span className="font-normal text-slate-500">· {prefill.analysis.engine}</span>
          </p>
          <p className="mt-1">{prefill.note}</p>
          <dl className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2">
            <div className="flex gap-1">
              <dt className="text-slate-500">Categoria:</dt>
              <dd className="font-medium text-slate-800">
                {prefill.analysis.intake.categoryName || "Não classificada"}
              </dd>
            </div>
            <div className="flex gap-1">
              <dt className="text-slate-500">Criticidade:</dt>
              <dd className="font-medium text-slate-800">
                {triagePriorityLabel(prefill.analysis.intake.criticality)}
              </dd>
            </div>
            <div className="flex gap-1">
              <dt className="text-slate-500">Prioridade:</dt>
              <dd className="font-medium text-slate-800">
                {prefill.analysis.intake.priorityName || "—"}
              </dd>
            </div>
            <div className="flex gap-1">
              <dt className="text-slate-500">Fila:</dt>
              <dd className="font-medium text-slate-800">
                {prefill.analysis.intake.teamName || "Sem fila"}
              </dd>
            </div>
            <div className="flex gap-1">
              <dt className="text-slate-500">Equipamento:</dt>
              <dd className="font-medium text-slate-800">
                {prefill.analysis.intake.equipmentName || "Não identificado"}
              </dd>
            </div>
            <div className="flex gap-1">
              <dt className="text-slate-500">Filial:</dt>
              <dd className="font-medium text-slate-800">
                {prefill.analysis.intake.branchName || "A do solicitante"}
              </dd>
            </div>
          </dl>
          {prefill.analysis.intake.reasons.length ? (
            <ul className="mt-2 list-disc space-y-0.5 pl-4 text-slate-600">
              {prefill.analysis.intake.reasons.slice(0, 3).map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          ) : null}
          {!prefill.analysis.intake.create ? (
            <p className="mt-2 font-medium text-amber-700">
              A IA não reconheceu um pedido de suporte nesta mensagem. Confira o relato antes de
              abrir o chamado.
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 px-3 py-2 text-xs text-indigo-900">
        <span className="font-semibold">Triagem automática:</span> {engineLabel}. Escreva o
        relato e deixe os campos em “Automático” para aceitar a sugestão.
      </div>

      {subjectField ? (
        <div>
          <label className={labelClass} htmlFor="subject">
            {subjectField.label || "Título"}{" "}
            <span className="font-normal text-slate-400">(opcional)</span>
          </label>
          <input
            id="subject"
            name="subject"
            maxLength={120}
            defaultValue={initial?.subject ?? ""}
            placeholder="Gerado automaticamente a partir do relato"
            className={inputClass}
          />
          <AutoSubjectPreview />
        </div>
      ) : null}

      {descriptionField ? (
        <div>
          <label className={labelClass} htmlFor="description">
            {descriptionField.label || "Descreva o chamado"}
          </label>
          <textarea
            id="description"
            name="description"
            required
            minLength={10}
            rows={7}
            autoFocus
            defaultValue={initial?.description ?? ""}
            placeholder="Conte com suas palavras o que aconteceu, desde quando, qual equipamento ou sistema e o que já tentou."
            className={`${inputClass} resize-y`}
          />
          <p className={helpClass}>
            Digite apenas o relato. O sistema gera o título e enquadra categoria, criticidade,
            prioridade, fila e equipamento.
          </p>
          {aiEnabled ? (
            <label className="mt-2 flex items-start gap-2.5 rounded-lg border border-indigo-100 bg-indigo-50/60 px-3 py-2.5 text-xs text-indigo-900">
              <input
                type="checkbox"
                name="revise_with_ai"
                value="1"
                defaultChecked={initial?.aiRevised ?? false}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>
                <span className="font-semibold">Deixar a IA revisar este texto</span>
                <span className="block text-indigo-800">
                  Corrige ortografia, gramática e clareza sem mudar os fatos. A versão revisada
                  aparece na confirmação para você conferir antes de enviar.
                </span>
              </span>
            </label>
          ) : null}
        </div>
      ) : null}

      {systemFields.length || allowedBranches.length ? (
        <details className="rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3">
          <summary className="cursor-pointer text-sm font-semibold text-slate-700">
            Ajustar enquadramento manualmente (opcional)
          </summary>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {systemFields.map((field) => renderSystemField(field))}
            {allowedBranches.length ? (
              <div>
                <label className={labelClass} htmlFor="branch_id">
                  Filial
                </label>
                <select
                  id="branch_id"
                  name="branch_id"
                  defaultValue={defaultBranchId}
                  className={inputClass}
                >
                  <option value="">Automático pela triagem</option>
                  {allowedBranches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.city_name} · {branch.name}
                    </option>
                  ))}
                </select>
                <p className={helpClass}>
                  Vale a filial de quem abriu o chamado; a escolha manual acima tem
                  prioridade. O chamado é atribuído ao técnico responsável por ela.
                </p>
              </div>
            ) : null}
          </div>
        </details>
      ) : null}

      {customFields.length ? (
        <div>
          <p className="mb-2 text-sm font-semibold text-slate-700">Informações complementares</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {customFields.map((field) => renderCustomField(field))}
          </div>
        </div>
      ) : null}

      <div className="border-t border-slate-200 pt-4">
        <label className={labelClass} htmlFor="attachments">
          Print, documento ou vídeo (opcional)
        </label>
        <input
          id="attachments"
          name="attachments"
          type="file"
          multiple
          accept="image/*,application/pdf,video/*"
          className={`${inputClass} file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-indigo-50 file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-indigo-700 file:transition hover:file:bg-indigo-100 hover:file:text-indigo-800`}
        />
        <p className={helpClass}>
          Anexe um print, PDF ou vídeo curto. Cada arquivo pode ter até 25 MB.
          {draft ? " Os anexos já enviados são mantidos se você não escolher novos." : ""}
        </p>
        <ScreenRecorder inputId="attachments" />
      </div>
      <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
        <ModalCancel />
        <button type="submit" className={buttonPrimary}>
          <Icon name="check" className="h-4 w-4" />
          {draft ? "Salvar" : "Novo chamado"}
        </button>
      </div>
    </form>
  );
}
