import Link from "next/link";
import {
  createUserAction,
  deleteUserAction,
  resetPasswordAction,
  toggleUserAction,
  updateUserAction,
} from "@/lib/actions";
import { requireStaff } from "@/lib/auth";
import { branchScope } from "@/lib/branch-scope";
import { listBranches, listSectors, listTeams, listUsers } from "@/lib/queries";
import {
  RoleTag,
  Card,
  ListHeader,
  PageHeader,
  buttonPrimary,
  inputClass,
  labelClass,
} from "@/components/ui";
import { Icon } from "@/components/icons";
import { ModalCancel, ModalForm } from "@/components/modal-form";
import { ConfirmAction } from "@/components/confirm-action";
import { PhotoField } from "@/components/photo-field";
import { PasswordField } from "@/components/password-field";
import { UserBranchFields } from "@/components/user-branch-fields";
import { EntityPhoto } from "@/components/images";
import { ColumnPicker, FilterField, ListToolbar } from "@/components/list-toolbar";
import {
  ROLE_LABELS,
  formatDateTime,
  type BranchRow,
  type Role,
  type SectorRow,
  type TeamRow,
  type UserRow,
} from "@/lib/types";

const errors: Record<string, string> = {
  dados:
    "Preencha nome, usuário (3 a 32 caracteres: letras, números, ponto, hífen ou sublinhado), e-mail válido e senha com pelo menos 6 caracteres.",
  duplicado: "Já existe um usuário com esse login ou e-mail.",
  proprio: "Você não pode desativar, excluir nem remover o próprio acesso de administrador.",
  senha: "A nova senha precisa ter pelo menos 6 caracteres e deve ser igual nos dois campos.",
  com_historico:
    "Este usuário já possui chamados ou interações registradas e não pode ser excluído. Desative o acesso para bloquear o login.",
  ultimo_admin: "É preciso manter pelo menos um administrador ativo no sistema.",
  primario:
    "O administrador primário acompanha o sistema: nome, usuário de acesso e papel não podem ser alterados.",
  setor: "Cadastre pelo menos um setor em Administração → Cadastros → Setores para vincular aos usuários.",
  permissao:
    "Você só pode gerenciar usuários da sua filial e não pode criar administradores nem usar outra filial.",
};

