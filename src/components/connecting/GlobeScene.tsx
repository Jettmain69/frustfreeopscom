import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html, Line, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import logoIcon from "@/assets/logo-icon.svg";
import { arcPoints, latLngToVec, vecToLatLng, type ArcStyle, type Vec3 } from "@/lib/connecting/geo";
import { loadLand, type Land } from "./land";

export type GlobeSelection = { type: "task" | "country" | "connection"; id: string };
export type GlobeMarker = { id: string; kind: "task" | "worker" | "client"; lat: number; lng: number; color: string; count?: number; label?: string; dim?: boolean; select: GlobeSelection };
export type GlobeArc = { id: string; from: Vec3; to: Vec3; color: string; style: ArcStyle; dim?: boolean; selected?: boolean; select?: GlobeSelection; replay?: number };
export type GlobeRipple = { id: string; lat: number; lng: number; color: string };
export type GlobeApi = { zoom: (factor: number) => void; reset: () => void; nudge: (lng: number, lat: number) => void };
export type GlobeQuality = "high" | "standard" | "reduced";
type Props = {
  markers: GlobeMarker[]; arcs: GlobeArc[]; ripples: GlobeRipple[]; hub: Vec3 | null;
  /** Where the camera should travel; a new `key` starts a new trip. */
  focus: { lat: number; lng: number; close?: boolean; regional?: boolean; key: string } | null;
  selectedCountry: string | null; autoRotate: boolean; motion: boolean; quality: GlobeQuality;
  apiRef: MutableRefObject<GlobeApi | null>;
  /** Inside a scrolling page: the wheel and vertical swipes scroll the page; zoom is by the buttons only. */
  passive?: boolean;
  /** Stops drawing while the globe is off-screen or the tab is hidden. */
  paused?: boolean;
  onPick: (selection: GlobeSelection | null) => void; onHover: (code: string | null) => void; onInteract: () => void;
};

const FOV = 35, MIN_DISTANCE = 1.55;
/** Camera distance at which the whole sphere fills about three quarters of the shorter side. */
const fitDistance = (aspect: number) => { const t = 0.76 * Math.tan((FOV * Math.PI) / 360) * Math.min(1, aspect); return Math.sqrt(1 + 1 / (t * t)); };
const v3 = (p: Vec3) => new THREE.Vector3(p[0], p[1], p[2]);

