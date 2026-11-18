import { createTicketAction } from "@/lib/actions";
import {
  listActiveRequesters,
  listCategories,
  listChannels,
  listEquipment,
  listEquipmentByUser,
  listFormFields,
  listPriorities,
  listSectors,
  listTeams,
} from "@/lib/queries";
import { triageEngineLabel } from "@/lib/ticket-intake";
import { Icon } from "@/components/icons";
import { ScreenRecorder } from "@/components/screen-recorder";
import { AutoSubjectPreview } from "@/components/auto-subject-preview";
import { buttonPrimary, inputClass, labelClass } from "@/components/ui";
import type { FormFieldRow, UserRow } from "@/lib/types";

const helpClass = "mt-1 text-xs text-slate-500";

/**
 * Formulário de abertura de chamado, usado na página e no modal da lista.
 *
 * O solicitante digita apenas o relato: o título e o enquadramento (categoria,
 * criticidade/prioridade, fila e equipamento) são gerados pela triagem do texto.
 * Todos esses campos continuam disponíveis em “Ajustar manualmente”.
 */
export function TicketCreateForm({ user }: { user: UserRow }) {
  const staff = user.role !== "solicitante";
  const categories = listCategories();
  const priorities = listPriorities();
  const channels = listChannels();
  const sectors = listSectors();
  const teams = staff ? listTeams() : [];
  const requesters = staff ? listActiveRequesters() : [];
  const equipment = staff ? listEquipment() : listEquipmentByUser(user.id);
  const fields = listFormFields(false);
  // Setor vem do cadastro do solicitante; a equipe de TI pode escolher outro.
  const defaultSectorId = (staff ? requesters[0]?.sector_id : user.sector_id) ?? user.sector_id;

  const descriptionField = fields.find((field) => field.field_key === "description");
  const subjectField = fields.find((field) => field.field_key === "subject");
  const systemFields = fields.filter(
    (field) =>
      field.system && field.field_key !== "description" && field.field_key !== "subject",
  );
  const customFields = fields.filter((field) => !field.system);
  const engineLabel = triageEngineLabel();

  function renderSystemField(field: FormFieldRow) {
    const wrapper = field.width === "full" ? "sm:col-span-2" : "";

    switch (field.field_key) {
      case "category_id":
        return (
          <div key={field.field_key} className={wrapper}>
            <label className={labelClass} htmlFor="category_id">
              {field.label}
            </label>
            <select id="category_id" name="category_id" className={inputClass} defaultValue="">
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
            <select id="priority" name="priority" defaultValue="" className={inputClass}>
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
        if (!staff || !requesters.length) return null;
        return (
          <div key={field.field_key} className={wrapper}>
            <label className={labelClass} htmlFor="requester_id">
              {field.label}
            </label>
            <select
              id="requester_id"
              name="requester_id"
              defaultValue={String(requesters[0]?.id ?? "")}
              className={inputClass}
            >
              {requesters.map((requester) => (
                <option key={requester.id} value={requester.id}>
                  {requester.name}
                </option>
              ))}
            </select>
          </div>
        );

      case "team_id":
        if (!staff) return <input key={field.field_key} type="hidden" name="team_id" value="" />;
        return (
          <div key={field.field_key} className={wrapper}>
            <label className={labelClass} htmlFor="team_id">
              {field.label}
            </label>
            <select id="team_id" name="team_id" defaultValue="" className={inputClass}>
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
            <input key={field.field_key} type="hidden" name="channel" value={channels[0]?.slug ?? "portal"} />
          );
        }
        return (
          <div key={field.field_key} className={wrapper}>
            <label className={labelClass} htmlFor="channel">
              {field.label}
            </label>
            <select id="channel" name="channel" className={inputClass}>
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
                defaultValue={defaultSectorId ? String(defaultSectorId) : ""}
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
                ? "Preenchido pelo setor do solicitante; ajuste se necessário."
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
              defaultValue=""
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
                ? "Nenhum equipamento disponível para vincular. Um administrador pode cadastrar em Administração → Equipamentos."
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
          className={`${inputClass} resize-y`}
        />
      );
    } else if (field.field_type === "select") {
      control = (
        <select
          id={field.field_key}
          name={field.field_key}
          required={field.required === 1}
          defaultValue=""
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
      <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 px-3 py-2 text-xs text-indigo-900">
        <span className="font-semibold">Triagem automática:</span> {engineLabel}. Escreva o
        relato e deixe os campos em “Automático” para aceitar a sugestão.
      </div>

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
            placeholder="Conte com suas palavras o que aconteceu, desde quando, qual equipamento ou sistema e o que já tentou."
            className={`${inputClass} resize-y`}
          />
          <p className={helpClass}>
            Digite apenas o relato. O sistema gera o título e enquadra categoria, criticidade,
            prioridade, fila e equipamento.
          </p>
        </div>
      ) : null}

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
            placeholder="Gerado automaticamente a partir do relato"
            className={inputClass}
          />
          <AutoSubjectPreview />
        </div>
      ) : null}

      {systemFields.length ? (
        <details className="rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3">
          <summary className="cursor-pointer text-sm font-semibold text-slate-700">
            Ajustar enquadramento manualmente (opcional)
          </summary>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {systemFields.map((field) => renderSystemField(field))}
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
          className={`${inputClass} file:mr-3 file:rounded-md file:border-0 file:bg-indigo-50 file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-indigo-700`}
        />
        <p className={helpClass}>
          Anexe um print, PDF ou vídeo curto. Cada arquivo pode ter até 25 MB.
        </p>
        <ScreenRecorder inputId="attachments" />
      </div>
      <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
        <button type="submit" className={buttonPrimary}>
          <Icon name="check" className="h-4 w-4" />
          Novo chamado
        </button>
      </div>
    </form>
  );
}
