"use client";

import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import Image from "@tiptap/extension-image";
import { Placeholder } from "@tiptap/extension-placeholder";
import { Icon } from "../icons";
import { labelClass } from "../ui";

const TOOL_BUTTON =
  "grid h-8 min-w-8 place-items-center rounded-md border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 disabled:cursor-not-allowed disabled:opacity-40";

const TOOL_BUTTON_ACTIVE = "border-indigo-300 bg-indigo-50 text-indigo-700";

const TABLE_BUTTON =
  "inline-flex h-7 items-center gap-1 rounded-md border border-indigo-200 bg-white px-2 text-[11px] font-semibold text-indigo-700 shadow-sm transition hover:border-indigo-300 hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-40";

/** Preserva o `style` que já existe nas tabelas dos modelos salvos. */
const styleAttribute = {
  style: {
    default: null as string | null,
    parseHTML: (element: HTMLElement) => element.getAttribute("style"),
    renderHTML: (attributes: Record<string, unknown>) =>
      attributes.style ? { style: attributes.style as string } : {},
  },
};

const StyledTable = Table.extend({
  addAttributes() {
    return { ...this.parent?.(), ...styleAttribute };
  },
});

const StyledTableRow = TableRow.extend({
  addAttributes() {
    return { ...this.parent?.(), ...styleAttribute };
  },
});

const CELL_STYLE = "border:1px solid #cbd5e1;padding:4px 8px;font-size:13px;vertical-align:top";
const HEADER_STYLE =
  "border:1px solid #cbd5e1;padding:4px 8px;font-size:12px;text-align:left;background:#f8fafc;font-weight:600";

const StyledTableCell = TableCell.extend({
  addAttributes() {
    return { ...this.parent?.(), ...styleAttribute };
  },
});

const StyledTableHeader = TableHeader.extend({
  addAttributes() {
    return { ...this.parent?.(), ...styleAttribute };
  },
});

/**
 * Editor do corpo do e-mail, sobre o TipTap (ProseMirror).
 *
 * O TipTap cuida do cursor, do histórico, da colagem do Word/Excel e das tabelas:
 * a divisória entre as colunas pode ser arrastada para mudar a largura e a barra
 * contextual insere/exclui linha e coluna, alterna o cabeçalho e mescla células.
 * O HTML final vai no campo oculto do formulário (o servidor sanitiza antes de salvar).
 */
