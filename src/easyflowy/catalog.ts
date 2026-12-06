export type Lang = "en" | "es";
export type Text = Record<Lang, string>;
export type ModeKey = "strategy" | "sales" | "ops" | "process" | "data" | "wire";
export type RouteKind = "curve" | "elbow" | "straight";
export type Tone = "grey" | "gold" | "blue" | "white" | "violet" | "orange" | "green" | "red" | "teal" | "note";
export type Draw =
  | "box"
  | "round"
  | "pill"
  | "circle"
  | "diamond"
  | "para"
  | "doc"
  | "cyl"
  | "note"
  | "lane"
  | "boundary"
  | "frame"
  | "wf-header"
  | "wf-heading"
  | "wf-text"
  | "wf-button"
  | "wf-input"
  | "wf-image"
  | "wf-card"
  | "wf-list"
  | "wf-tabs"
  | "wf-check";

export type ShapeDef = {
  name: Text;
  draw: Draw;
  tone: Tone;
  w: number;
  h: number;
  kicker?: Text;
  flags?: string;
  container?: boolean;
};

export type ModeDef = { name: Text; desc: Text; route: RouteKind };

export const MODES: Record<ModeKey, ModeDef> = {
  strategy: {
    name: { en: "Strategy & portfolio", es: "Estrategia y portafolio" },
    desc: {
      en: "Companies, business lines, products, people and clients.",
      es: "Empresas, líneas de negocio, productos, personas y clientes.",
    },
    route: "curve",
  },
  sales: {
    name: { en: "Sales flow", es: "Flujo de ventas" },
    desc: {
      en: "Lead sources, stages, touchpoints, decisions, won and lost.",
      es: "Fuentes de prospectos, etapas, puntos de contacto, decisiones, ganados y perdidos.",
    },
    route: "elbow",
  },
  ops: {
    name: { en: "Business ops workflow", es: "Flujo de operaciones" },
    desc: {
      en: "Swimlanes by team, tasks, decisions, documents and systems.",
      es: "Carriles por equipo, tareas, decisiones, documentos y sistemas.",
    },
    route: "elbow",
  },
  process: {
    name: { en: "Process flow", es: "Flujo de proceso" },
    desc: {
      en: "Classic flowchart: start/end, steps, decisions, inputs and outputs.",
      es: "Diagrama de flujo clásico: inicio y fin, pasos, decisiones, entradas y salidas.",
    },
    route: "elbow",
  },
  data: {
    name: { en: "Data flow", es: "Flujo de datos" },
    desc: {
      en: "External entities, processes, data stores and system boundaries.",
      es: "Entidades externas, procesos, almacenes de datos y límites del sistema.",
    },
    route: "curve",
  },
  wire: {
    name: { en: "Wireframe", es: "Maqueta" },
    desc: {
      en: "Screens with headers, text, buttons, fields, images and cards.",
      es: "Pantallas con barras, texto, botones, campos, imágenes y tarjetas.",
    },
    route: "straight",
  },
};

export const MODE_KEYS = Object.keys(MODES) as ModeKey[];

const S = (en: string, es: string, draw: Draw, tone: Tone, w: number, h: number, extra: Partial<ShapeDef> = {}): ShapeDef => ({
  name: { en, es },
  draw,
  tone,
  w,
  h,
  ...extra,
});

