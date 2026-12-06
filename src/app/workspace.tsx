"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { EasyFlowyEditor } from "@/easyflowy/EasyFlowyEditor";
import { MODES, MODE_KEYS, type Lang, type ModeKey } from "@/easyflowy/catalog";
import { emptyDiagram, newId, normalizeDiagram, type Diagram } from "@/easyflowy/model";
import { loadLibrary, saveLibrary, type Library } from "./library";

const copy = {
  en: {
    open: "Open diagram",
    create: "+ New diagram",
    exportFile: "Export",
    importFile: "Import",
    remove: "Delete diagram",
    confirm: "Click again to delete it for good",
    saved: "Saved in this browser",
    unsaved: "Couldn't save in this browser: it may be full or blocked.",
    imported: "Imported “{name}”.",
    badFile: "That file is not an EasyFlowy diagram.",
    dialogTitle: "New diagram",
    name: "Name",
    namePlaceholder: "e.g. Customer onboarding flow",
    type: "Type",
    createButton: "Create diagram",
    cancel: "Cancel",
    switchTo: "Switch to Spanish",
    untitled: "Untitled",
    emptyTitle: "No diagrams yet",
    emptyBody: "Create your first diagram, or import one you exported before.",
  },
  es: {
    open: "Abrir diagrama",
    create: "+ Nuevo diagrama",
    exportFile: "Exportar",
    importFile: "Importar",
    remove: "Eliminar diagrama",
    confirm: "Haz clic otra vez para eliminarlo definitivamente",
    saved: "Guardado en este navegador",
    unsaved: "No se pudo guardar en este navegador: puede estar lleno o bloqueado.",
    imported: "Se importó “{name}”.",
    badFile: "Ese archivo no es un diagrama de EasyFlowy.",
    dialogTitle: "Nuevo diagrama",
    name: "Nombre",
    namePlaceholder: "p. ej. Flujo de incorporación de clientes",
    type: "Tipo",
    createButton: "Crear diagrama",
    cancel: "Cancelar",
    switchTo: "Cambiar a inglés",
    untitled: "Sin título",
    emptyTitle: "Todavía no hay diagramas",
    emptyBody: "Crea tu primer diagrama, o importa uno que exportaste antes.",
  },
} as const;

const LANG_KEY = "easyflowy.lang";

function initialLang(): Lang {
  const stored = localStorage.getItem(LANG_KEY);
  return stored === "es" || stored === "en" ? stored : navigator.language.toLowerCase().startsWith("es") ? "es" : "en";
}