function UserFields({
  user,
  teams,
  sectors,
  branches,
  roles,
  defaultBranchId,
  password = false,
  primary = false,
}: {
  user?: UserRow;
  teams: TeamRow[];
  sectors: SectorRow[];
  branches: BranchRow[];
  /** Papéis que o usuário atual pode atribuir (técnico não cria administradores). */
  roles: Array<[Role, string]>;
  /** Filial já selecionada na abertura do formulário. */
  defaultBranchId?: string;
  password?: boolean;
  /** Conta primária: nome, login e papel são fixos. */
  primary?: boolean;
}) {
  return (
    <>
      <PhotoField
        id={`photo-${user?.id ?? "novo"}`}
        currentPath={user?.photo_path}
        alt={user?.name ?? "Foto do usuário"}
        label="Foto do usuário"
        rounded
      />
      <div>
        <label className={labelClass} htmlFor={`name-${user?.id ?? "novo"}`}>
          Nome
        </label>
        <input
          id={`name-${user?.id ?? "novo"}`}
          name="name"
          required
          disabled={primary}
          defaultValue={user?.name}
          className={`${inputClass} ${primary ? "cursor-not-allowed bg-slate-100 text-slate-500" : ""}`}
        />
        {primary ? (
          <p className="mt-1 text-xs text-slate-500">
            Nome fixo: esta é a conta primária que acompanha o sistema.
          </p>
        ) : null}
      </div>
      <div>
        <label className={labelClass} htmlFor={`login-${user?.id ?? "novo"}`}>
          Usuário de acesso
        </label>
        <input
          id={`login-${user?.id ?? "novo"}`}
          name="login"
          required
          minLength={3}
          maxLength={32}
          autoCapitalize="none"
          spellCheck={false}
          disabled={primary}
          defaultValue={user?.login}
          placeholder="joao.silva"
          className={`${inputClass} font-mono ${
            primary ? "cursor-not-allowed bg-slate-100 text-slate-500" : ""
          }`}
        />
        <p className="mt-1 text-xs text-slate-500">
          {primary
            ? "Usuário de acesso fixo da conta primária."
            : "É o que a pessoa digita para entrar."}
        </p>
      </div>
      <div>
        <label className={labelClass} htmlFor={`email-${user?.id ?? "novo"}`}>
          E-mail
        </label>
        <input
          id={`email-${user?.id ?? "novo"}`}
          name="email"
          type="email"
          required
          defaultValue={user?.email}
          className={inputClass}
        />
      </div>
      <div>
        <label className={labelClass} htmlFor={`sector-${user?.id ?? "novo"}`}>
          Setor
        </label>
        <select
          id={`sector-${user?.id ?? "novo"}`}
          name="sector_id"
          defaultValue={user?.sector_id ? String(user.sector_id) : ""}
          className={inputClass}
        >
          <option value="">Sem setor</option>
          {sectors.map((sector) => (
            <option key={sector.id} value={sector.id}>
              {sector.name}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-slate-500">
          Usado para preencher o setor dos chamados abertos por esta pessoa.
        </p>
      </div>
      <UserBranchFields
        id={String(user?.id ?? "novo")}
        branches={branches}
        initialIds={user?.branch_ids ?? []}
        defaultBranchId={defaultBranchId}
      />
      {password ? (
        <PasswordField nameInputId={`name-${user?.id ?? "novo"}`} />
      ) : null}
      <div>
        <label className={labelClass} htmlFor={`role-${user?.id ?? "novo"}`}>
          Papel
        </label>
        <select
          id={`role-${user?.id ?? "novo"}`}
          name="role"
          disabled={primary}
          defaultValue={user?.role ?? "solicitante"}
          className={`${inputClass} ${primary ? "cursor-not-allowed bg-slate-100 text-slate-500" : ""}`}
        >
          {roles.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className={labelClass} htmlFor={`team-${user?.id ?? "novo"}`}>
          Fila principal
        </label>
        <select
          id={`team-${user?.id ?? "novo"}`}
          name="team_id"
          defaultValue={user?.team_id ? String(user.team_id) : ""}
          className={inputClass}
        >
          <option value="">Sem fila</option>
          {teams.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-slate-500">Administradores ficam sempre sem fila.</p>
      </div>
    </>
  );
}

/**
 * Botão único de redefinição de senha: as duas caixas de senha ficam em uma janela
 * própria, aberta por cima do formulário de edição.
 */
function ResetPasswordButton({
  userId,
  name,
  iconOnly = false,
}: {
  userId: number;
  name: string;
  iconOnly?: boolean;
}) {
  return (
    <ModalForm
      label="Redefinir senha"
      title="Redefinir senha"
      description={name}
      icon="admin"
      variant={iconOnly ? "link" : "secondary"}
      iconOnly={iconOnly}
      keepSearch
      triggerClassName={
        iconOnly
          ? "grid h-8 w-8 place-items-center rounded-lg border border-violet-200 bg-violet-50 text-violet-700 shadow-sm transition hover:border-violet-300 hover:bg-violet-100"
          : ""
      }
    >
      <form action={resetPasswordAction} className="space-y-3">
        <input type="hidden" name="user_id" value={userId} />
        <div>
          <label className={labelClass} htmlFor={`password-${userId}`}>
            Nova senha
          </label>
          <input
            id={`password-${userId}`}
            name="password"
            type="password"
            minLength={6}
            required
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass} htmlFor={`password-confirm-${userId}`}>
            Repita a nova senha
          </label>
          <input
            id={`password-confirm-${userId}`}
            name="password_confirm"
            type="password"
            minLength={6}
            required
            className={inputClass}
          />
        </div>
        <p className="text-xs text-slate-500">
          As sessões abertas deste usuário serão encerradas.
        </p>
        <div className="flex justify-end gap-2 pt-1">
          <ModalCancel />
          <button type="submit" className={buttonPrimary}>
            <Icon name="check" className="h-4 w-4" />
            Salvar nova senha
          </button>
        </div>
      </form>
    </ModalForm>
  );
}

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireStaff();
  const params = await searchParams;
  const scope = branchScope(actor);
  const technician = actor.role === "agente";
  // Técnico vê apenas os usuários da própria filial (contas de administrador ficam de fora).
  const allUsers = listUsers().filter(
    (person) =>
      !scope ||
      (person.role !== "admin" &&
        (person.branch_ids ?? []).some((branchId) => scope.includes(branchId))),
  );
  const teams = listTeams();
  // Setores e filiais do formulário seguem o escopo do técnico.
  const sectors = listSectors().filter(
    (sector) => !scope || sector.branch_ids.some((branchId) => scope.includes(branchId)),
  );
  const branches = listBranches().filter((branch) => !scope || scope.includes(branch.id));
  const roleOptions = (Object.entries(ROLE_LABELS) as Array<[Role, string]>).filter(
    ([value]) => !technician || value !== "admin",
  );
  const defaultBranchId = scope && scope.length ? String(scope[0]) : "";
  const canCreate = !technician || Boolean(scope && scope.length);
  const q = typeof params.q === "string" ? params.q.trim().toLowerCase() : "";
  const roleFilter = typeof params.papel === "string" ? params.papel : "";
  const sectorFilter = typeof params.setor === "string" ? params.setor : "";
  const activeFilter = typeof params.status === "string" ? params.status : "";
  const users = allUsers.filter((user) => {
    const matchesQ =
      !q ||
      [user.name, user.login, user.email, user.sector_name]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(q));
    const matchesRole = !roleFilter || user.role === roleFilter;
    const matchesSector =
      !sectorFilter || (sectorFilter === "sem" ? !user.sector_id : user.sector_id === Number(sectorFilter));
    const matchesActive = !activeFilter || String(user.active) === activeFilter;
    return matchesQ && matchesRole && matchesSector && matchesActive;
  });
  const activeFilters = [roleFilter, sectorFilter, activeFilter].filter(Boolean).length;
  const teamName = new Map(teams.map((team) => [team.id, team.name]));

  const error = typeof params.erro === "string" ? errors[params.erro] : undefined;
  /** Lista com os filtros atuais (sem `?editar=`), destino ao fechar o modal. */
  const filteredHref = (extra: Record<string, string | number> = {}) => {
    const next = new URLSearchParams();
    for (const key of ["q", "papel", "setor", "status"]) {
      const value = params[key];
      if (typeof value === "string" && value) next.set(key, value);
    }
    for (const [key, value] of Object.entries(extra)) next.set(key, String(value));
    const query = next.toString();
    return query ? `/usuarios?${query}` : "/usuarios";
  };
  /** Abre a edição do usuário direto pelo login, mantendo os filtros da lista. */
  const editHref = (id: number) => filteredHref({ editar: id });
  const closeHref = filteredHref();
  const editingId = Number(params.editar ?? 0) || null;
  const editing = editingId ? users.find((user) => user.id === editingId) : undefined;

  const newUserForm = (
    <form action={createUserAction} className="space-y-3">
      <UserFields
        teams={teams}
        sectors={sectors}
        branches={branches}
        roles={roleOptions}
        defaultBranchId={defaultBranchId}
        password
      />
      <div className="flex justify-end gap-2 pt-1">
        <ModalCancel />
        <button type="submit" className={buttonPrimary}>
          <Icon name="check" className="h-4 w-4" />
          Criar usuário
        </button>
      </div>
    </form>
  );

  return (
    <div className="list-shell flex min-h-0 flex-col">
      <PageHeader
        title="Usuários"
        subtitle="Técnicos, administradores e solicitantes com acesso ao sistema."
        action={
          canCreate ? (
            <ModalForm
              label="Novo"
              title="Novo usuário"
              description={
                technician
                  ? "O usuário é criado na filial em que você atua e já pode entrar no sistema."
                  : "Técnicos e administradores atuam nos chamados; solicitantes abrem e acompanham os próprios tickets."
              }
              defaultOpen={params.modal === "novo"}
              variant="primary"
            >
              {newUserForm}
            </ModalForm>
          ) : null
        }
      />

      {error ? (
        <div className="alert-inline alert-inline-error">
          {error}
        </div>
      ) : null}

      {technician && !canCreate ? (
        <div className="alert-inline alert-inline-error">
          Você ainda não é técnico responsável por nenhuma filial, então não há usuários para
          mostrar. Peça ao administrador para vincular você em Administração → Cidades e filiais.
        </div>
      ) : null}

      <ListToolbar
        q={typeof params.q === "string" ? params.q : ""}
        placeholder="Buscar por nome, login, e-mail ou setor…"
        activeCount={activeFilters}
        clearHref="/usuarios"
        right={
          <ColumnPicker
            columns={[
              { key: "numero", label: "Nº" },
              { key: "imagem", label: "Imagem" },
              { key: "usuario", label: "Usuário" },
              { key: "login", label: "Login" },
              { key: "email", label: "E-mail" },
              { key: "desde", label: "Desde" },
              { key: "setor", label: "Setor" },
              { key: "filial", label: "Filial" },
              { key: "papel", label: "Papel" },
              { key: "fila", label: "Fila" },
              { key: "status", label: "Status" },
              { key: "acoes", label: "Ações" },
            ]}
          />
        }
      >
        <FilterField label="Papel" htmlFor="u-papel">
          <select id="u-papel" name="papel" defaultValue={roleFilter} className={inputClass}>
            <option value="">Todos</option>
            {(Object.entries(ROLE_LABELS) as Array<[Role, string]>).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </FilterField>
        <FilterField label="Setor" htmlFor="u-setor">
          <select id="u-setor" name="setor" defaultValue={sectorFilter} className={inputClass}>
            <option value="">Todos</option>
            <option value="sem">Sem setor</option>
            {sectors.map((sector) => (
              <option key={sector.id} value={sector.id}>{sector.name}</option>
            ))}
          </select>
        </FilterField>
        <FilterField label="Status" htmlFor="u-status">
          <select id="u-status" name="status" defaultValue={activeFilter} className={inputClass}>
            <option value="">Todos</option>
            <option value="1">Ativos</option>
            <option value="0">Inativos</option>
          </select>
        </FilterField>
      </ListToolbar>

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <ListHeader
          title="Usuários"
          hint="Contas com login, setor, filial e permissões de acesso."
          count={`${users.length} de ${allUsers.length}`}
        />
          <div className="table-scroll table-fill overflow-x-auto">
            <table
              data-columns-table
              className="min-w-full divide-y divide-slate-200/70 text-sm [&_td]:border-r [&_td]:border-slate-100 [&_td:last-child]:border-r-0 [&_th]:border-r [&_th]:border-slate-100 [&_th:last-child]:border-r-0"
            >
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th data-column="numero" data-sort="none" className="w-16 px-3 py-3 text-center">Nº</th>
                  <th data-column="imagem" data-sort="none" className="px-3 py-3">Imagem</th>
                  <th data-column="usuario" className="px-5 py-3">Usuário</th>
                  <th data-column="login" className="px-3 py-3">Login</th>
                  <th data-column="email" className="px-3 py-3">E-mail</th>
                  <th data-column="desde" className="px-3 py-3">Desde</th>
                  <th data-column="setor" className="px-3 py-3">Setor</th>
                  <th data-column="filial" className="px-3 py-3">Filial</th>
                  <th data-column="papel" className="px-3 py-3">Papel</th>
                  <th data-column="fila" className="hidden px-3 py-3 md:table-cell">Fila</th>
                  <th data-column="status" className="px-3 py-3">Status</th>
                  <th data-column="acoes" className="px-5 py-3">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((user) => (
                  <tr
                    key={user.id}
                    data-edit-row
                    className="cursor-pointer align-middle hover:bg-slate-50"
                  >
                    <td
                      data-column="numero"
                      data-row-number
                      className="px-3 py-3 text-center text-xs text-slate-500 tabular-nums"
                    />
                    <td data-column="imagem" className="px-3 py-3">
                      <EntityPhoto path={user.photo_path} alt={user.name} rounded size="md" />
                    </td>
                    <td data-column="usuario" className="px-5 py-3">
                      <p className="min-w-0 truncate font-medium text-slate-800">{user.name}</p>
                    </td>
                    <td data-column="login" className="px-3 py-3">
                      <Link
                        href={editHref(user.id)}
                        title={`Editar ${user.name}`}
                        className="font-mono text-xs text-indigo-600 underline-offset-2 hover:text-indigo-500 hover:underline"
                      >
                        {user.login}
                      </Link>
                    </td>
                    <td data-column="email" className="max-w-[15rem] px-3 py-3 text-xs text-slate-600">
                      <span className="block truncate" title={user.email}>
                        {user.email}
                      </span>
                    </td>
                    <td
                      data-column="desde"
                      className="whitespace-nowrap px-3 py-3 text-xs text-slate-500"
                    >
                      {formatDateTime(user.created_at)}
                    </td>
                    <td data-column="setor" className="px-3 py-3 text-slate-600">{user.sector_name ?? "—"}</td>
                    <td
                      data-column="filial"
                      className="max-w-[13rem] whitespace-normal break-words px-3 py-3 text-slate-600"
                    >
                      {user.branch_names ?? "—"}
                    </td>
                    <td data-column="papel" className="px-3 py-3">
                      <div className="flex flex-row flex-wrap items-center gap-1.5">
                        <RoleTag role={user.role} />
                        {user.is_primary === 1 ? (
                          <span className="inline-flex h-8 items-center justify-center whitespace-nowrap rounded-lg bg-amber-50 px-3 text-xs font-semibold text-amber-700 ring-1 ring-inset ring-amber-200">
                            Primário
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td data-column="fila" className="hidden px-3 py-3 text-slate-600 md:table-cell">
                      {user.team_id ? (teamName.get(user.team_id) ?? "—") : "—"}
                    </td>
                    <td data-column="status" className="px-3 py-3 text-center">
                      <span
                        className={`inline-flex h-7 min-w-24 items-center justify-center whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold ring-1 ring-inset ${
                          user.active
                            ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                            : "bg-slate-100 text-slate-500 ring-slate-200"
                        }`}
                      >
                        {user.active ? "Ativo" : "Inativo"}
                      </span>
                    </td>
                    <td data-column="acoes" className="px-5 py-3">
                      <div className="flex flex-row flex-nowrap items-center gap-1.5">
                        <ModalForm
                          label="Editar"
                          title="Editar usuário"
                          description={user.name}
                          icon="editar"
                          variant="link"
                          iconOnly
                          triggerAttrs={{ "data-edit-trigger": "" }}
                          triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-sky-200 bg-sky-50 text-sky-700 shadow-sm transition hover:border-sky-300 hover:bg-sky-100"
                        >
                          <form action={updateUserAction} className="space-y-3">
                            <input type="hidden" name="user_id" value={user.id} />
                            <UserFields
                              user={user}
                              teams={teams}
                              sectors={sectors}
                              branches={branches}
                              roles={roleOptions}
                              primary={user.is_primary === 1}
                            />
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                              <ResetPasswordButton userId={user.id} name={user.name} />
                              <div className="flex items-center gap-2">
                                <ModalCancel />
                                <button type="submit" className={buttonPrimary}>
                                  <Icon name="check" className="h-4 w-4" />
                                  Salvar
                                </button>
                              </div>
                            </div>
                          </form>
                        </ModalForm>
                        {user.id === actor.id ? null : (
                          <ConfirmAction
                            action={toggleUserAction}
                            fields={{ user_id: user.id, active: user.active ? 1 : 0 }}
                            title={user.active ? "Desativar usuário" : "Reativar usuário"}
                            description={user.name}
                            label={user.active ? "Desativar" : "Reativar"}
                            confirmLabel={user.active ? "Desativar acesso" : "Reativar acesso"}
                            icon={user.active ? "fechar" : "check"}
                            tone={user.active ? "danger" : "primary"}
                            iconOnly
                            triggerClassName={
                              user.active
                                ? "grid h-8 w-8 place-items-center rounded-lg border border-amber-200 bg-amber-50 text-amber-700 shadow-sm transition hover:border-amber-300 hover:bg-amber-100"
                                : "grid h-8 w-8 place-items-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-100"
                            }
                            warning={
                              user.active
                                ? "O acesso será bloqueado e as sessões abertas serão encerradas. O histórico do usuário é preservado."
                                : "O usuário voltará a conseguir entrar no sistema com o mesmo login."
                            }
                          />
                        )}
                        <ResetPasswordButton userId={user.id} name={user.name} iconOnly />
                        {user.id === actor.id ? null : (
                          <ConfirmAction
                            action={deleteUserAction}
                            fields={{ user_id: user.id }}
                            title="Excluir usuário"
                            description={user.name}
                            warning="Ação definitiva. Usuários com chamados ou interações não podem ser excluídos."
                            iconOnly
                            triggerClassName="grid h-8 w-8 place-items-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 shadow-sm transition hover:border-rose-300 hover:bg-rose-100"
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

      {editing ? (
        <ModalForm
          key={editing.id}
          label="Editar usuário"
          title="Editar usuário"
          description={editing.name}
          defaultOpen
          hideTrigger
          closeHref={closeHref}
        >
          <form action={updateUserAction} className="space-y-3">
            <input type="hidden" name="user_id" value={editing.id} />
            <UserFields
              user={editing}
              teams={teams}
              sectors={sectors}
              branches={branches}
              roles={roleOptions}
              primary={editing.is_primary === 1}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <ResetPasswordButton userId={editing.id} name={editing.name} />
              <div className="flex items-center gap-2">
                <ModalCancel />
                <button type="submit" className={buttonPrimary}>
                  <Icon name="check" className="h-4 w-4" />
                  Salvar
                </button>
              </div>
            </div>
          </form>
        </ModalForm>
      ) : null}
    </div>
  );
}
