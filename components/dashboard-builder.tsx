"use client";

/**
 * Painel 2: criador de dashboard. Cada usuário monta os próprios quadros
 * escolhendo o tipo (indicador, medidor, faixa, ranking, gráficos, tabela), a
 * informação do sistema e a posição/largura no painel.
 */

import { useMemo, useState } from "react";
import {
  DASHBOARD_BLOCK_SPANS,
  blockKindLabel,
  dashboardBlockKindsForRole,
  dashboardMetricsForRole,
  metricAcceptsKind,
  shapeLabel,
  spanLabel,
  type DashboardBlockKind,
  type DashboardBlockSpan,
} from "@/lib/dashboard-blocks";
import {
  createDashboardBlockAction,
  deleteDashboardBlockAction,
  moveDashboardBlockAction,
  updateDashboardBlockAction,
} from "@/lib/controllers/dashboard-blocks";
import type { DashboardBlockView, DashboardMetricValue } from "@/lib/models/dashboard-blocks";
import type { Role } from "@/lib/types";
import { Card, EmptyState, PageHeader, buttonPrimary, inputClass, labelClass } from "./ui";
import { Icon } from "./icons";
import { ModalCancel, ModalForm } from "./modal-form";
import { ConfirmAction } from "./confirm-action";

function spanClass(span: DashboardBlockSpan): string {
  if (span === 3) return "md:col-span-2 xl:col-span-3";
  if (span === 2) return "md:col-span-2";
  return "";
}

function formatMetric(value: number, unit: string): string {
  const number = value.toLocaleString("pt-BR");
  return unit === "%" ? `${number}%` : `${number} ${unit}`;
}

/* ------------------------------------------------------------------ *
 * Conteúdo dos quadros
 * ------------------------------------------------------------------ */

function Indicator({ value, unit, description }: { value: number; unit: string; description: string }) {
  return (
    <div>
      <p className="text-3xl font-semibold tabular-nums tracking-tight text-slate-900">
        {formatMetric(value, unit)}
      </p>
      <p className="mt-1 text-xs leading-relaxed text-slate-500">{description}</p>
    </div>
  );
}

function Gauge({ value }: { value: number }) {
  const percent = Math.max(0, Math.min(100, value));
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="relative grid h-32 place-items-center">
      <svg viewBox="0 0 100 100" className="h-32 w-32 -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="10" />
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="#6366f1"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${(percent / 100) * circumference} ${circumference}`}
        />
      </svg>
      <span className="absolute text-2xl font-semibold tabular-nums text-slate-900">{percent}%</span>
    </div>
  );
}

function Progress({
  value,
  unit,
  target,
  shape,
}: {
  value: number;
  unit: string;
  target: number;
  shape: "numero" | "percentual" | "lista" | "serie" | "tabela";
}) {
  const goal = target > 0 ? target : shape === "percentual" ? 100 : 0;
  const percent = goal > 0 ? Math.min(100, Math.round((value / goal) * 100)) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-2xl font-semibold tabular-nums text-slate-900">
          {formatMetric(value, unit)}
        </span>
        {goal > 0 ? (
          <span className="text-xs text-slate-500">meta {formatMetric(goal, unit)}</span>
        ) : null}
      </div>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full ${
            percent >= 100 ? "bg-emerald-500" : percent >= 60 ? "bg-indigo-500" : "bg-amber-500"
          }`}
          style={{ width: `${goal > 0 ? Math.max(3, percent) : 0}%` }}
        />
      </div>
      <p className="mt-1.5 text-xs text-slate-500">
        {goal > 0 ? `${percent}% da meta` : "Defina uma meta no quadro para acompanhar o progresso."}
      </p>
    </div>
  );
}