const OCEAN = {
  vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `varying vec3 vN; varying vec3 vV; void main(){ float f = 1.0 - clamp(dot(vN, vV), 0.0, 1.0); float lit = clamp(dot(vN, normalize(vec3(-0.45, 0.55, 0.7))), 0.0, 1.0); vec3 gold = vec3(1.0, 0.70, 0.10); vec3 col = vec3(0.016, 0.016, 0.018) + vec3(0.03, 0.026, 0.02) * lit + gold * (pow(f, 3.4) * 0.5 + smoothstep(0.88, 0.995, f) * 1.4); gl_FragColor = vec4(col, 1.0); }`,
};
const ATMOSPHERE = {
  vertexShader: `varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `varying vec3 vN; void main(){ float d = clamp(-vN.z / 0.5, 0.0, 1.0); float i = pow(d, 2.8) * 0.8; gl_FragColor = vec4(vec3(1.0, 0.64, 0.10) * i, i); }`,
};
const DOTS = {
  vertexShader: `attribute float aSeed; attribute float aCountry; uniform float uTime; uniform float uSize; uniform float uHover; uniform float uSelected; uniform float uMotion; varying float vAlpha; varying float vMix;
    void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vec3 n = normalize(normalMatrix * normalize(position)); float facing = clamp(dot(n, normalize(-mv.xyz)), 0.0, 1.0);
      float tw = 0.86 + 0.14 * sin(uTime * 0.7 + aSeed * 40.0) * uMotion;
      float hl = (aCountry > 0.5 && abs(aCountry - uSelected) < 0.5 ? 0.9 : 0.0) + (aCountry > 0.5 && abs(aCountry - uHover) < 0.5 ? 0.45 : 0.0);
      vAlpha = (0.72 + 0.5 * aSeed) * tw * (0.85 + 0.7 * pow(1.0 - facing, 2.0)) + hl; vMix = aSeed * 0.6 + hl;
      gl_PointSize = uSize * (1.0 + hl * 0.3) / -mv.z; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `varying float vAlpha; varying float vMix; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.12, d); vec3 col = mix(vec3(1.0, 0.70, 0.02), vec3(1.0, 0.92, 0.66), clamp(vMix, 0.0, 1.0)); gl_FragColor = vec4(col, a * min(vAlpha, 1.6)); }`,
};
const MARKERS = {
  vertexShader: `attribute vec3 aColor; attribute float aPhase; attribute float aKind; attribute float aDim; uniform float uPx; varying vec3 vColor; varying float vPhase; varying float vKind; varying float vDim;
    void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vColor = aColor; vPhase = aPhase; vKind = aKind; vDim = aDim; gl_PointSize = uPx * clamp(4.4 / -mv.z, 0.85, 1.9); gl_Position = projectionMatrix * mv; }`,
  // Task: expanding radar ring. Client: slow soft pulse. Worker: breathing glow.
  fragmentShader: `uniform float uTime; uniform float uMotion; varying vec3 vColor; varying float vPhase; varying float vKind; varying float vDim;
    void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; float core = smoothstep(0.24, 0.10, d); float halo = exp(-d * d * 7.0) * 0.55;
      float speed = vKind < 0.5 ? 0.55 : 0.3; float t = fract(uTime * speed + vPhase); float ring = smoothstep(0.08, 0.0, abs(d - t * 0.95)) * (1.0 - t) * (vKind < 0.5 ? 0.95 : 0.55) * uMotion;
      float breath = vKind > 1.5 ? 0.75 + 0.45 * sin(uTime * 1.4 + vPhase * 6.28) * uMotion : 1.0; if (vKind > 1.5) ring = 0.0;
      float a = (core + halo * breath + ring) * (1.0 - 0.75 * vDim); gl_FragColor = vec4(mix(vColor, vec3(1.0), core * 0.65), a); }`,
};

function graticule() {
  const pts: number[] = [], push = (a: Vec3, b: Vec3) => pts.push(...a, ...b);
  for (let lat = -75; lat <= 75; lat += 15) for (let lng = -180; lng < 180; lng += 3) push(latLngToVec(lat, lng, 1.001), latLngToVec(lat, lng + 3, 1.001));
  for (let lng = -180; lng < 180; lng += 15) for (let lat = -87; lat < 87; lat += 3) push(latLngToVec(lat, lng, 1.001), latLngToVec(lat + 3, lng, 1.001));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  return g;
}

const DASH: Partial<Record<ArcStyle, [number, number]>> = { dotted: [0.012, 0.022], dashed: [0.05, 0.04], suspended: [0.025, 0.05] };
const PARTICLES: Partial<Record<ArcStyle, number>> = { solid: 2, returning: 2, stream: 7, dotted: 1 };

