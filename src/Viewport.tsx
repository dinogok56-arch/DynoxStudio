import { useEffect, useRef } from "react";
import * as THREE from "three";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import { flyInput } from "./flyInput";
import { useEditorStore } from "./store";

function canvasTexture(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const box = new THREE.BoxGeometry(1, 1, 1);

export default function Viewport({ snap, focusSignal }: { snap: boolean; focusSignal: number }) {
  const gizmoRef = useRef<TransformControls | null>(null);
  const targetRef = useRef(new THREE.Vector3());
  const refreshRef = useRef<() => void>(() => {});
  const floorRef = useRef<THREE.Mesh | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const meshes = useRef(new Map<string, THREE.Mesh>());
  const sceneRef = useRef<THREE.Scene | null>(null);
  const nodes = useEditorStore(s => s.nodes);
  const selectedId = useEditorStore(s => s.selectedId);
  const select = useEditorStore(s => s.select);
  const mode = useEditorStore(s => s.transformMode);
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const scene = new THREE.Scene();
    const sky = canvasTexture(2, 256, g => {
      const gradient = g.createLinearGradient(0, 0, 0, 256);
      gradient.addColorStop(0, "#4f9fd8");
      gradient.addColorStop(1, "#c3dbe8");
      g.fillStyle = gradient;
      g.fillRect(0, 0, 2, 256);
    });
    scene.background = sky;
    sceneRef.current = scene;
    const camera = new THREE.PerspectiveCamera(55, 1, 0.5, 5000);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    el.appendChild(renderer.domElement);
    renderer.shadowMap.enabled = true;
    const tiles = canvasTexture(128, 128, g => {
      g.fillStyle = "#6f747c"; g.fillRect(0, 0, 128, 128);
      g.fillStyle = "#777c84"; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64);
      g.strokeStyle = "#858a92"; g.lineWidth = 2; g.strokeRect(0, 0, 128, 128);
    });
    tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping;
    tiles.repeat.set(128, 128);
    tiles.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(512, 512), new THREE.MeshStandardMaterial({ map: tiles, roughness: 1 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.501;
    floor.receiveShadow = true;
    scene.add(floor);
    floorRef.current = floor;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x657080, 2));
    const sun = new THREE.DirectionalLight(0xffffff, 2);
    sun.position.set(5, 10, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30 });
    scene.add(sun);

    const target = targetRef.current;
    let radius = 14.6, theta = 0.67, phi = 1.07;
    const updateCamera = () => {
      camera.position.set(target.x + radius * Math.sin(phi) * Math.sin(theta), target.y + radius * Math.cos(phi), target.z + radius * Math.sin(phi) * Math.cos(theta));
      camera.lookAt(target);
    };
    // Start the camera on whatever the place contains.
    const bounds = new THREE.Box3();
    useEditorStore.getState().nodes.forEach(n => bounds.expandByPoint(new THREE.Vector3(n.position.x, n.position.y, n.position.z)));
    if (bounds.isEmpty()) target.set(0, 0, 0);
    else {
      bounds.getCenter(target);
      radius = THREE.MathUtils.clamp(bounds.getSize(new THREE.Vector3()).length(), 14.6, 300);
    }
    updateCamera();

    const gizmo = new TransformControls(camera, renderer.domElement);
    scene.add(gizmo.getHelper());
    gizmoRef.current = gizmo;
    gizmo.addEventListener("mouseDown", () => useEditorStore.getState().checkpoint());
    gizmo.addEventListener("objectChange", () => {
      const mesh = gizmo.object;
      const id = selectedRef.current;
      if (!mesh || !id) return;
      const { x, y, z } = mesh.position;
      const degrees = THREE.MathUtils.radToDeg;
      useEditorStore.getState().setTransform(id, {
        position: { x, y, z },
        rotation: { x: degrees(mesh.rotation.x), y: degrees(mesh.rotation.y), z: degrees(mesh.rotation.z) },
        scale: { x: Math.max(0.05, mesh.scale.x), y: Math.max(0.05, mesh.scale.y), z: Math.max(0.05, mesh.scale.z) },
      });
    });
    refreshRef.current = updateCamera;
    let pointer: { x: number; y: number; button: number; id: number; touch: boolean } | null = null;
    let moved = false;
    const touches = new Map<number, { x: number; y: number }>();
    let pinch = 0;
    const spread = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    const down = (e: PointerEvent) => {
      if (e.pointerType === "touch") {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touches.size === 2) { pinch = spread(); pointer = null; renderer.domElement.setPointerCapture(e.pointerId); return; }
      }
      if (pointer || touches.size > 2) return;
      if (gizmo.dragging) return;
      pointer = { x: e.clientX, y: e.clientY, button: e.button, id: e.pointerId, touch: e.pointerType === "touch" };
      moved = false;
      renderer.domElement.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) {
        const next = spread();
        if (pinch > 0 && next > 0) { radius = THREE.MathUtils.clamp(radius * pinch / next, 2, 2000); updateCamera(); }
        pinch = next;
        return;
      }
      if (!pointer || pointer.id !== e.pointerId) return;
      const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y;
      if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
      if (pointer.button === 1) {
        const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0);
        const up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
        target.addScaledVector(right, -dx * 0.012).addScaledVector(up, dy * 0.012);
      } else {
        theta -= dx * 0.008;
        phi = THREE.MathUtils.clamp(phi - dy * 0.008, 0.12, Math.PI - 0.12);
      }
      updateCamera();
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
    const wheel = (e: WheelEvent) => { radius = THREE.MathUtils.clamp(radius * Math.exp(e.deltaY * 0.001), 2, 2000); updateCamera(); };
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
    let last = performance.now();
    const loop = (now: number) => {
      const step = Math.min((now - last) / 1000, 0.1) * 10;
      last = now;
      if (flyInput.x || flyInput.y || flyInput.up) {
        const forward = new THREE.Vector3(-Math.sin(theta), 0, -Math.cos(theta));
        const right = new THREE.Vector3(Math.cos(theta), 0, -Math.sin(theta));
        target.addScaledVector(forward, flyInput.y * step).addScaledVector(right, flyInput.x * step);
        target.y += flyInput.up * step;
        updateCamera();
      }
      renderer.render(scene, camera);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      renderer.domElement.removeEventListener("pointerdown", down);
      renderer.domElement.removeEventListener("pointermove", move);
      renderer.domElement.removeEventListener("pointerup", up);
      renderer.domElement.removeEventListener("pointercancel", up);
      renderer.domElement.removeEventListener("wheel", wheel);
      renderer.domElement.removeEventListener("contextmenu", context);
      meshes.current.forEach(mesh => { scene.remove(mesh); (mesh.material as THREE.Material).dispose(); });
      meshes.current.clear();
      gizmo.detach();
      gizmo.dispose();
      gizmoRef.current = null;
      floor.geometry.dispose();
      floor.material.dispose();
      tiles.dispose();
      sky.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      sceneRef.current = null;
    };
  }, [select]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const ids = new Set(nodes.map(node => node.id));
    meshes.current.forEach((mesh, id) => {
      if (!ids.has(id)) {
        scene.remove(mesh);
        (mesh.material as THREE.Material).dispose();
        meshes.current.delete(id);
      }
    });
    nodes.forEach(node => {
      let mesh = meshes.current.get(node.id);
      if (!mesh) {
        mesh = new THREE.Mesh(box, new THREE.MeshStandardMaterial({ roughness: 0.65 }));
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        scene.add(mesh);
        meshes.current.set(node.id, mesh);
      }
      mesh.position.set(node.position.x, node.position.y, node.position.z);
      mesh.rotation.set(THREE.MathUtils.degToRad(node.rotation.x), THREE.MathUtils.degToRad(node.rotation.y), THREE.MathUtils.degToRad(node.rotation.z));
      mesh.scale.set(node.scale.x, node.scale.y, node.scale.z);
      const material = mesh.material as THREE.MeshStandardMaterial;
      material.color.set(node.color ?? "#8c9db5");
      material.emissive.set(node.id === selectedId ? "#7a1f33" : "#000000");
    });
    const lowest = nodes.reduce((low, n) => Math.min(low, n.position.y - n.scale.y / 2), -0.5);
    if (floorRef.current) floorRef.current.position.y = lowest - 0.05;
  }, [nodes, selectedId]);

  useEffect(() => {
    const gizmo = gizmoRef.current;
    if (!gizmo) return;
    const mesh = selectedId ? meshes.current.get(selectedId) : undefined;
    if (mesh && mode !== "select") {
      gizmo.setMode(mode === "move" ? "translate" : mode);
      gizmo.attach(mesh);
    } else gizmo.detach();
    gizmo.setTranslationSnap(snap ? 1 : null);
    gizmo.setRotationSnap(snap ? Math.PI / 4 : null);
    gizmo.setScaleSnap(snap ? 0.25 : null);
  }, [nodes, selectedId, mode, snap]);

  useEffect(() => {
    const id = useEditorStore.getState().selectedId;
    const mesh = id ? meshes.current.get(id) : undefined;
    if (!focusSignal || !mesh) return;
    targetRef.current.copy(mesh.position);
    refreshRef.current();
  }, [focusSignal]);

  return <div className="viewport" ref={host}></div>;
}