function Ranking({ items, unit }: { items: Array<{ label: string; value: number }>; unit: string }) {
  if (!items.length) return <p className="text-sm text-slate-500">Sem dados no período.</p>;
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <div className="space-y-2">
      {items.map((item) => (
        <div key={item.label}>
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="truncate font-medium text-slate-700" title={item.label}>
              {item.label}
            </span>
            <span className="shrink-0 tabular-nums text-slate-500">
              {formatMetric(item.value, unit)}
            </span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-indigo-500"
              style={{ width: `${Math.max(4, (item.value / max) * 100)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function Bars({ points }: { points: Array<{ label: string; value: number }> }) {
  const shown = points.slice(0, 10);
  if (!shown.length) return <p className="text-sm text-slate-500">Sem dados no período.</p>;
  const max = Math.max(1, ...shown.map((point) => point.value));
  return (
    <div className="flex h-40 items-end gap-1.5">
      {shown.map((point) => (
        <div
          key={point.label}
          className="flex h-full min-w-0 flex-1 flex-col items-center gap-1"
          title={`${point.label}: ${point.value}`}
        >
          <span className="text-[10px] font-semibold tabular-nums text-slate-600">{point.value}</span>
          <div className="flex w-full flex-1 items-end">
            <div
              className="w-full rounded-t bg-indigo-500/80"
              style={{ height: `${Math.max(3, (point.value / max) * 100)}%` }}
            />
          </div>
          <span className="w-full truncate text-center text-[10px] text-slate-500">{point.label}</span>
        </div>
      ))}
    </div>
  );
}

function Trend({ points, area }: { points: Array<{ label: string; value: number }>; area: boolean }) {
  if (!points.length) return <p className="text-sm text-slate-500">Sem dados no período.</p>;
  const max = Math.max(1, ...points.map((point) => point.value));
  const width = 320;
  const height = 110;
  const pad = 8;
  const step = points.length > 1 ? (width - pad * 2) / (points.length - 1) : 0;
  const coordinates = points.map((point, index) => {
    const x = pad + index * step;
    const y = height - pad - (point.value / max) * (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const line = coordinates.join(" ");
  const lastX = pad + (points.length - 1) * step;
  const middle = points[Math.floor(points.length / 2)];

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-32 w-full" preserveAspectRatio="none" aria-hidden>
        <line x1={pad} y1={height - pad} x2={width - pad} y2={height - pad} stroke="#e2e8f0" strokeWidth="1" />
        {area ? (
          <polygon points={`${pad},${height - pad} ${line} ${lastX},${height - pad}`} fill="rgba(99,102,241,0.18)" />
        ) : null}
        <polyline points={line} fill="none" stroke="#6366f1" strokeWidth="2" strokeLinejoin="round" />
      </svg>
      <div className="mt-1 flex justify-between text-[10px] text-slate-500">
        <span>{points[0]?.label}</span>
        <span>{middle?.label}</span>
        <span>{points[points.length - 1]?.label}</span>
      </div>
    </div>
  );
}

function TableBlock({ data }: { data: DashboardMetricValue }) {
  const hasRows = data.rows.length > 0;
  const columns = hasRows ? data.columns : ["Item", "Valor"];
  const rows = hasRows ? data.rows : data.items.map((item) => ({ cells: [item.label, String(item.value)] }));
  if (!rows.length) return <p className="text-sm text-slate-500">Sem registros.</p>;
  return (
    <div className="max-h-56 overflow-auto">
      <table className="min-w-full text-xs">
        <thead>
          <tr className="text-left text-[10px] uppercase tracking-wide text-slate-500">
            {columns.map((column) => (
              <th key={column} className="border-b border-slate-200 px-2 py-1.5 font-semibold">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row, index) => (
            <tr key={index}>
              {row.cells.map((cell, cellIndex) => (
                <td
                  key={cellIndex}
                  className="border-r border-slate-100 px-2 py-1.5 align-top text-slate-700 last:border-r-0"
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BlockContent({ block }: { block: DashboardBlockView }) {
  const data = block.data;
  if (!data) return <p className="text-sm text-slate-500">Informação indisponível.</p>;

  switch (block.kind) {
    case "indicador":
      return (
        <Indicator
          value={data.value}
          unit={block.unit}
          description={data.note || block.metricDescription}
        />
      );
    case "medidor":
      return <Gauge value={data.value} />;
    case "faixa":
      return <Progress value={data.value} unit={block.unit} target={block.target} shape={block.shape} />;
    case "ranking":
      return <Ranking items={data.items} unit={block.unit} />;
    case "barras":
      return <Bars points={block.shape === "serie" ? data.series : data.items} />;
    case "linha":
      return <Trend points={data.series} area={false} />;
    case "area":
      return <Trend points={data.series} area />;
    case "tabela":
      return <TableBlock data={data} />;
    default:
      return null;
  }
}

/* ------------------------------------------------------------------ *
 * Formulário de quadro
 * ------------------------------------------------------------------ */

function BlockForm({
  action,
  block,
  total,
  role,
}: {
  action: (formData: FormData) => void | Promise<void>;
  block?: DashboardBlockView;
  total: number;
  role: Role;
}) {
  const allMetrics = useMemo(() => dashboardMetricsForRole(role), [role]);
  const kindOptions = useMemo(() => dashboardBlockKindsForRole(role), [role]);
  const [kind, setKind] = useState<DashboardBlockKind>(() =>
    block && kindOptions.some((option) => option.value === block.kind)
      ? block.kind
      : kindOptions[0]?.value ?? "indicador",
  );

  const options = useMemo(
    () => allMetrics.filter((metric) => metricAcceptsKind(metric, kind)),
    [allMetrics, kind],
  );
  const [metricKeys, setMetricKeys] = useState<string[]>(() => {
    const initial = allMetrics.filter((metric) => metricAcceptsKind(metric, kind));
    const saved = block
      ? block.metric
          .split(",")
          .map((key) => key.trim())
          .filter((key) => initial.some((metric) => metric.key === key))
      : [];
    return saved.length ? saved : initial[0] ? [initial[0].key] : [];
  });

  const selectedMetrics = options.filter((metric) => metricKeys.includes(metric.key));
  const selected = selectedMetrics[0] ?? options[0];
  const groups = [...new Set(options.map((metric) => metric.group))];
  const positions = Array.from({ length: total + (block ? 0 : 1) }, (_, index) => index + 1);

  function changeKind(next: DashboardBlockKind) {
    setKind(next);
    const nextOptions = allMetrics.filter((metric) => metricAcceptsKind(metric, next));
    if (!nextOptions.some((metric) => metricKeys.includes(metric.key))) {
      setMetricKeys(nextOptions[0] ? [nextOptions[0].key] : []);
    }
    if (next !== "barras") setMetricKeys((current) => current.slice(0, 1));
  }

  return (
    <form action={action} className="space-y-4">
      {block ? <input type="hidden" name="id" value={block.id} /> : null}

      <div>
        <label className={labelClass} htmlFor="quadro-titulo">
          Título do quadro
        </label>
        <input
          id="quadro-titulo"
          name="title"
          maxLength={80}
          defaultValue={block?.title ?? ""}
          placeholder={selected?.label ?? "Ex.: Chamados por setor"}
          className={inputClass}
        />
        <p className="mt-1 text-xs text-slate-500">
          Sem título, o quadro usa o nome da informação escolhida.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={labelClass} htmlFor="quadro-tipo">
            Tipo de quadro
          </label>
          <select
            id="quadro-tipo"
            name="kind"
            value={kind}
            onChange={(event) => changeKind(event.target.value as DashboardBlockKind)}
            className={inputClass}
          >
            {kindOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-slate-500">
            {kindOptions.find((option) => option.value === kind)?.description}
          </p>
        </div>

        <div>
          <label className={labelClass} htmlFor="quadro-info">
            {kind === "barras" ? "Informações do quadro" : "Informação do quadro"}
          </label>
          {kind === "barras" ? (
            <div className="max-h-56 space-y-1 overflow-y-auto rounded-lg border border-slate-200 px-3 py-2">
              {groups.map((group) => (
                <div key={group}>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    {group}
                  </p>
                  {options
                    .filter((metric) => metric.group === group)
                    .map((metric) => (
                      <label
                        key={metric.key}
                        className="flex items-center gap-2 py-0.5 text-xs text-slate-700"
                      >
                        <input
                          type="checkbox"
                          name="metric"
                          value={metric.key}
                          checked={metricKeys.includes(metric.key)}
                          onChange={(event) =>
                            setMetricKeys((current) =>
                              event.target.checked
                                ? [...current, metric.key]
                                : current.filter((key) => key !== metric.key),
                            )
                          }
                          className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        {metric.label}
                      </label>
                    ))}
                </div>
              ))}
            </div>
          ) : (
            <select
              id="quadro-info"
              name="metric"
              value={selected?.key ?? ""}
              onChange={(event) => setMetricKeys([event.target.value])}
              className={inputClass}
            >
              {groups.map((group) => (
                <optgroup key={group} label={group}>
                  {options
                    .filter((metric) => metric.group === group)
                    .map((metric) => (
                      <option key={metric.key} value={metric.key}>
                        {metric.label}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          )}
          <p className="mt-1 text-xs text-slate-500">
            {kind === "barras"
              ? "Marque uma ou mais informações; cada uma vira uma barra no mesmo gráfico."
              : selected
                ? `${selected.description} Unidade: ${selected.unit}.`
                : "Nenhuma informação disponível."}
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={labelClass} htmlFor="quadro-posicao">
            Posição no painel
          </label>
          <select
            id="quadro-posicao"
            name="position"
            defaultValue={block?.position ?? total + 1}
            className={inputClass}
          >
            {positions.map((position) => (
              <option key={position} value={position}>
                {position}º quadro
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-slate-500">A ordem em que o quadro aparece no painel.</p>
        </div>

        <div>
          <label className={labelClass} htmlFor="quadro-largura">
            Largura do quadro
          </label>
          <select
            id="quadro-largura"
            name="span"
            defaultValue={block?.span ?? 1}
            className={inputClass}
          >
            {DASHBOARD_BLOCK_SPANS.map((span) => (
              <option key={span.value} value={span.value}>
                {span.label}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-slate-500">1 coluna, 2 colunas ou a linha inteira.</p>
        </div>
      </div>

      {kind === "faixa" ? (
        <div>
          <label className={labelClass} htmlFor="quadro-meta">
            Meta do quadro (opcional)
          </label>
          <input
            id="quadro-meta"
            name="target"
            type="number"
            min={0}
            max={100000000}
            defaultValue={block?.target || ""}
            placeholder={selected?.shape === "percentual" ? "100" : "Ex.: 50"}
            className={inputClass}
          />
          <p className="mt-1 text-xs text-slate-500">
            A faixa mostra quanto o valor chegou da meta. Sem meta, o percentual usa 100%.
          </p>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
        <p className="text-xs text-slate-500">
          {selected
            ? `${selectedMetrics.length > 1 ? `${selectedMetrics.length} informações · ` : ""}${selected.group} · ${shapeLabel(selected.shape)}`
            : ""}
        </p>
        <div className="flex items-center gap-2">
          <ModalCancel />
          <button type="submit" className={buttonPrimary}>
            <Icon name="check" className="h-4 w-4" />
            {block ? "Salvar quadro" : "Criar quadro"}
          </button>
        </div>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ *
 * Quadro na tela
 * ------------------------------------------------------------------ */

function MoveButton({
  id,
  direction,
  disabled,
  label,
}: {
  id: number;
  direction: "up" | "down";
  disabled: boolean;
  label: string;
}) {
  return (
    <form action={moveDashboardBlockAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="direction" value={direction} />
      <button
        type="submit"
        disabled={disabled}
        title={label}
        aria-label={label}
        className="grid h-7 w-7 place-items-center rounded-md text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-30"
      >
        <Icon name="chevron" className={`h-4 w-4 ${direction === "up" ? "rotate-180" : ""}`} />
      </button>
    </form>
  );
}

function BlockCard({
  block,
  role,
  total,
  first,
  last,
}: {
  block: DashboardBlockView;
  role: Role;
  total: number;
  first: boolean;
  last: boolean;
}) {
  return (
    <Card className="flex h-full flex-col p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate font-semibold text-slate-900" title={block.title}>
            {block.title}
          </h2>
          <p className="truncate text-xs text-slate-500" title={block.metricDescription}>
            {block.metricLabel} · {blockKindLabel(block.kind)}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
          {spanLabel(block.span)}
        </span>
      </div>

      <div className="mt-3 flex-1">
        <BlockContent block={block} />
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <div className="flex items-center gap-1">
          <MoveButton id={block.id} direction="up" disabled={first} label="Mover para cima" />
          <MoveButton id={block.id} direction="down" disabled={last} label="Mover para baixo" />
          <span className="ml-1 text-[11px] text-slate-400">{block.position}º</span>
        </div>
        <div className="flex items-center gap-2">
          <ModalForm
            label="Editar"
            title={`Editar quadro · ${block.title}`}
            description="Altere o tipo, a informação, a posição e a largura do quadro."
            icon="editar"
            variant="link"
            size="lg"
          >
            <BlockForm action={updateDashboardBlockAction} total={total} role={role} block={block} />
          </ModalForm>
          <ConfirmAction
            action={deleteDashboardBlockAction}
            fields={{ id: block.id }}
            title="Excluir quadro"
            description={`O quadro “${block.title}” será removido do seu painel.`}
            label="Excluir"
            warning="Esta ação não pode ser desfeita."
          />
        </div>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ *
 * Catálogo de referência
 * ------------------------------------------------------------------ */

function Catalog({ role, open }: { role: Role; open: boolean }) {
  const metrics = dashboardMetricsForRole(role);
  const groups = [...new Set(metrics.map((metric) => metric.group))];

  return (
    <details open={open} className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm shadow-slate-200/50">
      <summary className="cursor-pointer text-sm font-semibold text-slate-800">
        Catálogo: tipos de quadro e informações disponíveis
        <span className="ml-2 text-xs font-normal text-slate-500">
          {metrics.length} informações · {dashboardBlockKindsForRole(role).length} tipos de quadro
        </span>
      </summary>

      <div className="mt-4 grid gap-5 lg:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Tipos de quadro</p>
          <ul className="mt-2 space-y-2">
            {dashboardBlockKindsForRole(role).map((kind) => (
              <li key={kind.value} className="text-xs leading-relaxed text-slate-600">
                <span className="font-semibold text-slate-800">{kind.label}</span> — {kind.description}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-slate-500">
            Larguras: {DASHBOARD_BLOCK_SPANS.map((span) => span.label).join(" · ")}. A posição define a
            ordem no painel.
          </p>
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Informações disponíveis
          </p>
          <div className="mt-2 space-y-3">
            {groups.map((group) => (
              <div key={group}>
                <p className="text-xs font-semibold text-slate-800">{group}</p>
                <ul className="mt-1 grid gap-1 sm:grid-cols-2">
                  {metrics
                    .filter((metric) => metric.group === group)
                    .map((metric) => (
                      <li key={metric.key} className="text-[11px] leading-snug text-slate-600">
                        <span className="font-medium text-slate-700">{metric.label}</span>
                        <span className="text-slate-400"> · {shapeLabel(metric.shape)}</span>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </details>
  );
}

/* ------------------------------------------------------------------ *
 * Painel
 * ------------------------------------------------------------------ */

export function DashboardBuilder({ blocks, role }: { blocks: DashboardBlockView[]; role: Role }) {
  const total = blocks.length;
  const newBlock = (
    <ModalForm
      label="Novo"
      title="Novo quadro do Dashboard"
      description="Escolha o tipo de quadro, a informação que ele mostra e a posição no painel."
      icon="novo"
      size="lg"
    >
      <BlockForm action={createDashboardBlockAction} total={total} role={role} />
    </ModalForm>
  );

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="Monte seu próprio painel: crie quadros, escolha o tipo, a informação e onde ele aparece."
        action={newBlock}
      />

      {blocks.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {blocks.map((block, index) => (
            <div key={block.id} className={spanClass(block.span)}>
              <BlockCard
                block={block}
                role={role}
                total={total}
                first={index === 0}
                last={index === blocks.length - 1}
              />
            </div>
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState
            title="Nenhum quadro criado"
            description="Comece com um indicador de chamados, um ranking por setor ou a evolução diária dos atendimentos. Use o botão Novo quadro para escolher o tipo e a informação."
          />
        </Card>
      )}

      <Catalog role={role} open={!blocks.length} />

      <p className="mt-4 text-xs text-slate-500">
        Os quadros são seus: cada usuário monta e organiza o próprio Dashboard. Dados de chamados,
        equipamentos e insumos respeitam o seu escopo de filial.
      </p>
    </>
  );
}
