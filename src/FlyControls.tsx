import { ChevronDown, ChevronUp } from "lucide-react";
import { useEffect, useState } from "react";
import { flyInput } from "./flyInput";

const RADIUS = 40;

export default function FlyControls() {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const reset = () => { flyInput.x = 0; flyInput.y = 0; setKnob({ x: 0, y: 0 }); };
  useEffect(() => () => { flyInput.x = 0; flyInput.y = 0; flyInput.up = 0; }, []);

  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    let x = e.clientX - rect.left - rect.width / 2, y = e.clientY - rect.top - rect.height / 2;
    const length = Math.hypot(x, y);
    if (length > RADIUS) { x *= RADIUS / length; y *= RADIUS / length; }
    flyInput.x = x / RADIUS;
    flyInput.y = -y / RADIUS;
    setKnob({ x, y });
  };
  const lift = (value: number) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => { e.currentTarget.setPointerCapture(e.pointerId); flyInput.up = value; },
    onPointerUp: () => { flyInput.up = 0; },
    onPointerCancel: () => { flyInput.up = 0; },
  });

  return <>
    <div className="joystick" onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={move} onPointerUp={reset} onPointerCancel={reset}>
      <div className="joystick-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
    <div className="lift"><button aria-label="Subir" {...lift(1)}><ChevronUp /></button><button aria-label="Bajar" {...lift(-1)}><ChevronDown /></button></div>
  </>;
}