export const SHAPES: Record<string, ShapeDef> = {
  "arch.entity": S("Legal entity", "Entidad legal", "box", "grey", 200, 64, { kicker: { en: "Legal entity", es: "Entidad legal" } }),
  "arch.company": S("Company", "Empresa", "box", "gold", 220, 72, { flags: "bold big" }),
  "arch.line": S("Business line", "Línea de negocio", "box", "blue", 180, 56),
  "arch.product": S("Product", "Producto", "box", "white", 170, 48),
  "arch.person": S("Person", "Persona", "pill", "violet", 180, 48),
  "arch.client": S("Client", "Cliente", "box", "orange", 200, 64, { kicker: { en: "Client", es: "Cliente" } }),
  "arch.retired": S("Retired / parked", "Retirado / en pausa", "box", "white", 190, 56, {
    kicker: { en: "Retired / parked", es: "Retirado / en pausa" },
    flags: "dashed ghosted",
  }),
  group: S("Group", "Grupo", "boundary", "grey", 420, 280, { container: true }),
  "sales.source": S("Lead source", "Fuente de prospectos", "para", "teal", 180, 60),
  "sales.stage": S("Stage", "Etapa", "round", "blue", 170, 60),
  "sales.touch": S("Touchpoint", "Punto de contacto", "box", "white", 170, 56),
  "sales.decision": S("Decision", "Decisión", "diamond", "gold", 150, 104),
  "sales.won": S("Won", "Ganado", "pill", "green", 140, 48),
  "sales.lost": S("Lost", "Perdido", "pill", "red", 140, 48),
  "sales.persona": S("Persona", "Perfil de cliente", "pill", "violet", 170, 48),
  "ops.start": S("Start", "Inicio", "circle", "green", 72, 72),
  "ops.end": S("End", "Fin", "circle", "red", 72, 72, { flags: "bold" }),
  "ops.task": S("Task", "Tarea", "round", "white", 160, 60),
  "ops.decision": S("Decision", "Decisión", "diamond", "gold", 150, 104),
  "ops.doc": S("Document", "Documento", "doc", "grey", 150, 72),
  "ops.system": S("System / app", "Sistema / app", "cyl", "blue", 150, 84),
  "proc.terminal": S("Start / end", "Inicio / fin", "pill", "green", 150, 48),
  "proc.step": S("Process step", "Paso del proceso", "box", "white", 160, 60),
  "proc.decision": S("Decision", "Decisión", "diamond", "gold", 150, 104),
  "proc.io": S("Input / output", "Entrada / salida", "para", "blue", 170, 60),
  "proc.doc": S("Document", "Documento", "doc", "grey", 150, 72),
  "proc.sub": S("Subprocess", "Subproceso", "box", "white", 170, 60, { flags: "double" }),
  "proc.store": S("Data store", "Almacén de datos", "cyl", "teal", 150, 84),
  "proc.connector": S("Connector", "Conector", "circle", "grey", 44, 44),
  "dfd.entity": S("External entity", "Entidad externa", "box", "grey", 170, 64, { flags: "bold" }),
  "dfd.process": S("Process", "Proceso", "circle", "blue", 140, 140),
  "dfd.store": S("Data store", "Almacén de datos", "cyl", "teal", 170, 84),
  "dfd.boundary": S("System boundary", "Límite del sistema", "boundary", "blue", 480, 340, { container: true }),
  lane: S("Swimlane", "Carril", "lane", "grey", 960, 200, { container: true }),
  "wf.screen": S("Screen", "Pantalla", "frame", "white", 360, 640, { container: true }),
  "wf.header": S("Header bar", "Barra superior", "wf-header", "white", 320, 52),
  "wf.heading": S("Heading", "Título", "wf-heading", "white", 300, 44),
  "wf.text": S("Text", "Texto", "wf-text", "white", 300, 64),
  "wf.button": S("Button", "Botón", "wf-button", "white", 150, 44),
  "wf.input": S("Text field", "Campo de texto", "wf-input", "white", 300, 44),
  "wf.image": S("Image", "Imagen", "wf-image", "white", 300, 170),
  "wf.card": S("Card", "Tarjeta", "wf-card", "white", 300, 120),
  "wf.list": S("List item", "Elemento de lista", "wf-list", "white", 300, 52),
  "wf.tabs": S("Tab bar", "Barra de pestañas", "wf-tabs", "white", 320, 56),
  "wf.check": S("Checkbox", "Casilla", "wf-check", "white", 220, 32),
  note: S("Note", "Nota", "note", "note", 180, 96),
};

export const FALLBACK_SHAPE = "arch.product";

export const PALETTES: Record<ModeKey, string[]> = {
  strategy: ["arch.company", "arch.entity", "arch.line", "arch.product", "arch.person", "arch.client", "arch.retired", "group", "note"],
  sales: ["sales.source", "sales.stage", "sales.touch", "sales.decision", "sales.won", "sales.lost", "sales.persona", "lane", "note"],
  ops: ["ops.start", "ops.task", "ops.decision", "ops.doc", "ops.system", "ops.end", "lane", "note"],
  process: ["proc.terminal", "proc.step", "proc.decision", "proc.io", "proc.doc", "proc.sub", "proc.store", "proc.connector", "lane", "note"],
  data: ["dfd.entity", "dfd.process", "dfd.store", "dfd.boundary", "note"],
  wire: ["wf.screen", "wf.header", "wf.heading", "wf.text", "wf.button", "wf.input", "wf.image", "wf.card", "wf.list", "wf.tabs", "wf.check", "note"],
};

export const PATHS: Partial<Record<Draw, string>> = {
  diamond: '<path d="M50,1 L99,50 L50,99 L1,50Z"/>',
  para: '<path d="M14,1 L99,1 L86,99 L1,99Z"/>',
  doc: '<path d="M1,1 H99 V84 C80,70 62,96 40,92 C24,89 12,84 1,90Z"/>',
  cyl: '<path d="M1,12 C1,-3 99,-3 99,12 V88 C99,103 1,103 1,88Z"/><path class="ef-nofill" d="M1,12 C1,27 99,27 99,12"/>',
  "wf-image":
    '<rect x="0" y="0" width="100" height="100" style="fill:var(--ef-wf-fill);stroke:var(--ef-wf-ink)"/><path class="ef-nofill" d="M0,0 L100,100 M100,0 L0,100" style="stroke:var(--ef-muted)"/>',
};

export const ROUTES: [RouteKind, Text][] = [
  ["curve", { en: "Curved", es: "Curva" }],
  ["elbow", { en: "Right-angle", es: "En ángulo recto" }],
  ["straight", { en: "Straight", es: "Recta" }],
];

export const shapeDef = (key: string): ShapeDef => SHAPES[key] ?? SHAPES[FALLBACK_SHAPE]!;
