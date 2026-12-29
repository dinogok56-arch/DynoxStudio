import { Box, Code2, Copy, FolderTree, Layers3, Plus, Redo2, Rotate3D, Save, Settings2, Trash2, Undo2, Move3D, Scaling, FolderOpen } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Viewport from "./Viewport";
import { useEditorStore } from "./store";
import type { SceneNode } from "./types";

function isVec3(value: unknown): value is { x: number; y: number; z: number } {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return ["x", "y", "z"].every(k => typeof v[k] === "number" && Number.isFinite(v[k]));
}
function isSceneNode(value: unknown): value is SceneNode {
  if (!value || typeof value !== "object") return false;
  const n = value as Record<string, unknown>;
  return typeof n.id === "string" && typeof n.name === "string" &&
    ["Part", "Folder", "Camera", "Light"].includes(String(n.kind)) &&
    isVec3(n.position) && isVec3(n.rotation) && isVec3(n.scale);
}

export default function App() {
  const nodes = useEditorStore(s => s.nodes), selectedId = useEditorStore(s => s.selectedId), mode = useEditorStore(s => s.transformMode);
  const addPart = useEditorStore(s => s.addPart), select = useEditorStore(s => s.select), rename = useEditorStore(s => s.rename), setVector = useEditorStore(s => s.setVector), setMode = useEditorStore(s => s.setTransformMode), remove = useEditorStore(s => s.removeSelected), duplicate = useEditorStore(s => s.duplicateSelected), undo = useEditorStore(s => s.undo), redo = useEditorStore(s => s.redo), load = useEditorStore(s => s.loadProject);
  const [projectName, setProjectName] = useState("Untitled Project");
  const [notice, setNotice] = useState("Ready");
  const fileRef = useRef<HTMLInputElement>(null);
  const selected = nodes.find(n => n.id === selectedId) ?? null;

  useEffect(() => {
    try {
      const raw = localStorage.getItem("dynoxstudio.autosave.v1");
      if (!raw) return;
      const data = JSON.parse(raw) as { format?: string; name?: string; nodes?: unknown[] };
      if (data.format === "dynox-project" && Array.isArray(data.nodes) && data.nodes.every(isSceneNode)) {
        load(data.nodes);
        if (typeof data.name === "string") setProjectName(data.name);
        setNotice("Recovered local autosave");
      }
    } catch { setNotice("Autosave could not be recovered"); }
  }, [load]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try { localStorage.setItem("dynoxstudio.autosave.v1", JSON.stringify({ format: "dynox-project", version: 1, name: projectName, nodes })); }
      catch { setNotice("Autosave unavailable · use Save"); }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [nodes, projectName]);

  const save = () => {
    const data = { format: "dynox-project", version: 1, name: projectName, nodes };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = projectName.trim().replace(/[^a-z0-9-_ ]/gi, "").replace(/\s+/g, "-") + ".dynox";
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice("Project exported");
  };
  const open = async (file?: File) => {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text()) as { format?: string; version?: number; name?: string; nodes?: unknown[] };
      if (data.format !== "dynox-project" || data.version !== 1 || !Array.isArray(data.nodes) || !data.nodes.every(isSceneNode)) throw new Error("Invalid project");
      load(data.nodes);
      setProjectName(typeof data.name === "string" && data.name.trim() ? data.name : "Imported Project");
      setNotice("Project opened");
    } catch { setNotice("Invalid or unsupported .dynox file"); }
    if (fileRef.current) fileRef.current.value = "";
  };
  const field = (label: string, key: "position" | "rotation" | "scale", axis: "x" | "y" | "z") =>
    <label className="number-row" key={key + axis}><span>{label}</span><input type="number" step="0.1" value={selected?.[key][axis] ?? 0} disabled={!selected} onChange={e => selected && setVector(selected.id, key, axis, Number(e.target.value))} /> </label>;

  return <main className="app-shell">
    <header className="topbar"><div className="brand"><div className="brand-mark">D</div><div><b>DynoxStudio</b><span>1.0 · DEVELOPMENT BUILD</span></div></div><nav><button onClick={() => fileRef.current?.click()}>File · Open</button><button onClick={undo}>Edit · Undo</button><span>View</span><span>Project</span><span>Help</span></nav><div className="top-actions">ANDROID · PC</div></header>
    <section className="toolbar"><button className={`tool ${mode === "select" ? "active" : ""}`} onClick={() => setMode("select")}>Select</button><button className={`tool ${mode === "move" ? "active" : ""}`} onClick={() => setMode("move")}><Move3D size={14} /> Move</button><button className={`tool ${mode === "rotate" ? "active" : ""}`} onClick={() => setMode("rotate")}><Rotate3D size={14} /> Rotate</button><button className={`tool ${mode === "scale" ? "active" : ""}`} onClick={() => setMode("scale")}><Scaling size={14} /> Scale</button><button className="tool add" onClick={addPart}><Plus size={15} /> Add Part</button><button className="tool" onClick={save}><Save size={14} /> Save</button><button className="tool" onClick={() => fileRef.current?.click()}><FolderOpen size={14} /> Open</button><button className="tool" onClick={duplicate} disabled={!selected}><Copy size={14} /> Duplicate</button><button className="tool" onClick={remove} disabled={!selected}><Trash2 size={14} /> Delete</button><button className="tool" onClick={undo}><Undo2 size={14} /></button><button className="tool" onClick={redo}><Redo2 size={14} /></button><span className="toolbar-status">{projectName}</span></section>
    <section className="workspace"><aside className="panel explorer"><div className="panel-heading"><span><FolderTree size={15} /> Explorer</span><button className="mini-button" onClick={addPart}><Plus size={15} /></button></div><div className="tree-root"><Layers3 size={15} /> Workspace</div>{nodes.map(node => <button key={node.id} className={`tree-item ${selectedId === node.id ? "selected" : ""}`} onClick={() => select(node.id)}><Box size={14} />{node.name}</button>)}<div className="explorer-footer">{nodes.length} objects</div></aside>
    <section className="center-column"><div className="tabbar"><div className="tab active"><Box size={14} /> Scene</div><div className="tab"><Code2 size={14} /> Script Editor <small>COMING NEXT</small></div></div><Viewport /><div className="bottom-panel"><b>Output</b><p>● Dynox editor initialized.</p><p>● Scene selection and transform tools active.</p><p>● {notice}</p></div></section>
    <aside className="panel properties"><div className="panel-heading"><span><Settings2 size={15} /> Properties</span></div>{selected ? <><div className="property-object"><Box size={18} /><b>{selected.name}</b></div><label className="field-label">Name</label><input className="text-field" value={selected.name} onChange={e => rename(selected.id, e.target.value)} /><div className="section-label">POSITION</div>{field("X", "position", "x")}{field("Y", "position", "y")}{field("Z", "position", "z")}<div className="section-label">ROTATION · DEGREES</div>{field("X", "rotation", "x")}{field("Y", "rotation", "y")}{field("Z", "rotation", "z")}<div className="section-label">SCALE</div>{field("X", "scale", "x")}{field("Y", "scale", "y")}{field("Z", "scale", "z")}</> : <p className="empty-note">Select an object in Explorer or the viewport.</p>}</aside></section>
    <footer className="statusbar"><span>● {notice}</span><span>Dynox Core · Prototype</span><span>Roblox + Independent Engine · In development</span></footer>
    <input ref={fileRef} type="file" accept=".dynox,.json,application/json" hidden onChange={e => open(e.target.files?.[0])} />
    <div className="mobile-file-actions"><button onClick={save}><Save size={14} /> Save</button><button onClick={() => fileRef.current?.click()}>Open project</button></div>
  </main>;
}
