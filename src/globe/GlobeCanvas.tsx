import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { CanvasTexture, MathUtils, Quaternion, Spherical, SRGBColorSpace, Vector2, Vector3 } from 'three';
import type { OrbitControls as Controls } from 'three-stdlib';
import { geoContains } from 'd3-geo';
import { VisualBoundary } from '@/components/UI';
import { useMedia } from '@/lib/visibility';
import type { Country } from '@/lib/types';
import { Atmosphere, ModelEarth, TexturedEarth } from './EarthSurface';
import { borderSegments, EARTH_RADIUS, fromGlobePoint, globePoint, HOME_VIEW, loadBoundaries, type CountryFeature } from './geo';

export type GlobeCommand = { kind: 'focus' | 'reset' | 'in' | 'out'; id: number };
type Props = { countries: Country[]; selected: Country | null; command: GlobeCommand; onSelect: (country: Country | null) => void; active: boolean; onReady: () => void; onError: () => void; showAllLabels?: boolean };
const defaultCamera = globePoint(HOME_VIEW.latitude, HOME_VIEW.longitude, HOME_VIEW.distance);

function Outlines({ items, glow }: { items: CountryFeature[]; glow: boolean }) {
  const points = useMemo(() => borderSegments(items, EARTH_RADIUS + (glow ? .014 : .009)), [items, glow]);
  if (!points.length) return null;
  return <lineSegments renderOrder={1}>
    <bufferGeometry><bufferAttribute attach="attributes-position" args={[points, 3]}/></bufferGeometry>
    <lineBasicMaterial color={glow ? '#ffe0a2' : '#ddb67c'} transparent opacity={glow ? .99 : .42} depthWrite={false} toneMapped={false}/>
  </lineSegments>;
}

function SpatialLabel({ name, selected }: { name: string; selected: boolean }) {
  const label = useMemo(() => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    const font = '600 22px Manrope, sans-serif';
    ctx.font = font;
    canvas.width = Math.ceil(ctx.measureText(name).width) + 23;
    canvas.height = 36;
    ctx.fillStyle = selected ? '#131723' : 'rgba(8,13,23,.75)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#d7b47c'; ctx.fillRect(0, 0, 1.5, canvas.height);
    ctx.fillStyle = '#f2d4a1'; ctx.font = font; ctx.textBaseline = 'middle';
    ctx.fillText(name, 11, 18);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    return { texture, aspect: canvas.width / canvas.height, center: new Vector2(-.08, .6) };
  }, [name, selected]);
  useEffect(() => () => label.texture.dispose(), [label]);
  return <sprite center={label.center} position-z={.043} scale={[label.aspect * .135, .135, 1]} renderOrder={3}>
    <spriteMaterial map={label.texture} color="#ffffff" transparent depthWrite={false} toneMapped={false}/>
  </sprite>;
}

function Pin({ country, selected, onSelect, label }: { country: Country; selected: boolean; onSelect: () => void; label: boolean }) {
  const [hover, setHover] = useState(false);
  const mount = useMemo(() => {
    const position = globePoint(country.latitude, country.longitude, EARTH_RADIUS + .035);
    const facing = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), position.clone().normalize());
    return { position, facing };
  }, [country.latitude, country.longitude]);
  return <group position={mount.position} quaternion={mount.facing}>
    <mesh onClick={event => { event.stopPropagation(); if (event.delta < 8) onSelect(); }} onPointerOver={event => { event.stopPropagation(); setHover(true); }} onPointerOut={() => setHover(false)}>
      <sphereGeometry args={[.057, 12, 8]}/><meshBasicMaterial transparent opacity={0} depthWrite={false}/>
    </mesh>
    <mesh position-z={.005}>
      <sphereGeometry args={[selected ? .072 : .048, 16, 12]}/><meshBasicMaterial color="#e8c17b" transparent opacity={selected ? .2 : .08} depthWrite={false} toneMapped={false}/>
    </mesh>
    <mesh position-z={.008}>
      <sphereGeometry args={[selected ? .034 : .023, 12, 8]}/><meshBasicMaterial color="#ffdfa1" toneMapped={false}/>
    </mesh>
    <mesh position-z={.01}>
      <ringGeometry args={[selected ? .051 : .033, selected ? .074 : .046, 32]}/><meshBasicMaterial color="#e2b970" transparent opacity={selected ? .98 : .68} depthWrite={false} toneMapped={false}/>
    </mesh>
    {(selected || hover || label) && <SpatialLabel name={country.name} selected={selected}/>}
  </group>;
}

