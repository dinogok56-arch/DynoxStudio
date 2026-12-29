import { useEffect, useRef } from "react";
import * as THREE from "three";
import { useEditorStore } from "./store";

export default function Viewport() {
  const host = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const meshes = useRef(new Map<string, THREE.Mesh>());
  const nodes = useEditorStore(s => s.nodes);
  const selectedId = useEditorStore(s => s.selectedId);
  const select = useEditorStore(s => s.select);
  const mode = useEditorStore(s => s.transformMode);\n  const setVector = useEditorStore(s => s.setVector);\n  const modeRef = useRef(mode); modeRef.current = mode;\n  const selectedIdRef = useRef(selectedId); selectedIdRef.current = selectedId;

  useEffect(() => {
    const el = host.current; if (!el) return;
    const scene = new THREE.Scene(); scene.background = new THREE.Color("#171c25"); sceneRef.current = scene;
    const camera = new THREE.PerspectiveCamera(55, 1, .1, 1000); camera.position.set(8, 7, 10); camera.lookAt(0,0,0); cameraRef.current = camera;
    const renderer = new THREE.WebGLRenderer({antialias:true, powerPreference:"high-performance"}); renderer.setPixelRatio(Math.min(window.devicePixelRatio,2)); el.appendChild(renderer.domElement); rendererRef.current=renderer;
    scene.add(new THREE.GridHelper(40,40,0x465064,0x293241),new THREE.AxesHelper(3),new THREE.HemisphereLight(0xffffff,0x657080,2));
    const sun=new THREE.DirectionalLight(0xffffff,2);sun.position.set(5,10,6);scene.add(sun);
    const target=new THREE.Vector3(0,0,0); let radius= Math.sqrt(8*8+7*7+10*10), theta=Math.atan2(8,10), phi=Math.acos(7/radius);
    const updateCamera=()=>{camera.position.set(target.x+radius*Math.sin(phi)*Math.sin(theta),target.y+radius*Math.cos(phi),target.z+radius*Math.sin(phi)*Math.cos(theta));camera.lookAt(target);};
    let pointer: {x:number;y:number;button:number}|null=null; let moved=false;
    const down=(e:PointerEvent)=>{pointer={x:e.clientX,y:e.clientY,button:e.button};moved=false;renderer.domElement.setPointerCapture(e.pointerId);};
    const move=(e:PointerEvent)=>{if(!pointer)return;const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;if(Math.abs(dx)+Math.abs(dy)>2)moved=true;if(pointer.button===2||e.shiftKey){theta-=dx*.008;phi=Math.max(.12,Math.min(Math.PI-.12,phi+dy*.008));updateCamera();}else if(pointer.button===1){const right=new THREE.Vector3().setFromMatrixColumn(camera.matrix,0);const up=new THREE.Vector3().setFromMatrixColumn(camera.matrix,1);target.addScaledVector(right,-dx*.012).addScaledVector(up,dy*.012);updateCamera();}else if(pointer.button===0&&modeRef.current!=="select"&&selectedIdRef.current){const node=useEditorStore.getState().nodes.find(n=>n.id===selectedIdRef.current);if(node){if(modeRef.current==="move"){setVector(selectedIdRef.current,"position","x",node.position.x+dx*.02);setVector(selectedIdRef.current,"position","y",node.position.y-dy*.02);}else if(modeRef.current==="rotate"){setVector(selectedIdRef.current,"rotation","y",node.rotation.y+dx*.7);setVector(selectedIdRef.current,"rotation","x",node.rotation.x+dy*.7);}else{const factor=Math.max(.05,1+(-dy+dx)*.01);setVector(selectedIdRef.current,"scale","x",Math.max(.05,node.scale.x*factor));setVector(selectedId,"scale","y",Math.max(.05,node.scale.y*factor));setVector(selectedId,"scale","z",Math.max(.05,node.scale.z*factor));}}}pointer.x=e.clientX;pointer.y=e.clientY;};
    const up=(e:PointerEvent)=>{if(!pointer)return;if(!moved&&pointer.button===0){const rect=renderer.domElement.getBoundingClientRect();const mouse=new THREE.Vector2(((e.clientX-rect.left)/rect.width)*2-1,-((e.clientY-rect.top)/rect.height)*2+1);const ray=new THREE.Raycaster();ray.setFromCamera(mouse,camera);const hits=ray.intersectObjects([...meshes.current.values()]);const hit=hits[0]?.object as THREE.Mesh|undefined;const pair=[...meshes.current.entries()].find(([,mesh])=>mesh===hit);select(pair?.[0]??null);}pointer=null;};
    const wheel=(e:WheelEvent)=>{radius=Math.max(2,Math.min(80,radius*Math.exp(e.deltaY*.001)));updateCamera();};
    const context=(e:MouseEvent)=>e.preventDefault();
    renderer.domElement.addEventListener("pointerdown",down);renderer.domElement.addEventListener("pointermove",move);renderer.domElement.addEventListener("pointerup",up);renderer.domElement.addEventListener("wheel",wheel,{passive:true});renderer.domElement.addEventListener("contextmenu",context);
    const resize=()=>{const w=el.clientWidth,h=el.clientHeight;camera.aspect=w/Math.max(h,1);camera.updateProjectionMatrix();renderer.setSize(w,h);};const observer=new ResizeObserver(resize);observer.observe(el);resize();
    let raf=0;const loop=()=>{renderer.render(scene,camera);raf=requestAnimationFrame(loop);};loop();
    return()=>{cancelAnimationFrame(raf);observer.disconnect();renderer.domElement.removeEventListener("pointerdown",down);renderer.domElement.removeEventListener("pointermove",move);renderer.domElement.removeEventListener("pointerup",up);renderer.domElement.removeEventListener("wheel",wheel);renderer.domElement.removeEventListener("contextmenu",context);meshes.current.forEach(m=>{m.geometry.dispose();(m.material as THREE.Material).dispose();});meshes.current.clear();renderer.dispose();renderer.domElement.remove();sceneRef.current=null;cameraRef.current=null;rendererRef.current=null;};
  },[select]);

  useEffect(()=>{const scene=sceneRef.current;if(!scene)return;const ids=new Set(nodes.map(n=>n.id));meshes.current.forEach((mesh,id)=>{if(!ids.has(id)){scene.remove(mesh);mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();meshes.current.delete(id);}});
    nodes.forEach(node=>{let mesh=meshes.current.get(node.id);if(!mesh){mesh=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:0x8c9db5,roughness:.65}));mesh.userData.nodeId=node.id;scene.add(mesh);meshes.current.set(node.id,mesh);}mesh.position.set(node.position.x,node.position.y,node.position.z);mesh.rotation.set(THREE.MathUtils.degToRad(node.rotation.x),THREE.MathUtils.degToRad(node.rotation.y),THREE.MathUtils.degToRad(node.rotation.z));mesh.scale.set(node.scale.x,node.scale.y,node.scale.z);(mesh.material as THREE.MeshStandardMaterial).color.set(node.id===selectedId?0xe34a65:0x8c9db5);});
  },[nodes,selectedId]);
  return <div className="viewport" ref={host}><div className="viewport-hint">PERSPECTIVE · {mode.toUpperCase()} · RIGHT DRAG OR SHIFT+DRAG TO ORBIT · SCROLL TO ZOOM</div></div>;
}
