import { create } from "zustand";
import type { SceneNode, Vec3 } from "./types";

type EditorState = { nodes: SceneNode[]; selectedId: string | null; addPart: () => void; select: (id: string) => void; rename: (id: string, name: string) => void; setPosition: (id: string, axis: keyof Vec3, value: number) => void; };
const initial: SceneNode[] = [{ id: "part-base", name: "BasePart", kind: "Part", position: { x: 0, y: 0, z: 0 } }];
export const useEditorStore = create<EditorState>((set) => ({
  nodes: initial, selectedId: "part-base",
  addPart: () => set((s) => { const id = `part-${crypto.randomUUID()}`; return { nodes: [...s.nodes, { id, name: `Part ${s.nodes.length + 1}`, kind: "Part", position: { x: 0, y: 2, z: 0 } }], selectedId: id }; }),
  select: (id) => set({ selectedId: id }),
  rename: (id, name) => set((s) => ({ nodes: s.nodes.map(n => n.id === id ? { ...n, name } : n) })),
  setPosition: (id, axis, value) => set((s) => ({ nodes: s.nodes.map(n => n.id === id ? { ...n, position: { ...n.position, [axis]: value } } : n) })),
}));
