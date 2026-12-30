import { useEffect, useRef } from "react";
import * as THREE from "three";
import { useEditorStore } from "./store";

export default function Viewport() {
  const host = useRef<HTMLDivElement>(null);
  const meshes = useRef(new Map<string, THREE.Mesh>());
  const sceneRef = useRef<THREE.Scene | null>(null);
  const nodes = useEditorStore(s => s.nodes);
  const selectedId = useEditorStore(s => s.selectedId);
  const select = useEditorStore(s => s.select);
  const mode = useEditorStore(s => s.transformMode);
  const setVector = useEditorStore(s => s.setVector);
  const checkpoint = useEditorStore(s => s.checkpoint);
  const modeRef = useRef(mode);
  const selectedRef = useRef(selectedId);
  modeRef.current = mode;
  selectedRef.current = selectedId;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#171c25");
    sceneRef.current = scene;
    const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 1000);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    el.appendChild(renderer.domElement);
    scene.add(new THREE.GridHelper(40, 40, 0x465064, 0x293241));
    scene.add(new THREE.AxesHelper(3));
    scene.add(new THREE.HemisphereLight(0xffffff, 0x657080, 2));
    const sun = new THREE.DirectionalLight(0xffffff, 2);
    sun.position.set(5, 10, 6);
    scene.add(sun);

    const target = new THREE.Vector3();
    let radius = 14.6, theta = 0.67, phi = 1.07;
    const updateCamera = () => {
      camera.position.set(target.x + radius * Math.sin(phi) * Math.sin(theta), target.y + radius * Math.cos(phi), target.z + radius * Math.sin(phi) * Math.cos(theta));
      camera.lookAt(target);
    };
    updateCamera();
    let pointer: { x: number; y: number; button: number; id: number; touch: boolean } | null = null;
    let moved = false;
    let recorded = false;
    const touches = new Map<number, { x: number; y: number }>();
    let pinch = 0;
    const spread = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    const down = (e: PointerEvent) => {
      if (e.pointerType === "touch") {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touches.size === 2) { pinch = spread(); pointer = null; renderer.domElement.setPointerCapture(e.pointerId); return; }
      }
      if (pointer || touches.size > 2) return;
      recorded = false;
      pointer = { x: e.clientX, y: e.clientY, button: e.button, id: e.pointerId, touch: e.pointerType === "touch" };
      moved = false;
      renderer.domElement.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) {
        const next = spread();
        if (pinch > 0 && next > 0) { radius = THREE.MathUtils.clamp(radius * pinch / next, 2, 80); updateCamera(); }
        pinch = next;
        return;
      }
      if (!pointer || pointer.id !== e.pointerId) return;
      const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y;
      if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
      const currentMode = modeRef.current;
      const selected = selectedRef.current;
      if (pointer.touch && currentMode === "select") {
        theta -= dx * 0.008;
        phi = THREE.MathUtils.clamp(phi + dy * 0.008, 0.12, Math.PI - 0.12);
        updateCamera();
      } else if (pointer.button === 2 || e.shiftKey) {
        theta -= dx * 0.008;
        phi = THREE.MathUtils.clamp(phi + dy * 0.008, 0.12, Math.PI - 0.12);
        updateCamera();
      } else if (pointer.button === 1) {
        const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0);
        const up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
        target.addScaledVector(right, -dx * 0.012).addScaledVector(up, dy * 0.012);
        updateCamera();
      } else if (currentMode !== "select" && selected) {
        const node = useEditorStore.getState().nodes.find(n => n.id === selected);
        if (node && !recorded) { checkpoint(); recorded = true; }
        if (node && currentMode === "move") {
          setVector(selected, "position", "x", node.position.x + dx * 0.02, false);
          setVector(selected, "position", "y", node.position.y - dy * 0.02, false);
        } else if (node && currentMode === "rotate") {
          setVector(selected, "rotation", "y", node.rotation.y + dx * 0.7, false);
          setVector(selected, "rotation", "x", node.rotation.x + dy * 0.7, false);
        } else if (node && currentMode === "scale") {
          const factor = Math.max(0.05, 1 + (dx - dy) * 0.01);
          setVector(selected, "scale", "x", Math.max(0.05, node.scale.x * factor), false);
          setVector(selected, "scale", "y", Math.max(0.05, node.scale.y * factor), false);
          setVector(selected, "scale", "z", Math.max(0.05, node.scale.z * factor), false);
        }
      }
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    };
    const up = (e: PointerEvent) => {
      touches.delete(e.pointerId);
      if (!pointer || pointer.id !== e.pointerId) return;
      if (!moved && pointer.button === 0) {
        const rect = renderer.domElement.getBoundingClientRect();
        const mouse = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
        const ray = new THREE.Raycaster();
        ray.setFromCamera(mouse, camera);
        const hit = ray.intersectObjects([...meshes.current.values()])[0]?.object;
        const entry = [...meshes.current.entries()].find(([, mesh]) => mesh === hit);
        select(entry?.[0] ?? null);
      }
      pointer = null;
    };
    const wheel = (e: WheelEvent) => { radius = THREE.MathUtils.clamp(radius * Math.exp(e.deltaY * 0.001), 2, 80); updateCamera(); };
    const context = (e: MouseEvent) => e.preventDefault();
    renderer.domElement.addEventListener("pointerdown", down);
    renderer.domElement.addEventListener("pointermove", move);
    renderer.domElement.addEventListener("pointerup", up);
    renderer.domElement.addEventListener("pointercancel", up);
    renderer.domElement.addEventListener("wheel", wheel, { passive: true });
    renderer.domElement.addEventListener("contextmenu", context);
    const resize = () => { const w = el.clientWidth, h = el.clientHeight; camera.aspect = w / Math.max(h, 1); camera.updateProjectionMatrix(); renderer.setSize(w, h); };
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();
    let raf = 0;
    const loop = () => { renderer.render(scene, camera); raf = requestAnimationFrame(loop); };
    loop();
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      renderer.domElement.removeEventListener("pointerdown", down);
      renderer.domElement.removeEventListener("pointermove", move);
      renderer.domElement.removeEventListener("pointerup", up);
      renderer.domElement.removeEventListener("pointercancel", up);
      renderer.domElement.removeEventListener("wheel", wheel);
      renderer.domElement.removeEventListener("contextmenu", context);
      meshes.current.forEach(mesh => { scene.remove(mesh); mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); });
      meshes.current.clear();
      renderer.dispose();
      renderer.domElement.remove();
      sceneRef.current = null;
    };
  }, [select, setVector, checkpoint]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const ids = new Set(nodes.map(node => node.id));
    meshes.current.forEach((mesh, id) => {
      if (!ids.has(id)) {
        scene.remove(mesh);
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
        meshes.current.delete(id);
      }
    });
    nodes.forEach(node => {
      let mesh = meshes.current.get(node.id);
      if (!mesh) {
        mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x8c9db5, roughness: 0.65 }));
        scene.add(mesh);
        meshes.current.set(node.id, mesh);
      }
      mesh.position.set(node.position.x, node.position.y, node.position.z);
      mesh.rotation.set(THREE.MathUtils.degToRad(node.rotation.x), THREE.MathUtils.degToRad(node.rotation.y), THREE.MathUtils.degToRad(node.rotation.z));
      mesh.scale.set(node.scale.x, node.scale.y, node.scale.z);
      (mesh.material as THREE.MeshStandardMaterial).color.set(node.id === selectedId ? 0xe34a65 : 0x8c9db5);
    });
  }, [nodes, selectedId]);

  return <div className="viewport" ref={host}><div className="viewport-hint">PERSPECTIVE · {mode.toUpperCase()} · TOUCH DRAG TO ORBIT IN SELECT MODE</div></div>;
}
