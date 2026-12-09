import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "@/components/login-form";
import { Icon } from "@/components/icons";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect("/");

  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-slate-950 p-12 text-white lg:flex">
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-sky-500/10 blur-3xl" />

        <div className="relative flex items-center gap-3">
          <span className="flex h-11 items-center bg-white px-2">
            <img src="/brand/dbs-logo.png" alt="DBS" className="h-5 w-auto" />
          </span>
          <div className="leading-tight">
            <p className="font-semibold">DBS - Helpdesk</p>
            <p className="text-xs text-slate-400">Gestão de suporte, equipamentos e insumos</p>
          </div>
        </div>

        <div className="relative max-w-md">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight">
            Centralize chamados, filas e prazos em um só lugar.
          </h2>
          <ul className="mt-8 space-y-4 text-sm text-slate-300">
            {[
              "Abertura de chamados por categoria, com triagem automática por fila",
              "Prazos de primeira resposta e solução controlados por SLA",
              "Histórico completo de interações, notas internas e alterações",
              "Painel com volume, fila e cumprimento de SLA",
            ].map((item) => (
              <li key={item} className="flex items-start gap-3">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-indigo-500/20 text-indigo-300">
                  <Icon name="check" className="h-3.5 w-3.5" />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-slate-500">
          Gestão de chamados, filas, SLA e inventário de TI
        </p>
      </section>

      <section className="flex items-center justify-center bg-slate-100 px-5 py-12">
        <div className="w-full max-w-md">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <span className="flex h-11 items-center bg-white px-2 ring-1 ring-slate-200">
              <img src="/brand/dbs-logo.png" alt="DBS" className="h-5 w-auto" />
            </span>
            <div className="leading-tight">
              <p className="font-semibold text-slate-900">DBS - Helpdesk</p>
              <p className="text-xs text-slate-500">Gestão de suporte, equipamentos e insumos</p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              Entrar na plataforma
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Entre com o usuário e a senha fornecidos pelo administrador.
            </p>
            <div className="mt-6">
              <LoginForm />
            </div>
          </div>

          <p className="mt-5 text-center text-xs text-slate-500">
            Acesso restrito à equipe de TI. Solicite suas credenciais ao administrador do
            sistema.
          </p>
        </div>
      </section>
    </main>
  );
}
