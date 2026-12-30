import { invoke, isTauri } from "@tauri-apps/api/core";
import type { SceneNode, Script, Vec3 } from "./types";

export type Project = { id: string; name: string; nodes: SceneNode[]; scripts: Script[] };
export type Entry = { id: string; name: string; updated: number; count: number };

const INDEX = "dynoxstudio.projects.v1";
const LEGACY = "dynoxstudio.autosave.v1";
const key = (id: string) => `dynoxstudio.project.${id}`;
const vec = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
const part = (name: string, position: Vec3, scale: Vec3, color?: string): SceneNode =>
  ({ id: `part-${crypto.randomUUID()}`, name, kind: "Part", position, rotation: vec(0, 0, 0), scale, color });

export const templates: { name: string; description: string; nodes: () => SceneNode[] }[] = [
  { name: "Baseplate", description: "A large flat base", nodes: () => [part("Baseplate", vec(0, -1, 0), vec(64, 1, 64), "#63676e")] },
  { name: "Empty", description: "Nothing in the scene", nodes: () => [] },
  { name: "Obby", description: "Starting platforms for an obstacle course", nodes: () => [
    part("Start", vec(0, 0, 0), vec(8, 1, 8), "#4caf50"),
    ...[1, 2, 3, 4].map(i => part(`Step ${i}`, vec(0, i, -7 * i), vec(3, 1, 3), "#e0a33c")),
    part("Finish", vec(0, 5, -36), vec(8, 1, 8), "#e34a65"),
  ] },
];

export function listProjects(): Entry[] {
  try {
    const legacy = localStorage.getItem(LEGACY);
    if (legacy) {
      const data = parseProject(legacy);
      saveProject(data);
      localStorage.removeItem(LEGACY);
    }
  } catch { /* an unreadable old autosave stays where it is */ }
  try {
    return (JSON.parse(localStorage.getItem(INDEX) ?? "[]") as Entry[]).sort((a, b) => b.updated - a.updated);
  } catch { return []; }
}

/** Throws when the device has no room for the project. */
export function saveProject(project: Project) {
  localStorage.setItem(key(project.id), JSON.stringify({ format: "dynox-project", version: 1, name: project.name, nodes: project.nodes, scripts: project.scripts }));
  const others = (JSON.parse(localStorage.getItem(INDEX) ?? "[]") as Entry[]).filter(entry => entry.id !== project.id);
  localStorage.setItem(INDEX, JSON.stringify([{ id: project.id, name: project.name, updated: Date.now(), count: project.nodes.length }, ...others]));
}

export function readProject(id: string): Project {
  const raw = localStorage.getItem(key(id));
  if (!raw) throw new Error("Project not found");
  return { ...parseProject(raw), id };
}

export function deleteProject(id: string) {
  localStorage.removeItem(key(id));
  localStorage.setItem(INDEX, JSON.stringify(listProjects().filter(entry => entry.id !== id)));
}

export function newProject(name: string, nodes: SceneNode[], scripts: Script[] = []): Project {
  return { id: crypto.randomUUID(), name, nodes, scripts };
}

function parseProject(raw: string): Project {
  const data = JSON.parse(raw) as { format?: string; version?: number; name?: string; nodes?: SceneNode[]; scripts?: Script[] };
  const isVec = (v: unknown) => !!v && ["x", "y", "z"].every(axis => Number.isFinite((v as Record<string, unknown>)[axis]));
  if (data.format !== "dynox-project" || !Array.isArray(data.nodes) ||
      !data.nodes.every(n => n && typeof n.id === "string" && typeof n.name === "string" && isVec(n.position) && isVec(n.rotation) && isVec(n.scale))) {
    throw new Error("Invalid or unsupported .dynox file");
  }
  const scripts = Array.isArray(data.scripts) && data.scripts.every(s => s && typeof s.id === "string" && typeof s.name === "string" && typeof s.source === "string") ? data.scripts : [];
  return newProject(data.name?.trim() || "Imported Project", data.nodes, scripts);
}

type Place = {
  parts: { name: string; position: Vec3; rotation: Vec3; scale: Vec3; color: string | null }[];
  scripts: { name: string; source: string }[];
  skipped: number;
};

export async function importFile(file: File): Promise<{ project: Project; notice: string }> {
  if (!/\.(rbxlx?|rbxmx?)$/i.test(file.name)) return { project: parseProject(await file.text()), notice: "Project opened" };
  if (!isTauri()) throw new Error("Roblox files can only be opened in the native app");
  const place = await invoke<Place>("import_place", new Uint8Array(await file.arrayBuffer()));
  const nodes = place.parts.map(p => ({ ...part(p.name, p.position, p.scale, p.color ?? undefined), rotation: p.rotation }));
  const scripts = place.scripts.map(s => ({ id: `script-${crypto.randomUUID()}`, ...s }));
  const notice = `Imported ${nodes.length} parts and ${scripts.length} scripts` + (place.skipped ? ` · ${place.skipped} parts over the limit were left out` : "");
  return { project: newProject(file.name.replace(/\.\w+$/, ""), nodes, scripts), notice };
}