const REPLAY_SECONDS = 2.8;
function Arc({ arc, motion, onPick }: { arc: GlobeArc; motion: boolean; onPick: Props["onPick"] }) {
  const points = useMemo(() => arcPoints(arc.from, arc.to), [arc.from, arc.to]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const line = useRef<any>(null), glow = useRef<any>(null);
  const head = useRef<THREE.Mesh>(null), replayStart = useRef<number | null>(null);
  const dash = DASH[arc.style], base = arc.dim ? 0.12 : arc.selected ? 1 : 0.85;
  // A replay redraws the line from the worker to the client; -1 means "start on the next frame".
  useEffect(() => { if (arc.replay) replayStart.current = -1; }, [arc.replay]);
  useFrame(({ clock }, delta) => {
    const m = line.current?.material;
    if (!m) return;
    if (replayStart.current !== null) {
      if (replayStart.current < 0) replayStart.current = clock.elapsedTime;
      const raw = motion ? Math.min(1, (clock.elapsedTime - replayStart.current) / REPLAY_SECONDS) : 1, p = raw * raw * (3 - 2 * raw);
      const done = raw >= 1, at = Math.max(1, Math.round(p * (points.length - 1)));
      for (const l of [line.current, glow.current]) if (l?.geometry) l.geometry.instanceCount = done ? Infinity : at;
      if (head.current) { head.current.visible = !done; head.current.position.set(...points[at]); head.current.scale.setScalar(1 + 0.35 * Math.sin(clock.elapsedTime * 14)); }
      if (done) replayStart.current = null;
    }
    if (!motion) return;
    if (dash && arc.style !== "suspended") m.dashOffset -= delta * (arc.style === "dotted" ? 0.05 : 0.02);
    if (arc.style === "breathing") m.opacity = base * (0.55 + 0.45 * Math.sin(clock.elapsedTime * 1.3));
  });
  return (<>
    <Line ref={glow} points={points} color={arc.color} lineWidth={arc.selected ? 6 : 4.5} transparent opacity={base * 0.14} depthWrite={false} raycast={() => null} />
    <Line ref={line} points={points} color={arc.color} lineWidth={arc.selected ? 2.4 : 1.5} transparent opacity={base} depthWrite={false} dashed={Boolean(dash)} dashSize={dash?.[0]} gapSize={dash?.[1]}
      onClick={arc.select ? (e: ThreeEvent<MouseEvent>) => { if (e.delta > 5) return; e.stopPropagation(); onPick(arc.select!); } : undefined} raycast={arc.select ? undefined : () => null} />
    <mesh ref={head} visible={false} raycast={() => null}><sphereGeometry args={[0.014, 16, 16]} /><meshBasicMaterial color="#FFF1BF" transparent depthWrite={false} blending={THREE.AdditiveBlending} /></mesh>
  </>);
}

function Ripple({ ripple, motion }: { ripple: GlobeRipple; motion: boolean }) {
  const mesh = useRef<THREE.Mesh>(null), position = useMemo(() => v3(latLngToVec(ripple.lat, ripple.lng, 1.012)), [ripple.lat, ripple.lng]);
  useEffect(() => { mesh.current?.lookAt(position.clone().multiplyScalar(2)); }, [position]);
  useFrame(({ clock }) => {
    if (!mesh.current) return;
    const t = motion ? (clock.elapsedTime * 0.55) % 1 : 0.6;
    mesh.current.scale.setScalar(0.03 + t * 0.13);
    (mesh.current.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.9;
  });
  return <mesh ref={mesh} position={position} raycast={() => null}><ringGeometry args={[0.86, 1, 64]} /><meshBasicMaterial color={ripple.color} transparent depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} /></mesh>;
}

function Scene({ markers, arcs, ripples, hub, focus, selectedCountry, autoRotate, motion, apiRef, passive, onPick, onHover, onInteract, onReady }: Props & { onReady: () => void }) {
  const { camera, size, gl, raycaster } = useThree();
  const controls = useRef<OrbitControlsImpl>(null);
  const [land, setLand] = useState<Land | null>(null);
  const travel = useRef<THREE.Vector3 | null>(null), distance = useRef<number | null>(null), zoomed = useRef(false), ready = useRef(false), hovered = useRef<string | null>(null);
  const labels = useRef(new Map<string, HTMLDivElement>());
  const fit = fitDistance(size.width / Math.max(1, size.height));

  useEffect(() => { let alive = true; void loadLand().then(l => { if (alive) setLand(l); }); return () => { alive = false; }; }, []);
  useEffect(() => { raycaster.params.Line2 = { threshold: 9 }; }, [raycaster]);
  // Keep the whole sphere in view when the window changes shape, unless the member has zoomed.
  useEffect(() => { if (!zoomed.current) camera.position.setLength(fit); }, [fit, camera]);

  const dotMaterial = useMemo(() => new THREE.ShaderMaterial({ ...DOTS, uniforms: { uTime: { value: 0 }, uSize: { value: 8 }, uHover: { value: 0 }, uSelected: { value: 0 }, uMotion: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), []);
  const markerMaterial = useMemo(() => new THREE.ShaderMaterial({ ...MARKERS, uniforms: { uTime: { value: 0 }, uPx: { value: 30 }, uMotion: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), []);
  const particleMaterial = useMemo(() => new THREE.PointsMaterial({ size: 5, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), []);
  const grid = useMemo(graticule, []);
  const dotGeometry = useMemo(() => {
    if (!land) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(land.positions, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(land.seeds, 1));
    g.setAttribute("aCountry", new THREE.BufferAttribute(land.ids, 1));
    return g;
  }, [land]);
  const markerVectors = useMemo(() => markers.map(m => v3(latLngToVec(m.lat, m.lng, 1)).normalize()), [markers]);
  const markerGeometry = useMemo(() => {
    const g = new THREE.BufferGeometry(), n = markers.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), phase = new Float32Array(n), kind = new Float32Array(n), dim = new Float32Array(n), c = new THREE.Color();
    markers.forEach((m, i) => { pos.set(latLngToVec(m.lat, m.lng, 1.012), i * 3); c.set(m.color); col.set([c.r, c.g, c.b], i * 3); phase[i] = (i * 0.37) % 1; kind[i] = m.kind === "task" ? 0 : m.kind === "client" ? 1 : 2; dim[i] = m.dim ? 1 : 0; });
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aColor", new THREE.BufferAttribute(col, 3)); g.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1)); g.setAttribute("aKind", new THREE.BufferAttribute(kind, 1)); g.setAttribute("aDim", new THREE.BufferAttribute(dim, 1));
    return g;
  }, [markers]);
  // Travelling lights: one batched cloud for every arc, positions rewritten each frame.
  const flow = useMemo(() => {
    const items = arcs.filter(a => !a.dim && PARTICLES[a.style]).slice(0, 40).map(a => ({ points: arcPoints(a.from, a.to), count: PARTICLES[a.style]!, reverse: a.style === "returning", speed: a.style === "stream" ? 0.32 : 0.16, color: new THREE.Color(a.style === "stream" ? "#FFE6A3" : a.color) }));
    const total = items.reduce((n, a) => n + a.count, 0), g = new THREE.BufferGeometry(), col = new Float32Array(total * 3);
    let i = 0;
    for (const a of items) for (let k = 0; k < a.count; k++, i++) col.set([a.color.r, a.color.g, a.color.b], i * 3);
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(total * 3), 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return { items, g, total };
  }, [arcs]);
  useEffect(() => () => { grid.dispose(); dotMaterial.dispose(); markerMaterial.dispose(); particleMaterial.dispose(); }, [grid, dotMaterial, markerMaterial, particleMaterial]);
  useEffect(() => () => dotGeometry?.dispose(), [dotGeometry]);
  useEffect(() => () => markerGeometry.dispose(), [markerGeometry]);
  useEffect(() => () => flow.g.dispose(), [flow]);

  useEffect(() => {
    if (!focus) return;
    const lat = Math.max(-62, Math.min(62, focus.lat));
    travel.current = v3(latLngToVec(lat, focus.lng, 1)).normalize();
    distance.current = focus.regional ? 1.7 : focus.close ? Math.min(fit, 3.3) : Math.min(fit, Math.max(camera.position.length(), 3.2));
    if (focus.close) zoomed.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.key]);

  useEffect(() => {
    const clampDistance = (d: number) => Math.max(MIN_DISTANCE, Math.min(fit * 1.08, d));
    apiRef.current = {
      zoom: factor => { zoomed.current = true; distance.current = clampDistance((distance.current ?? camera.position.length()) * factor); },
      reset: () => { zoomed.current = false; distance.current = fit; travel.current = v3(latLngToVec(18, vecToLatLng([camera.position.x, camera.position.y, camera.position.z])[1], 1)).normalize(); },
      nudge: (lng, lat) => { const [a, b] = vecToLatLng([camera.position.x, camera.position.y, camera.position.z]); travel.current = v3(latLngToVec(Math.max(-62, Math.min(62, a + lat)), b + lng, 1)).normalize(); },
    };
    // Wheel and trackpad pinch: scaled by how far the wheel moved, so one flick cannot slam to the limit; the page never scrolls.
    const el = gl.domElement.parentElement;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault(); e.stopPropagation();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      zoomed.current = true; distance.current = clampDistance((distance.current ?? camera.position.length()) * Math.exp(dy * 0.0015));
    };
    if (!passive) el?.addEventListener("wheel", onWheel, { passive: false, capture: true });
    return () => { el?.removeEventListener("wheel", onWheel, { capture: true }); apiRef.current = null; };
  }, [apiRef, camera, fit, gl, passive]);

  useFrame(({ clock }, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05), t = clock.elapsedTime;
    dotMaterial.uniforms.uTime.value = t; markerMaterial.uniforms.uTime.value = t;
    dotMaterial.uniforms.uMotion.value = markerMaterial.uniforms.uMotion.value = motion ? 1 : 0;
    // The controls claim every touch gesture; inside a scrolling page vertical swipes must still scroll it.
    if (passive && gl.domElement.style.touchAction !== "pan-y") gl.domElement.style.touchAction = "pan-y";
    const ratio = gl.getPixelRatio();
    dotMaterial.uniforms.uSize.value = size.height * ratio * 0.0128; markerMaterial.uniforms.uPx.value = 30 * ratio; particleMaterial.size = 5 * ratio;
    dotMaterial.uniforms.uSelected.value = land?.indexOf(selectedCountry) ?? 0;
    const ease = motion ? 1 - Math.exp(-delta * 3.2) : 1;
    if (distance.current !== null) {
      const now = camera.position.length(), next = now + (distance.current - now) * ease;
      camera.position.setLength(next);
      if (Math.abs(next - distance.current) < 0.002) distance.current = null;
    }
    if (travel.current) {
      const length = camera.position.length(), dir = camera.position.clone().normalize(), angle = dir.angleTo(travel.current);
      if (angle < 0.004) travel.current = null;
      else { const q = new THREE.Quaternion().setFromUnitVectors(dir, travel.current); camera.position.copy(dir.applyQuaternion(new THREE.Quaternion().slerp(q, ease)).multiplyScalar(length)); }
    }
    if (controls.current) { controls.current.autoRotate = autoRotate && motion && !travel.current; controls.current.update(); }
    // Travelling lights along the arcs.
    if (flow.total) {
      const attr = flow.g.getAttribute("position") as THREE.BufferAttribute;
      let i = 0;
      for (const a of flow.items) for (let k = 0; k < a.count; k++, i++) {
        let u = ((motion ? t * a.speed : 0.5) + k / a.count) % 1; if (a.reverse) u = 1 - u;
        const p = a.points[Math.min(a.points.length - 1, Math.floor(u * (a.points.length - 1)))];
        attr.setXYZ(i, p[0], p[1], p[2]);
      }
      attr.needsUpdate = true;
    }
    // Labels fade out as their marker turns to the far side.
    const view = camera.position.clone().normalize();
    markers.forEach((m, i) => { const el = labels.current.get(m.id); if (el) el.style.opacity = markerVectors[i].dot(view) > 0.28 ? (m.dim ? "0.35" : "1") : "0"; });
    if (!ready.current && land) { ready.current = true; onReady(); }
  });

  const hit = (point: THREE.Vector3): GlobeSelection | null => {
    const dir = point.clone().normalize(), limit = Math.max(0.014, Math.min(0.06, 0.034 * camera.position.length() / 4.4));
    let best = -1, bestAngle = limit;
    markerVectors.forEach((v, i) => { const a = v.angleTo(dir); if (a < bestAngle) { bestAngle = a; best = i; } });
    if (best >= 0) return markers[best].select;
    const [lat, lng] = vecToLatLng([point.x, point.y, point.z]), code = land?.countryAt(lat, lng);
    return code ? { type: "country", id: code } : null;
  };
  const move = (e: ThreeEvent<PointerEvent>) => {
    const found = hit(e.point), code = found?.type === "country" ? found.id : null;
    gl.domElement.style.cursor = found ? "pointer" : "grab";
    if (code === hovered.current) return;
    hovered.current = code; dotMaterial.uniforms.uHover.value = land?.indexOf(code) ?? 0; onHover(code);
  };
  const leave = () => { hovered.current = null; dotMaterial.uniforms.uHover.value = 0; gl.domElement.style.cursor = "grab"; onHover(null); };

  return (<>
    <OrbitControls ref={controls} makeDefault enablePan={false} enableZoom={!passive} enableDamping dampingFactor={0.08} rotateSpeed={0.45} zoomSpeed={0.6} autoRotateSpeed={0.5} minDistance={MIN_DISTANCE} maxDistance={fit * 1.08} minPolarAngle={Math.PI * 0.14} maxPolarAngle={Math.PI * 0.86}
      onStart={() => { travel.current = null; distance.current = null; onInteract(); }} />
    <mesh raycast={() => null}><sphereGeometry args={[1.2, 48, 48]} /><shaderMaterial args={[ATMOSPHERE]} side={THREE.BackSide} transparent depthWrite={false} blending={THREE.AdditiveBlending} /></mesh>
    <mesh onPointerMove={move} onPointerOut={leave} onClick={e => { if (e.delta > 5) return; e.stopPropagation(); onPick(hit(e.point)); }}><sphereGeometry args={[1, 96, 96]} /><shaderMaterial args={[OCEAN]} /></mesh>
    <lineSegments geometry={grid} raycast={() => null}><lineBasicMaterial color="#FFB800" transparent opacity={0.11} depthWrite={false} /></lineSegments>
    {dotGeometry && <points geometry={dotGeometry} material={dotMaterial} raycast={() => null} />}
    {markers.length > 0 && <points geometry={markerGeometry} material={markerMaterial} raycast={() => null} />}
    {flow.total > 0 && <points geometry={flow.g} material={particleMaterial} raycast={() => null} frustumCulled={false} />}
    {arcs.slice(0, 60).map(a => <Arc key={a.id} arc={a} motion={motion} onPick={onPick} />)}
    {ripples.map(r => <Ripple key={r.id} ripple={r} motion={motion} />)}
    {markers.filter(m => m.label).slice(0, 40).map(m => (
      <Html key={m.id} position={latLngToVec(m.lat, m.lng, 1.03)} center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
        <div ref={el => { if (el) labels.current.set(m.id, el); else labels.current.delete(m.id); }} className="connect-chip -translate-y-5 transition-opacity duration-300">{m.label}</div>
      </Html>
    ))}
    {hub && <Html position={hub} center zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}><div className="connect-hub"><img src={logoIcon} alt="FrustFreeOps" className="h-9 w-9" /></div></Html>}
  </>);
}

/** The interactive Earth. Everything on it is drawn live in WebGL; nothing is a picture or a video. */
export default function GlobeScene(props: Props) {
  const wrap = useRef<HTMLDivElement>(null), down = useRef<[number, number] | null>(null);
  const dpr: [number, number] = props.quality === "high" ? [1, 2] : props.quality === "standard" ? [1, 1.5] : [1, 1];
  return (
    <div ref={wrap} className={props.passive ? "absolute inset-0 touch-pan-y" : "absolute inset-0 touch-none"} onPointerDown={e => { down.current = [e.clientX, e.clientY]; }}>
      <Canvas frameloop={props.paused ? "never" : "always"} dpr={dpr} camera={{ fov: FOV, near: 0.1, far: 40, position: [1.2, 1.3, 4.1] }} gl={{ antialias: props.quality !== "reduced", alpha: true, powerPreference: "high-performance" }} style={{ cursor: "grab" }}
        // A click on empty space closes the selection; the end of a drag does not.
        onPointerMissed={e => { const d = down.current; if (d && Math.hypot(e.clientX - d[0], e.clientY - d[1]) > 5) return; props.onPick(null); }}>
        <Scene {...props} onReady={() => wrap.current?.setAttribute("data-scene-ready", "")} />
      </Canvas>
    </div>
  );
}
