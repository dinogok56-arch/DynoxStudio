import { create } from "zustand";
import type { SceneNode, Vec3 } from "./types";
type TransformKey="position"|"rotation"|"scale";
type Snapshot={nodes:SceneNode[];selectedId:string|null};
type EditorState={nodes:SceneNode[];selectedId:string|null;transformMode:"select"|"move"|"rotate"|"scale";past:Snapshot[];future:Snapshot[];addPart:()=>void;select:(id:string|null)=>void;rename:(id:string,name:string)=>void;setVector:(id:string,key:TransformKey,axis:keyof Vec3,value:number,record?:boolean)=>void;checkpoint:()=>void;setTransform:(id:string,transform:Pick<SceneNode,"position"|"rotation"|"scale">)=>void;setTransformMode:(mode:EditorState["transformMode"])=>void;removeSelected:()=>void;duplicateSelected:()=>void;undo:()=>void;redo:()=>void;loadProject:(nodes:SceneNode[])=>void;};
const initial:SceneNode[]=[{id:"part-base",name:"BasePart",kind:"Part",position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0},scale:{x:1,y:1,z:1}}];
const snapshot=(s:EditorState):Snapshot=>({nodes:s.nodes.map(n=>({...n,position:{...n.position},rotation:{...n.rotation},scale:{...n.scale}})),selectedId:s.selectedId});
const history=(s:EditorState,patch:Partial<EditorState>)=>({past:[...s.past.slice(-39),snapshot(s)],future:[],...patch});
export const useEditorStore=create<EditorState>((set)=>({
 nodes:initial,selectedId:"part-base",transformMode:"select",past:[],future:[],
 addPart:()=>set(s=>{const id=`part-${crypto.randomUUID()}`;return history(s,{nodes:[...s.nodes,{id,name:`Part ${s.nodes.length+1}`,kind:"Part",position:{x:0,y:2,z:0},rotation:{x:0,y:0,z:0},scale:{x:1,y:1,z:1}}],selectedId:id});}),
 select:id=>set({selectedId:id}),
 rename:(id,name)=>set(s=>history(s,{nodes:s.nodes.map(n=>n.id===id?{...n,name}:n)})),
 setVector:(id,key,axis,value,record=true)=>set(s=>{const patch={nodes:s.nodes.map(n=>n.id===id?{...n,[key]:{...n[key],[axis]:value}}:n)};return record?history(s,patch):patch;}),
 checkpoint:()=>set(s=>history(s,{})),
 setTransform:(id,transform)=>set(s=>({nodes:s.nodes.map(n=>n.id===id?{...n,...transform}:n)})),
 setTransformMode:transformMode=>set({transformMode}),
 removeSelected:()=>set(s=>s.selectedId?history(s,{nodes:s.nodes.filter(n=>n.id!==s.selectedId),selectedId:null}):{}),
 duplicateSelected:()=>set(s=>{const n=s.nodes.find(x=>x.id===s.selectedId);if(!n)return{};const id=`part-${crypto.randomUUID()}`;return history(s,{nodes:[...s.nodes,{...n,id,name:`${n.name} Copy`,position:{...n.position,y:n.position.y+1}}],selectedId:id});}),
 undo:()=>set(s=>{const prev=s.past.at(-1);return prev?{nodes:prev.nodes,selectedId:prev.selectedId,past:s.past.slice(0,-1),future:[snapshot(s),...s.future]}:{};}),
 redo:()=>set(s=>{const next=s.future[0];return next?{nodes:next.nodes,selectedId:next.selectedId,past:[...s.past,snapshot(s)],future:s.future.slice(1)}:{};}),
 loadProject:nodes=>set({nodes:nodes.map(n=>({...n,rotation:n.rotation??{x:0,y:0,z:0},scale:n.scale??{x:1,y:1,z:1}})),selectedId:nodes[0]?.id??null,past:[],future:[]}),
}));
