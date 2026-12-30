import { Box, Code2, Copy, FolderTree, Layers3, Plus, Redo2, Rotate3D, Save, Settings2, Trash2, Undo2, Move3D, Scaling, FolderOpen } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Viewport from "./Viewport";
import { useEditorStore } from "./store";
import type { SceneNode } from "./types";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { diagnoseLuau } from "./luauDiagnostics";
import { tokenizeLuau } from "./luauSyntax";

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
  const [scripts, setScripts] = useState<{id:string;name:string;source:string}[]>([{id:"script-bootstrap",name:"Main.server.lua",source:"-- DynoxStudio Luau script\n-- Scripts run in the native app only.\n\nprint(\"Hello from DynoxStudio\")\n"}]);
  const [activeScriptId, setActiveScriptId] = useState("script-bootstrap");
  const [showProperties, setShowProperties] = useState(false);
  const [output, setOutput] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const [activeTab, setActiveTab] = useState<"scene"|"script">("scene");
  const activeScript = scripts.find(script => script.id === activeScriptId) ?? scripts[0];
  const diagnostics = activeScript ? diagnoseLuau(activeScript.source) : [];
  const fileRef = useRef<HTMLInputElement>(null);
  const scriptTextareaRef = useRef<HTMLTextAreaElement>(null);
  const lineNumbersRef = useRef<HTMLDivElement>(null);
  const highlightRef = useRef<HTMLPreElement>(null);
  const selected = nodes.find(n => n.id === selectedId) ?? null;

  useEffect(() => {
    try {
      const raw = localStorage.getItem("dynoxstudio.autosave.v1");
      if (!raw) return;
      const data = JSON.parse(raw) as { format?: string; name?: string; nodes?: unknown[]; scripts?: {id:string;name:string;source:string}[] };
      if (data.format === "dynox-project" && Array.isArray(data.nodes) && data.nodes.every(isSceneNode)) {
        load(data.nodes);
        if (typeof data.name === "string") setProjectName(data.name);
        if (Array.isArray(data.scripts) && data.scripts.every(s => s && typeof s.id === "string" && typeof s.name === "string" && typeof s.source === "string")) { setScripts(data.scripts); setActiveScriptId(data.scripts[0]?.id ?? ""); }
        setNotice("Recovered local autosave");
      }
    } catch { setNotice("Autosave could not be recovered"); }
  }, [load]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try { localStorage.setItem("dynoxstudio.autosave.v1", JSON.stringify({ format: "dynox-project", version: 1, name: projectName, nodes, scripts })); }
      catch { setNotice("Autosave unavailable · use Save"); }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [nodes, projectName, scripts]);

  const save = () => {
    const data = { format: "dynox-project", version: 1, name: projectName, nodes, scripts };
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
      const data = JSON.parse(await file.text()) as { format?: string; version?: number; name?: string; nodes?: unknown[]; scripts?: {id:string;name:string;source:string}[] };
      if (data.format !== "dynox-project" || data.version !== 1 || !Array.isArray(data.nodes) || !data.nodes.every(isSceneNode)) throw new Error("Invalid project");
      load(data.nodes);
      setProjectName(typeof data.name === "string" && data.name.trim() ? data.name : "Imported Project");
      if (Array.isArray(data.scripts) && data.scripts.every(s => s && typeof s.id === "string" && typeof s.name === "string" && typeof s.source === "string")) { setScripts(data.scripts); setActiveScriptId(data.scripts[0]?.id ?? ""); } else { setScripts([]); setActiveScriptId(""); }
      setNotice("Project opened");
    } catch { setNotice("Invalid or unsupported .dynox file"); }
    if (fileRef.current) fileRef.current.value = "";
  };
  const run = async () => {
    if (!activeScript || running) return;
    if (!isTauri()) { setOutput(["Running scripts requires the native app (desktop or Android)."]); return; }
    setRunning(true);
    try { setOutput(await invoke<string[]>("run_script", { name: activeScript.name, source: activeScript.source })); setNotice("Script finished"); }
    catch (error) { setOutput([String(error)]); setNotice("Script failed"); }
    finally { setRunning(false); }
  };
  const field = (label: string, key: "position" | "rotation" | "scale", axis: "x" | "y" | "z") =>
    <label className="number-row" key={key + axis}><span>{label}</span><input type="number" step="0.1" value={selected?.[key][axis] ?? 0} disabled={!selected} onChange={e => selected && setVector(selected.id, key, axis, Number(e.target.value))} /> </label>;

  return <main className="app-shell">
    <header className="topbar"><div className="brand"><div className="brand-mark">D</div><div><b>DynoxStudio</b><span>1.0 · DEVELOPMENT BUILD</span></div></div><nav><button onClick={() => fileRef.current?.click()}>File · Open</button><button onClick={undo}>Edit · Undo</button><span>View</span><span>Project</span><span>Help</span></nav><div className="top-actions">ANDROID · PC</div></header>
    <section className="toolbar"><button className={`tool ${mode === "select" ? "active" : ""}`} onClick={() => setMode("select")}>Select</button><button className={`tool ${mode === "move" ? "active" : ""}`} onClick={() => setMode("move")}><Move3D size={14} /> Move</button><button className={`tool ${mode === "rotate" ? "active" : ""}`} onClick={() => setMode("rotate")}><Rotate3D size={14} /> Rotate</button><button className={`tool ${mode === "scale" ? "active" : ""}`} onClick={() => setMode("scale")}><Scaling size={14} /> Scale</button><button className="tool add" onClick={addPart}><Plus size={15} /> Add Part</button><button className="tool" onClick={save}><Save size={14} /> Save</button><button className="tool" onClick={() => fileRef.current?.click()}><FolderOpen size={14} /> Open</button><button className="tool" onClick={duplicate} disabled={!selected}><Copy size={14} /> Duplicate</button><button className="tool" onClick={remove} disabled={!selected}><Trash2 size={14} /> Delete</button><button className="tool" onClick={undo}><Undo2 size={14} /></button><button className="tool" onClick={redo}><Redo2 size={14} /></button><span className="toolbar-status">{projectName}</span></section>
    <section className="workspace"><aside className="panel explorer"><div className="panel-heading"><span><FolderTree size={15} /> Explorer</span><button className="mini-button" onClick={addPart}><Plus size={15} /></button></div><div className="tree-root"><Layers3 size={15} /> Workspace</div>{nodes.map(node => <button key={node.id} className={`tree-item ${selectedId === node.id ? "selected" : ""}`} onClick={() => select(node.id)}><Box size={14} />{node.name}</button>)}<div className="explorer-footer">{nodes.length} objects</div></aside>
    <section className="center-column"><div className="tabbar"><button className={`tab ${activeTab === "scene" ? "active" : ""}`} onClick={() => setActiveTab("scene")}><Box size={14} /> Scene</button><button className={`tab ${activeTab === "script" ? "active" : ""}`} onClick={() => setActiveTab("script")}><Code2 size={14} /> Script Editor</button></div>{activeTab === "scene" ? <Viewport /> : <section className="script-workspace"><div className="script-toolbar"><b>Luau · Source Editor</b><button className="tool add" disabled={!activeScript || running} onClick={run}>▶ Run</button><button className="tool" disabled={!running} onClick={() => { invoke("stop_script").catch(error => setNotice(String(error))); }}>■ Stop</button><button className="tool add" onClick={() => { const id = `script-${crypto.randomUUID()}`; setScripts(items => [...items,{id,name:`Script${items.length+1}.lua`,source:"-- New DynoxStudio script\n"}]); setActiveScriptId(id); }}>+ New Script</button><button className="tool" disabled={!activeScript} onClick={() => { if (!activeScript) return; const blob = new Blob([activeScript.source], { type: "text/plain;charset=utf-8" }); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = activeScript.name.endsWith(".lua") ? activeScript.name : `${activeScript.name}.lua`; a.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); setNotice("Luau script exported"); }}>Export .lua</button><button className="tool" disabled={!activeScript} onClick={() => { setScripts(items => items.filter(s => s.id !== activeScriptId)); setActiveScriptId(scripts.find(s => s.id !== activeScriptId)?.id ?? ""); }}>Delete</button></div><div className="script-body"><aside className="script-list">{scripts.map(script => <button key={script.id} className={`tree-item ${activeScriptId === script.id ? "selected" : ""}`} onClick={() => setActiveScriptId(script.id)}><Code2 size={13}/>{script.name}</button>)}</aside><div className="script-edit">{activeScript ? <><input className="script-name" value={activeScript.name} onChange={e => setScripts(items => items.map(s => s.id === activeScript.id ? {...s,name:e.target.value} : s))}/><div className="code-editor"><div className="line-numbers" ref={lineNumbersRef} aria-hidden="true">{activeScript.source.split("\n").map((_, index) => <div key={index}>{index + 1}</div>)}</div><pre className="syntax-highlight" ref={highlightRef} aria-hidden="true">{tokenizeLuau(activeScript.source).map((token,index) => <span className={`tok-${token.kind}`} key={index}>{token.value}</span>)}{"\n"}</pre><textarea className="syntax-input" ref={scriptTextareaRef} spellCheck={false} aria-label="Luau script source" value={activeScript.source} onChange={e => setScripts(items => items.map(s => s.id === activeScript.id ? {...s,source:e.target.value} : s))} onKeyDown={e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); } if (e.key === "Tab") { e.preventDefault(); const target = e.currentTarget; const start = target.selectionStart; const end = target.selectionEnd; const next = target.value.slice(0, start) + "    " + target.value.slice(end); setScripts(items => items.map(s => s.id === activeScript.id ? {...s,source:next} : s)); requestAnimationFrame(() => { target.selectionStart = target.selectionEnd = start + 4; }); } }} onScroll={e => { if (lineNumbersRef.current) lineNumbersRef.current.scrollTop = e.currentTarget.scrollTop; if (highlightRef.current) { highlightRef.current.scrollTop = e.currentTarget.scrollTop; highlightRef.current.scrollLeft = e.currentTarget.scrollLeft; } }}/></div><div className="diagnostics-panel"><b>{diagnostics.length === 0 ? "✓ No basic syntax issues detected" : `${diagnostics.length} diagnostic(s)`}</b>{diagnostics.slice(0,8).map((item,index) => <button type="button" className={`diagnostic diagnostic-jump ${item.severity}`} key={`${item.line}-${item.column}-${index}`} onClick={() => { const editor = scriptTextareaRef.current; if (!editor) return; const lines = editor.value.split("\n"); const offset = lines.slice(0, Math.max(0, item.line - 1)).reduce((sum, value) => sum + value.length + 1, 0) + Math.max(0, item.column - 1); editor.focus(); editor.setSelectionRange(offset, Math.min(editor.value.length, offset + 1)); const lineHeight = parseFloat(getComputedStyle(editor).lineHeight) || 20.8; editor.scrollTop = Math.max(0, (item.line - 1) * lineHeight - editor.clientHeight / 2); }}>Line {item.line}:{item.column} · {item.message} ↗</button>)}</div></> : <p className="empty-note">Create a script to begin.</p>}</div></div><div className="script-note">Scripts run in the native app only. Roblox APIs are not implemented yet.</div></section>}<div className="bottom-panel"><b>Output</b><p>● Dynox editor initialized.</p><p>● Scene selection and transform tools active.</p><p>● {notice}</p>{output.map((line, index) => <p className="script-output" key={index}>{line}</p>)}</div></section>
    <aside className={`panel properties ${showProperties ? "open" : ""}`}><div className="panel-heading"><span><Settings2 size={15} /> Properties</span></div>{selected ? <><div className="property-object"><Box size={18} /><b>{selected.name}</b></div><label className="field-label">Name</label><input className="text-field" value={selected.name} onChange={e => rename(selected.id, e.target.value)} /><div className="section-label">POSITION</div>{field("X", "position", "x")}{field("Y", "position", "y")}{field("Z", "position", "z")}<div className="section-label">ROTATION · DEGREES</div>{field("X", "rotation", "x")}{field("Y", "rotation", "y")}{field("Z", "rotation", "z")}<div className="section-label">SCALE</div>{field("X", "scale", "x")}{field("Y", "scale", "y")}{field("Z", "scale", "z")}</> : <p className="empty-note">Select an object in Explorer or the viewport.</p>}</aside></section>
    <footer className="statusbar"><span>● {notice}</span><span>Dynox Core · Prototype</span><span>Roblox + Independent Engine · In development</span></footer>
    <input ref={fileRef} type="file" accept=".dynox,.json,application/json" hidden onChange={e => open(e.target.files?.[0])} />
    <div className="mobile-file-actions"><button aria-pressed={showProperties} onClick={() => setShowProperties(v => !v)}><Settings2 size={14} /> Properties</button><button onClick={save}><Save size={14} /> Save</button><button onClick={() => fileRef.current?.click()}>Open project</button></div>
  </main>;
}
