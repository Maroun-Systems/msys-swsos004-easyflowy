"use client";

import dynamic from "next/dynamic";

/* The workspace reads its diagrams from this browser's storage, so it renders on the client only. */
const Workspace = dynamic(() => import("./workspace").then((m) => m.Workspace), { ssr: false });

export default function Page() {
  return <Workspace />;
}