export function Workspace() {
  const [lang, setLang] = useState<Lang>(initialLang);
  const [library, setLibrary] = useState<Library>(loadLibrary);
  const [status, setStatus] = useState("");
  const [dialog, setDialog] = useState(() => !library.items.length);
  const [newName, setNewName] = useState("");
  const [newMode, setNewMode] = useState<ModeKey>("process");
  const [armed, setArmed] = useState(false);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const text = copy[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const persist = useCallback(
    (next: Library) => {
      setLibrary(next);
      setStatus(saveLibrary(next) ? copy[lang].saved : copy[lang].unsaved);
    },
    [lang]
  );

  const current = library.items.find((item) => item.id === library.current) ?? library.items[0] ?? null;

  const onChange = useCallback(
    (diagram: Diagram) => {
      setLibrary((prev) => {
        const id = prev.current ?? prev.items[0]?.id;
        const next = { ...prev, items: prev.items.map((item) => (item.id === id ? { ...item, diagram } : item)) };
        setStatus(saveLibrary(next) ? copy[lang].saved : copy[lang].unsaved);
        return next;
      });
    },
    [lang]
  );

  const create = () => {
    const name = newName.trim() || MODES[newMode].name[lang];
    const item = { id: newId("d"), created: Date.now(), diagram: emptyDiagram(name, newMode) };
    persist({ items: [...library.items, item], current: item.id });
    setDialog(false);
    setNewName("");
    setArmed(false);
  };

  const remove = () => {
    if (!current) return;
    if (!armed) return setArmed(true);
    const items = library.items.filter((item) => item.id !== current.id);
    persist({ items, current: items[0]?.id ?? null });
    setArmed(false);
    if (!items.length) setDialog(true);
  };

  const exportFile = () => {
    if (!current) return;
    const blob = new Blob([JSON.stringify(current.diagram, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(current.diagram.name || "diagram").replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, "") || "diagram"}.easyflowy.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importFile = async (file: File) => {
    try {
      const raw = JSON.parse(await file.text()) as { format?: unknown };
      if (raw?.format !== "easyflowy.diagram.v1") throw new Error("format");
      const diagram = normalizeDiagram(raw);
      const item = { id: newId("d"), created: Date.now(), diagram };
      persist({ items: [...library.items, item], current: item.id });
      setDialog(false);
      setStatus(text.imported.replace("{name}", diagram.name || text.untitled));
    } catch {
      setStatus(text.badFile);
    }
  };

  const switchLang = () => {
    const next: Lang = lang === "en" ? "es" : "en";
    setLang(next);
    localStorage.setItem(LANG_KEY, next);
  };

  return (
    <div className="app">
      <header className="app-bar">
        <h1>
          <svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true">
            <rect x="2" y="3" width="12" height="9" rx="2" fill="#dbe6fb" stroke="#2b59c3" strokeWidth="2" />
            <rect x="18" y="20" width="12" height="9" rx="2" fill="#d9f2e3" stroke="#2f8f5b" strokeWidth="2" />
            <path d="M8 12v6a3 3 0 0 0 3 3h6" fill="none" stroke="#2b59c3" strokeWidth="2" strokeLinecap="round" />
            <path d="M15 18l3 3-3 3" fill="none" stroke="#2b59c3" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          EasyFlowy
        </h1>
        <select
          aria-label={text.open}
          value={current?.id ?? ""}
          onChange={(event) => {
            setArmed(false);
            persist({ ...library, current: event.target.value });
          }}
          disabled={!library.items.length}
        >
          {library.items.map((item) => (
            <option key={item.id} value={item.id}>
              {(item.diagram.name || text.untitled) + " — " + MODES[item.diagram.mode].name[lang]}
            </option>
          ))}
        </select>
        <button className="btn" type="button" onClick={() => setDialog(true)}>
          {text.create}
        </button>
        <span className="sep" />
        <button className="btn" type="button" onClick={exportFile} disabled={!current}>
          {text.exportFile}
        </button>
        <button className="btn" type="button" onClick={() => fileInput.current?.click()}>
          {text.importFile}
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void importFile(file);
          }}
        />
        <button className="btn danger" type="button" onClick={remove} disabled={!current}>
          {armed ? text.confirm : text.remove}
        </button>
        <span className="status" role="status">
          {status}
        </span>
        <button className="btn lang" type="button" onClick={switchLang} aria-label={text.switchTo} title={text.switchTo}>
          {lang === "en" ? "ES" : "EN"}
        </button>
      </header>
      <div className="stage">
        {current ? (
          <EasyFlowyEditor diagram={current.diagram} diagramKey={current.id} onChange={onChange} language={lang} />
        ) : (
          <div className="blank">
            <strong>{text.emptyTitle}</strong>
            <span>{text.emptyBody}</span>
          </div>
        )}
      </div>
      {dialog && (
        <div className="dlg">
          <div className="dlg-card" role="dialog" aria-modal="true" aria-labelledby="dlg-title">
            <h2 id="dlg-title">{text.dialogTitle}</h2>
            <label className="field">
              <span>{text.name}</span>
              <input
                autoFocus
                value={newName}
                maxLength={160}
                placeholder={text.namePlaceholder}
                onChange={(event) => setNewName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") create();
                  if (event.key === "Escape" && library.items.length) setDialog(false);
                }}
              />
            </label>
            <div className="field">
              <span>{text.type}</span>
              <div className="modes">
                {MODE_KEYS.map((key) => (
                  <button key={key} type="button" className="mode-opt" aria-pressed={key === newMode} onClick={() => setNewMode(key)}>
                    <strong>{MODES[key].name[lang]}</strong>
                    <span>{MODES[key].desc[lang]}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="row">
              <button className="btn primary" type="button" onClick={create}>
                {text.createButton}
              </button>
              {library.items.length > 0 && (
                <button className="btn" type="button" onClick={() => setDialog(false)}>
                  {text.cancel}
                </button>
              )}
              <button className="btn" type="button" onClick={() => fileInput.current?.click()}>
                {text.importFile}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
