import { setAiTriageAction } from "@/lib/actions";
import { requireAdmin } from "@/lib/auth";
import { aiTriageConfig } from "@/lib/ai-triage";
import { isAiTriageEnabled } from "@/lib/settings";
import {
  Card,
  PageHeader,
  buttonPrimary,
  buttonSecondary,
} from "@/components/ui";
import { Icon } from "@/components/icons";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const ok = typeof params.ok === "string" ? params.ok : null;

  const config = aiTriageConfig();
  const enabled = isAiTriageEnabled();
  const active = Boolean(config) && enabled;

  return (
    <div className="mx-auto w-full max-w-3xl">
      <PageHeader
        title="Configurações"
        subtitle="Preferências gerais do sistema, aplicadas a todos os usuários."
      />

      {ok ? (
        <div className="alert-inline alert-inline-success">
          {ok === "ativada"
            ? "Análise de chamados por IA ativada."
            : "Análise de chamados por IA desativada. A abertura segue pelas regras locais."}
        </div>
      ) : null}

      <div className="space-y-4">
        <Card className="p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">Análise de chamados por IA</h2>
              <p className="mt-1 text-sm text-slate-500">
                Usa um modelo externo para gerar o título e enquadrar categoria, criticidade,
                prioridade, fila e equipamento a partir do relato. Desativada, o sistema usa apenas
                as regras locais de palavras-chave.
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                active
                  ? "bg-emerald-50 text-emerald-700"
                  : enabled
                    ? "bg-amber-50 text-amber-700"
                    : "bg-slate-100 text-slate-600"
              }`}
            >
              {active ? "Ativada" : enabled ? "Sem chave configurada" : "Desativada"}
            </span>
          </div>

          <dl className="mt-5 space-y-2 text-sm">
            <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-2">
              <dt className="text-slate-500">Situação da preferência</dt>
              <dd className="font-medium text-slate-800">
                {enabled ? "Ativada pelo administrador" : "Desativada pelo administrador"}
              </dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-2">
              <dt className="text-slate-500">Provedor</dt>
              <dd className="font-medium text-slate-800">
                {config ? config.provider : "Nenhuma chave no ambiente"}
              </dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-2">
              <dt className="text-slate-500">Modelo</dt>
              <dd className="font-mono text-xs text-slate-800">{config ? config.model : "—"}</dd>
            </div>
          </dl>

          {!config ? (
            <div className="alert-inline alert-inline-info mt-4 mb-0">
              <p>
                Para usar IA, defina <code className="font-mono">AI_API_KEY</code> (ou{" "}
                <code className="font-mono">OPENAI_API_KEY</code>,{" "}
                <code className="font-mono">ANTHROPIC_API_KEY</code> ou{" "}
                <code className="font-mono">GEMINI_API_KEY</code>) no ambiente do servidor e
                reinicie a aplicação. Opcionalmente use{" "}
                <code className="font-mono">AI_PROVIDER</code>,{" "}
                <code className="font-mono">AI_MODEL</code> e{" "}
                <code className="font-mono">AI_BASE_URL</code>. A chave nunca é gravada no banco
                nem enviada ao navegador.
              </p>
            </div>
          ) : null}

          <form action={setAiTriageAction} className="mt-5 flex items-center justify-end gap-3">
            <input type="hidden" name="enabled" value={enabled ? "0" : "1"} />
            <button type="submit" className={enabled ? buttonSecondary : buttonPrimary}>
              <Icon name={enabled ? "fechar" : "check"} className="h-4 w-4" />
              {enabled ? "Desativar análise por IA" : "Ativar análise por IA"}
            </button>
          </form>
        </Card>

        <Card className="p-6">
          <h2 className="font-semibold text-slate-900">Triagem sem IA</h2>
          <p className="mt-1 text-sm text-slate-500">
            Todos os chamados continuam sendo classificados pelas regras locais, que não enviam o
            texto para fora do servidor. A IA é apenas um refinamento e pode ser ligada ou desligada
            a qualquer momento.
          </p>
        </Card>
      </div>
    </div>
  );
}