export function EmailBodyEditor({
  id,
  name,
  label,
  defaultValue = "",
  minHeight = "14rem",
}: {
  id: string;
  name: string;
  label: string;
  defaultValue?: string;
  minHeight?: string;
}) {
  const imageRef = useRef<HTMLInputElement>(null);
  const lastDefault = useRef(defaultValue);
  const [error, setError] = useState("");
  const [html, setHtml] = useState(defaultValue);
  const [empty, setEmpty] = useState(!defaultValue.trim());
  const [tableActive, setTableActive] = useState(false);
  // A barra precisa redesenhar quando a seleção muda (negrito ativo, tabela sob o cursor).
  const [, setSelectionVersion] = useState(0);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        link: { openOnClick: false, autolink: true },
      }),
      StyledTable.configure({
        resizable: true,
        lastColumnResizable: true,
        HTMLAttributes: { style: "border-collapse:collapse;width:100%" },
      }),
      StyledTableRow,
      StyledTableHeader.configure({ HTMLAttributes: { style: HEADER_STYLE } }),
      StyledTableCell.configure({ HTMLAttributes: { style: CELL_STYLE } }),
      Image.configure({
        allowBase64: true,
        HTMLAttributes: { style: "max-width:100%;height:auto" },
      }),
      Placeholder.configure({
        placeholder: "Escreva o corpo do e-mail. Cole do Word/Excel para manter imagens e tabelas.",
      }),
    ],
    content: defaultValue,
    editorProps: {
      attributes: {
        id,
        class: "email-editor",
        style: `min-height:${minHeight}`,
        "aria-label": label,
        role: "textbox",
        "aria-multiline": "true",
      },
    },
    onUpdate: ({ editor: current }) => {
      const next = current.getHTML();
      setHtml(next);
      setEmpty(current.isEmpty);
    },
    onSelectionUpdate: ({ editor: current }) => {
      setTableActive(current.isActive("table"));
      setSelectionVersion((version) => version + 1);
    },
  });

  // Modelo trocado (outro item aberto no modal) recarrega o conteúdo do editor.
  useEffect(() => {
    if (!editor) return;
    if (defaultValue === lastDefault.current) return;
    lastDefault.current = defaultValue;
    editor.commands.setContent(defaultValue || "<p></p>", { emitUpdate: false });
    lastDefault.current = editor.getHTML();
    setHtml(editor.getHTML());
    setEmpty(editor.isEmpty);
  }, [defaultValue, editor]);

  function insertImage(file: File | undefined) {
    if (!file || !editor) return;
    if (file.size > 3 * 1024 * 1024) {
      setError("A imagem deve ter até 3 MB para ficar dentro do corpo do e-mail.");
      return;
    }
    setError("");
    const reader = new FileReader();
    reader.onload = () => {
      const source = typeof reader.result === "string" ? reader.result : "";
      if (source) {
        editor.chain().focus().setImage({ src: source, alt: file.name }).run();
      }
    };
    reader.readAsDataURL(file);
  }

  function insertLink() {
    if (!editor) return;
    const url = window.prompt("Endereço do link (comece com https://)");
    if (!url?.trim()) return;
    editor.chain().focus().extendMarkRange("link").setLink({ href: url.trim() }).run();
  }

  const toolClass = (active = false) => `${TOOL_BUTTON}${active ? ` ${TOOL_BUTTON_ACTIVE}` : ""}`;
  const disabled = !editor;

  return (
    <div>
      <label className={labelClass} htmlFor={id}>
        {label}
      </label>
      <div className="overflow-hidden rounded-lg border border-slate-300 bg-white shadow-sm focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20">
        <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 px-2 py-1.5">
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor?.chain().focus().undo().run()}
            disabled={disabled || !editor?.can().undo()}
            className={toolClass()}
            title="Desfazer"
            aria-label="Desfazer"
          >
            ↶
          </button>
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor?.chain().focus().redo().run()}
            disabled={disabled || !editor?.can().redo()}
            className={toolClass()}
            title="Refazer"
            aria-label="Refazer"
          >
            ↷
          </button>
          <span className="mx-1 h-5 w-px bg-slate-200" />
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor?.chain().focus().toggleBold().run()}
            disabled={disabled}
            className={toolClass(editor?.isActive("bold"))}
            title="Negrito"
            aria-label="Negrito"
          >
            N
          </button>
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor?.chain().focus().toggleItalic().run()}
            disabled={disabled}
            className={`${toolClass(editor?.isActive("italic"))} italic`}
            title="Itálico"
            aria-label="Itálico"
          >
            I
          </button>
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor?.chain().focus().toggleUnderline().run()}
            disabled={disabled}
            className={`${toolClass(editor?.isActive("underline"))} underline`}
            title="Sublinhado"
            aria-label="Sublinhado"
          >
            S
          </button>
          <span className="mx-1 h-5 w-px bg-slate-200" />
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor?.chain().focus().setParagraph().run()}
            disabled={disabled}
            className={toolClass(editor?.isActive("paragraph"))}
            title="Texto normal"
          >
            Texto
          </button>
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
            disabled={disabled}
            className={toolClass(editor?.isActive("heading", { level: 2 }))}
            title="Título"
          >
            Título
          </button>
          <span className="mx-1 h-5 w-px bg-slate-200" />
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor?.chain().focus().toggleBulletList().run()}
            disabled={disabled}
            className={toolClass(editor?.isActive("bulletList"))}
            title="Lista com marcadores"
          >
            • Lista
          </button>
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor?.chain().focus().toggleOrderedList().run()}
            disabled={disabled}
            className={toolClass(editor?.isActive("orderedList"))}
            title="Lista numerada"
          >
            1. Lista
          </button>
          <span className="mx-1 h-5 w-px bg-slate-200" />
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() =>
              editor
                ?.chain()
                .focus()
                .insertTable({ rows: 3, cols: 3, withHeaderRow: false })
                .run()
            }
            disabled={disabled}
            className={toolClass()}
            title="Inserir tabela 3×3"
          >
            <Icon name="filas" className="h-3.5 w-3.5" />
            Tabela
          </button>
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => imageRef.current?.click()}
            disabled={disabled}
            className={toolClass()}
            title="Inserir imagem do computador"
          >
            <Icon name="imagem" className="h-3.5 w-3.5" />
            Imagem
          </button>
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={insertLink}
            disabled={disabled}
            className={toolClass(editor?.isActive("link"))}
            title="Inserir link"
          >
            <Icon name="rede" className="h-3.5 w-3.5" />
            Link
          </button>
          <span className="mx-1 h-5 w-px bg-slate-200" />
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor?.chain().focus().unsetAllMarks().clearNodes().run()}
            disabled={disabled}
            className={toolClass()}
            title="Limpar formatação do trecho selecionado"
          >
            Limpar
          </button>
        </div>

        {tableActive && editor ? (
          <div className="flex flex-wrap items-center gap-1 border-b border-indigo-100 bg-indigo-50/70 px-2 py-1.5">
            <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-indigo-700">
              Tabela
            </span>
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => editor.chain().focus().addRowBefore().run()}
              className={TABLE_BUTTON}
              title="Inserir uma linha acima da atual"
            >
              <Icon name="novo" className="h-3 w-3" /> Linha
            </button>
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => editor.chain().focus().addRowAfter().run()}
              className={TABLE_BUTTON}
              title="Inserir uma linha abaixo da atual"
            >
              <Icon name="novo" className="h-3 w-3" /> Linha abaixo
            </button>
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => editor.chain().focus().deleteRow().run()}
              className={TABLE_BUTTON}
              title="Excluir a linha atual"
            >
              <Icon name="excluir" className="h-3 w-3" /> Linha
            </button>
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => editor.chain().focus().addColumnBefore().run()}
              className={TABLE_BUTTON}
              title="Inserir uma coluna à esquerda da atual"
            >
              <Icon name="novo" className="h-3 w-3" /> Coluna
            </button>
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => editor.chain().focus().addColumnAfter().run()}
              className={TABLE_BUTTON}
              title="Inserir uma coluna à direita da atual"
            >
              <Icon name="novo" className="h-3 w-3" /> Coluna ao lado
            </button>
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => editor.chain().focus().deleteColumn().run()}
              className={TABLE_BUTTON}
              title="Excluir a coluna atual"
            >
              <Icon name="excluir" className="h-3 w-3" /> Coluna
            </button>
            <span className="mx-1 h-5 w-px bg-indigo-200" />
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => editor.chain().focus().toggleHeaderRow().run()}
              className={TABLE_BUTTON}
              title="Transformar a primeira linha em cabeçalho (e vice-versa)"
            >
              {editor.isActive("tableHeader") ? "Sem cabeçalho" : "Cabeçalho"}
            </button>
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => editor.chain().focus().mergeOrSplit().run()}
              className={TABLE_BUTTON}
              title="Mesclar ou dividir as células selecionadas"
            >
              Mesclar/dividir
            </button>
            <span className="mx-1 h-5 w-px bg-indigo-200" />
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => editor.chain().focus().deleteTable().run()}
              className={TABLE_BUTTON}
              title="Excluir a tabela inteira"
            >
              <Icon name="excluir" className="h-3 w-3" /> Tabela
            </button>
          </div>
        ) : null}

        <EditorContent editor={editor} className="max-h-[26rem] overflow-y-auto px-3 py-2" />
      </div>

      <input type="hidden" name={name} value={html} readOnly />
      <input
        ref={imageRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(event) => {
          insertImage(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <p className="mt-1 text-xs text-slate-500">
        Formatação, imagens e tabelas coladas são preservadas. Imagens do computador entram
        embutidas no corpo (até 3 MB cada). Com o cursor dentro de uma tabela,{" "}
        <span className="font-medium">arraste a divisória entre as colunas</span> para mudar a
        largura e use a barra <span className="font-medium">Tabela</span> para inserir ou excluir
        linhas e colunas, alternar o cabeçalho e mesclar células.
      </p>
      {empty ? <p className="mt-1 text-xs text-slate-400">O corpo ainda está vazio.</p> : null}
      {error ? <p className="mt-1 text-xs font-medium text-rose-600">{error}</p> : null}
    </div>
  );
}
