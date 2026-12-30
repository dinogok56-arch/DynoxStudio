export type Vec3 = { x: number; y: number; z: number };
export type SceneNode = { id: string; name: string; kind: "Part" | "Folder" | "Camera" | "Light"; position: Vec3; rotation: Vec3; scale: Vec3; color?: string };
export type Script = { id: string; name: string; source: string };
