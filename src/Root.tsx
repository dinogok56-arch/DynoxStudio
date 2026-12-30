import { useState } from "react";
import App from "./App";
import Home from "./Home";
import type { Project } from "./library";
import { useEditorStore } from "./store";

export default function Root() {
  const [current, setCurrent] = useState<{ project: Project; notice: string } | null>(null);
  const open = (project: Project, notice: string) => {
    const store = useEditorStore.getState();
    store.loadProject(project.nodes);
    store.select(null);
    setCurrent({ project, notice });
  };
  return current
    ? <App key={current.project.id} project={current.project} initialNotice={current.notice} onExit={() => setCurrent(null)} />
    : <Home onOpen={open} />;
}
