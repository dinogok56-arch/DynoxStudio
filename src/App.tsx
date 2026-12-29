import { Box, Code2, FolderTree, Layers3, Plus, Settings2 } from "lucide-react";
import Viewport from "./Viewport";
import { useEditorStore } from "./store";

export default function App() {
  const nodes = useEditorStore(s => s.nodes);
  const selectedId = useEditorStore(s => s.selectedId);
  const addPart = useEditorStore(s => s.addPart);
  const select = useEditorStore(s => s.select);
  const rename = useEditorStore(s => s.rename);
  const setPosition = useEditorStore(s => s.setPosition);
  const selected = nodes.find(n => n.id === selectedId) ?? null;
  return <main className="app-shell">
    <header className="topbar"><div className="brand"><div className="brand-mark">D</div><div><b>DynoxStudio</b><span>1.0 · DEVELOPMENT BUILD</span></div></div><nav><span>File</span><span>Edit</span><span>View</span><span>Project</span><span>Help</span></nav><div className="top-actions"><span>ANDROID · PC</span></div></header>
    <section className="toolbar"><button className="tool active">Select</button><button className="tool" disabled>Move</button><button className="tool" disabled>Rotate</button><button className="tool" disabled>Scale</button><button className="tool add" onClick={addPart}><Plus size={15}/> Add Part</button><span className="toolbar-status">Workspace · Untitled Project</span></section>
    <section className="workspace">
      <aside className="panel explorer"><div className="panel-heading"><span><FolderTree size={15}/> Explorer</span><button className="mini-button" onClick={addPart}><Plus size={15}/></button></div><div className="tree-root"><Layers3 size={15}/> Workspace</div>{nodes.map(node => <button key={node.id} className={`tree-item ${selectedId === node.id ? "selected" : ""}`} onClick={() => select(node.id)}><Box size={14}/>{node.name}</button>)}<div className="explorer-footer">{nodes.length} objects</div></aside>
      <section className="center-column"><div className="tabbar"><div className="tab active"><Box size={14}/> Scene</div><div className="tab"><Code2 size={14}/> Script Editor <small>PLANNED</small></div></div><Viewport/><div className="bottom-panel"><b>Output</b><p>● Dynox editor initialized.</p><p>● Scene workspace ready.</p></div></section>
      <aside className="panel properties"><div className="panel-heading"><span><Settings2 size={15}/> Properties</span></div>{selected ? <><div className="property-object"><Box size={18}/><b>{selected.name}</b></div><label className="field-label">Name</label><input className="text-field" value={selected.name} onChange={e => rename(selected.id,e.target.value)}/><div className="section-label">POSITION</div>{(["x","y","z"] as const).map(axis => <label className="number-row" key={axis}><span>{axis.toUpperCase()}</span><input type="number" value={selected.position[axis]} onChange={e => setPosition(selected.id,axis,Number(e.target.value))}/></label>)}</> : <p className="empty-note">Select an object in Explorer.</p>}</aside>
    </section>
    <footer className="statusbar"><span>● Ready</span><span>Dynox Core · Prototype</span><span>Roblox + Independent Engine · In development</span></footer>
  </main>;
}
