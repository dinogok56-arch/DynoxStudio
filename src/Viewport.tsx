import { useEffect, useRef } from "react";
import * as THREE from "three";
import { useEditorStore } from "./store";

export default function Viewport() {
  const host = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const meshes = useRef(new Map<string, THREE.Mesh>());
  const nodes = useEditorStore(s => s.nodes);
  const selectedId = useEditorStore(s => s.selectedId);
  useEffect(() => {
    if (!host.current) return;
    const scene = new THREE.Scene(); scene.background = new THREE.Color("#171c25"); sceneRef.current = scene;
    const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 1000); camera.position.set(8, 7, 10); camera.lookAt(0, 0, 0);
    const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); host.current.appendChild(renderer.domElement);
    scene.add(new THREE.GridHelper(30, 30, 0x465064, 0x293241)); scene.add(new THREE.AxesHelper(3)); scene.add(new THREE.HemisphereLight(0xffffff, 0x657080, 2));
    const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(5, 10, 6); scene.add(sun);
    const resize = () => { if (!host.current) return; const w = host.current.clientWidth, h = host.current.clientHeight; camera.aspect = w / Math.max(h, 1); camera.updateProjectionMatrix(); renderer.setSize(w, h); };
    const observer = new ResizeObserver(resize); observer.observe(host.current); resize();
    let raf = 0; const loop = () => { renderer.render(scene, camera); raf = requestAnimationFrame(loop); }; loop();
    return () => { cancelAnimationFrame(raf); observer.disconnect(); meshes.current.forEach(m => { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }); meshes.current.clear(); renderer.dispose(); renderer.domElement.remove(); sceneRef.current = null; };
  }, []);
  useEffect(() => { const scene = sceneRef.current; if (!scene) return; const ids = new Set(nodes.map(n => n.id));
    meshes.current.forEach((mesh, id) => { if (!ids.has(id)) { scene.remove(mesh); mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); meshes.current.delete(id); } });
    nodes.forEach(node => { let mesh = meshes.current.get(node.id); if (!mesh) { mesh = new THREE.Mesh(new THREE.BoxGeometry(1,1,1), new THREE.MeshStandardMaterial({ color: 0x8c9db5, roughness: .65 })); scene.add(mesh); meshes.current.set(node.id, mesh); } mesh.position.set(node.position.x,node.position.y,node.position.z); (mesh.material as THREE.MeshStandardMaterial).color.set(node.id === selectedId ? 0xe34a65 : 0x8c9db5); });
  }, [nodes, selectedId]);
  return <div className="viewport" ref={host}><div className="viewport-hint">PERSPECTIVE · 3D SCENE</div></div>;
}
