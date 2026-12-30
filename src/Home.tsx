import { Box, Clock, FileUp, Globe, LayoutGrid, Plus, Search, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { deleteProject, importFile, listProjects, newProject, readProject, templates, type Project } from "./library";
import "./home.css";

type Section = "recent" | "templates" | "experiences";

export default function Home({ onOpen }: { onOpen: (project: Project, notice: string) => void }) {
  const [section, setSection] = useState<Section>("recent");
  const [entries, setEntries] = useState(listProjects);
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");
  const [deleting, setDeleting] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const match = (name: string) => name.toLowerCase().includes(query.trim().toLowerCase());

  const create = (name: string) => {
    const template = templates.find(t => t.name === name)!;
    onOpen(newProject(name, template.nodes()), "New place");
  };
  const openFile = async (file?: File) => {
    if (!file) return;
    setMessage(`Opening ${file.name}…`);
    try { const result = await importFile(file); onOpen(result.project, result.notice); }
    catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
    if (fileRef.current) fileRef.current.value = "";
  };
  const item = (value: Section, label: string, icon: React.ReactNode) =>
    <button className={`home-item ${section === value ? "active" : ""}`} onClick={() => setSection(value)}>{icon}{label}</button>;

  return <main className="home">
    <header>
      <div className="home-brand"><span>D</span>DynoxStudio</div>
      <label className="home-search"><Search size={16} /><input placeholder="Search places and templates…" value={query} onChange={e => setQuery(e.target.value)} /></label>
    </header>
    <nav>
      <button className="home-new" onClick={() => create("Baseplate")}><Plus size={18} />New Place</button>
      <button className="home-item" onClick={() => fileRef.current?.click()}><FileUp size={17} />Open file</button>
      {item("recent", "Recent", <Clock size={17} />)}
      {item("templates", "Templates", <LayoutGrid size={17} />)}
      {item("experiences", "My Experiences", <Globe size={17} />)}
    </nav>
    <section>
      {message && <p className="home-message">{message}</p>}
      {section === "recent" && <>
        <h2>Recent Places <small>{entries.length}</small></h2>
        {entries.length === 0 && <p className="home-empty">No places yet. Tap New Place to start.</p>}
        <div className="home-grid">{entries.filter(entry => match(entry.name)).map(entry => <article key={entry.id}>
          <button className="home-card" onClick={() => { try { onOpen(readProject(entry.id), "Project opened"); } catch { setMessage("That place could not be read"); } }}>
            <span className="home-thumb"><Box size={30} /></span><b>{entry.name}</b><small>{entry.count} parts · {new Date(entry.updated).toLocaleDateString()}</small>
          </button>
          <button className="home-delete" aria-label={`Delete ${entry.name}`} onClick={() => {
            if (deleting !== entry.id) { setDeleting(entry.id); return; }
            deleteProject(entry.id); setEntries(listProjects());
          }}>{deleting === entry.id ? "Delete?" : <Trash2 size={14} />}</button>
        </article>)}</div>
      </>}
      {section === "templates" && <>
        <h2>Templates</h2>
        <div className="home-grid">{templates.filter(t => match(t.name)).map(t => <article key={t.name}>
          <button className="home-card" onClick={() => create(t.name)}><span className="home-thumb"><LayoutGrid size={30} /></span><b>{t.name}</b><small>{t.description}</small></button>
        </article>)}</div>
      </>}
      {section === "experiences" && <>
        <h2>My Experiences</h2>
        <p className="home-empty">Roblox sign-in is not available yet. You can open a .rbxl file with “Open file”.</p>
      </>}
    </section>
    <input ref={fileRef} type="file" hidden onChange={e => openFile(e.target.files?.[0])} />
  </main>;
}
