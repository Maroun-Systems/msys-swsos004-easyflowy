"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { createEditor, type EditorHandle, type Selection } from "./editor";
import type { Lang } from "./catalog";
import type { Diagram, DiagramNode } from "./model";
import "./easyflowy.css";

export type EasyFlowyEditorProps = {
  diagram: Diagram;
  /* Change it when a different diagram is opened: the view and the undo history start over. */
  diagramKey?: string;
  onChange?: (diagram: Diagram) => void;
  onSelect?: (selection: Selection) => void;
  language?: Lang;
  editName?: boolean;
  describeNode?: (node: DiagramNode) => string | null;
  className?: string;
};

export function EasyFlowyEditor({ diagram, diagramKey, onChange, onSelect, language = "en", editName = true, describeNode, className }: EasyFlowyEditorProps) {
  const host = useRef<HTMLDivElement | null>(null);
  const handle = useRef<EditorHandle | null>(null);
  const latest = useRef(diagram);
  const key = useRef(diagramKey);
  const callbacks = useRef({ onChange, onSelect, describeNode });
  useLayoutEffect(() => {
    callbacks.current = { onChange, onSelect, describeNode };
  });

  useEffect(() => {
    if (!host.current) return;
    const editor = createEditor(host.current, {
      diagram: latest.current,
      language,
      editName,
      onChange: (next) => {
        latest.current = next;
        callbacks.current.onChange?.(next);
      },
      onSelect: (selection) => callbacks.current.onSelect?.(selection),
      describeNode: (node) => callbacks.current.describeNode?.(node) ?? null,
    });
    handle.current = editor;
    return () => {
      editor.destroy();
      handle.current = null;
    };
    // The editor is created once; later props reach it through the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editName]);

  useEffect(() => {
    const switched = diagramKey !== key.current;
    key.current = diagramKey;
    if (!switched && diagram === latest.current) return;
    latest.current = diagram;
    handle.current?.setDiagram(diagram, switched ? { keepView: false, resetHistory: true } : { keepView: true });
  }, [diagram, diagramKey]);

  useEffect(() => {
    handle.current?.setLanguage(language);
  }, [language]);

  return <div ref={host} className={className} style={{ height: "100%" }} />;
}