function GlobeScene({ countries, selected, command, onSelect, active, onReady, onError, showAllLabels = false }: Props) {
  const mobile = useMedia('(max-width: 730px)');
  const reduced = useMedia('(prefers-reduced-motion: reduce)');
  const controls = useRef<Controls>(null);
  const { camera, invalidate } = useThree();
  const target = useRef<Spherical | null>(null);
  const scratch = useRef(new Spherical());
  const [boundaries, setBoundaries] = useState<CountryFeature[]>([]);
  useEffect(() => {
    let current = true;
    loadBoundaries().then(items => { if (current) setBoundaries(items); }).catch(() => { if (current) onError(); });
    return () => { current = false; };
  }, [onError]);

  const supported = useMemo(() => {
    const ids = new Set(countries.map(country => country.geoId));
    return boundaries.filter(item => ids.has(String(item.id)));
  }, [boundaries, countries]);
  const focused = useMemo(() => selected ? supported.filter(item => String(item.id) === selected.geoId) : [], [selected, supported]);

  useEffect(() => {
    const view = new Spherical().setFromVector3(camera.position);
    if (command.kind === 'focus' && selected) {
      const distance = ['124','036','840'].includes(selected.geoId) ? 4.9 : 4.65;
      view.setFromVector3(globePoint(selected.latitude, selected.longitude, distance));
    } else if (command.kind === 'reset') {
      view.setFromVector3(defaultCamera);
    } else {
      view.radius = MathUtils.clamp(view.radius * (command.kind === 'in' ? .82 : 1.22), 2.32, 8.15);
    }
    if (reduced) { camera.position.setFromSpherical(view); controls.current?.update(); invalidate(); }
    else { target.current = view; invalidate(); }
  }, [camera, command, invalidate, reduced, selected]);

  useFrame((_, delta) => {
    if (!target.current || !active) return;
    const view = scratch.current.setFromVector3(camera.position);
    const goal = target.current;
    const blend = 1 - Math.exp(-delta * 5.0);
    const turn = Math.atan2(Math.sin(goal.theta - view.theta), Math.cos(goal.theta - view.theta));
    if (Math.abs(turn) + Math.abs(view.phi - goal.phi) + Math.abs(view.radius - goal.radius) < .009) {
      camera.position.setFromSpherical(goal);
      target.current = null;
    } else {
      view.radius = MathUtils.lerp(view.radius, goal.radius, blend);
      view.phi = MathUtils.lerp(view.phi, goal.phi, blend);
      view.theta += turn * blend;
      camera.position.setFromSpherical(view);
      invalidate();
    }
    controls.current?.update();
  });

  function chooseBoundary(event: ThreeEvent<MouseEvent>) {
    event.stopPropagation();
    if (event.delta > 7) return;
    const coordinate = fromGlobePoint(event.point);
    const match = supported.find(item => geoContains(item, coordinate));
    const country = match && countries.find(item => item.geoId === String(match.id));
    if (country) onSelect(country);
  }

  const model = mobile ? import.meta.env.VITE_EARTH_GLB_MOBILE : import.meta.env.VITE_EARTH_GLB;
  const yaw = MathUtils.degToRad(Number(import.meta.env.VITE_EARTH_GLB_YAW || 0) || 0);
  const texture = <TexturedEarth mobile={mobile} ready={onReady}/>;
  return <>
    <Suspense fallback={null}>{model ? <VisualBoundary fallback={texture}><ModelEarth url={model} yaw={yaw} ready={onReady}/></VisualBoundary> : texture}</Suspense>
    <Atmosphere/>
    <OrbitControls ref={controls} makeDefault enablePan={false} enableDamping={!reduced} dampingFactor={.13} enableZoom zoomSpeed={.67} rotateSpeed={.53} minDistance={2.3} maxDistance={8.2} minPolarAngle={.12} maxPolarAngle={Math.PI - .12} autoRotate={active && !selected && !reduced} autoRotateSpeed={.21} onStart={() => { target.current = null; }}/>
    <mesh onClick={chooseBoundary} onPointerOver={event => event.stopPropagation()}><sphereGeometry args={[EARTH_RADIUS, 56, 32]}/><meshBasicMaterial transparent opacity={0} depthWrite={false}/></mesh>
    <Outlines items={supported} glow={false}/>
    <Outlines items={focused} glow/>
    {countries.map(country => <Pin key={country.slug} country={country} selected={selected?.slug === country.slug} label={!mobile && (showAllLabels || (!selected && ['united-states','united-kingdom'].includes(country.slug)))} onSelect={() => onSelect(country)}/>) }
  </>;
}

export default function GlobeCanvas({ onError, ...props }: Props) {
  const mobile = useMedia('(max-width: 730px)');
  const reduced = useMedia('(prefers-reduced-motion: reduce)');
  return <Canvas aria-hidden="true" frameloop={props.active && !reduced ? 'always' : 'demand'} dpr={mobile ? 1 : [1, 1.55]} gl={{ alpha: true, antialias: !mobile, powerPreference: 'low-power' }}
    camera={{ position: defaultCamera.toArray(), fov: mobile ? 46 : 44, near: .1, far: 100 }} onCreated={({ gl }) => {
      gl.domElement.addEventListener('webglcontextlost', onError, { once: true });
    }}><GlobeScene {...props} onError={onError}/></Canvas>;
}