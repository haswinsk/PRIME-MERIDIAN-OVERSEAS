import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import * as THREE from 'three';
import { globePoint } from '@/globe/geo';
import { WONDERS, type SequenceAssets } from './sequence';

const radius = 1.54;
const fadeVertex = `varying vec2 uvScreen; void main(){uvScreen=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const fadeFragment = `varying vec2 uvScreen;
uniform float opacity; uniform float drift; uniform vec3 tint;
float hash(vec2 x){return fract(sin(dot(x,vec2(127.1,311.7)))*43758.5453123);}
float noise(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
void main(){
vec2 p=(uvScreen-.5)*vec2(3.8,2.3)+vec2(drift*.18,-drift*.29);
float fog=noise(p)*.52+noise(p*2.16+7.)*.29+noise(p*4.3)*.13+noise(p*8.8)*.06;
float rim=max(0.,1.-length((uvScreen-vec2(.51,.46))*vec2(1.3,1.1)));
float a=opacity*(.25+.75*smoothstep(.17,.75,fog))*pow(rim,.4);
gl_FragColor=vec4(tint*(.53+fog*.68),a);
}`;

function frameTexture(image: HTMLImageElement) {
  const texture = new THREE.Texture(image);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function flightCurve(a: THREE.Vector3, b: THREE.Vector3) {
  const angle = a.angleTo(b);
  const axis = new THREE.Vector3().crossVectors(a, b).normalize();
  return Array.from({ length: 65 }, (_, index) => {
    const t = index / 64;
    return a.clone().applyAxisAngle(axis, angle * t).setLength(radius + .018 + Math.sin(Math.PI * t) * (.13 + .16 * angle));
  });
}

type Props = { assets: SequenceAssets; onShot: (index: number) => void; onComplete: () => void; onError: () => void };

export default function CinematicScene({ assets, onShot, onComplete, onError }: Props) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = root.current;
    if (!host) return;
    const mobile = matchMedia('(max-width: 730px)').matches;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ alpha: false, antialias: !mobile, powerPreference: 'low-power' }); }
    catch { onError(); return; }
    host.appendChild(renderer.domElement);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1 : 1.45));
    renderer.autoClear = false;
    renderer.setClearColor('#080c13');
    renderer.domElement.addEventListener('webglcontextlost', onError, { once: true });

    const space = new THREE.Scene();
    const plates = new THREE.Scene();
    const mist = new THREE.Scene();
    const spaceCamera = new THREE.PerspectiveCamera(38, 1, .025, 200);
    const plateCamera = new THREE.PerspectiveCamera(38, 1, .025, 50);
    const screen = new THREE.Camera();
    const plateGeometry = new THREE.PlaneGeometry(1, 1);
    const maps = assets.images.map(frameTexture);
    const earthMap = frameTexture(assets.earth);
    const panels = maps.map((map, index) => {
      const material = new THREE.MeshBasicMaterial({ map, transparent: true, opacity: index === 0 ? 1 : 0, depthTest: false, depthWrite: false });
      const frame = new THREE.Mesh(plateGeometry, material);
      frame.renderOrder = index;
      const hinge = new THREE.Group();
      const group = new THREE.Group();
      frame.position.x = .5;
      hinge.position.x = -.5;
      hinge.add(frame); group.add(hinge); plates.add(group);
      return { frame, material, group, hinge, aspect: assets.images[index].naturalWidth / assets.images[index].naturalHeight };
    });

    const earthGeometry = new THREE.SphereGeometry(radius, mobile ? 52 : 88, mobile ? 36 : 58);
    const earthMaterial = new THREE.MeshPhongMaterial({ map: earthMap, color: new THREE.Color('#a8b9ca'), shininess: 16, specular: new THREE.Color('#324568') });
    space.add(new THREE.Mesh(earthGeometry, earthMaterial), new THREE.AmbientLight('#8ca6ce', 1.22));
    const sun = new THREE.DirectionalLight('#ffe1b0', 2.04);
    sun.position.set(4, 5, -2); space.add(sun);

    const routeMaterial = new THREE.LineBasicMaterial({ color: '#f7c980', transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
    const pinMaterial = new THREE.MeshBasicMaterial({ color: '#ffdf94', transparent: true, opacity: 0, toneMapped: false });
    const pinGeometry = new THREE.SphereGeometry(.026, 14, 9);
    const pinPositions = WONDERS.map(wonder => globePoint(wonder.lat, wonder.lon, radius + .02));
    const curves = pinPositions.map((point, index) => {
      const marker = new THREE.Mesh(pinGeometry, pinMaterial); marker.position.copy(point); space.add(marker);
      const geometry = new THREE.BufferGeometry().setFromPoints(flightCurve(point, pinPositions[(index + 1) % pinPositions.length]));
      geometry.setDrawRange(0, 0);
      space.add(new THREE.Line(geometry, routeMaterial));
      return geometry;
    });

    const fog = { opacity: { value: 0 }, tint: { value: new THREE.Color('#b9cce9') }, drift: { value: 0 } };
    const hazeGeometry = new THREE.PlaneGeometry(2, 2);
    const hazeMaterial = new THREE.ShaderMaterial({ uniforms: fog, vertexShader: fadeVertex, fragmentShader: fadeFragment, transparent: true, depthTest: false, depthWrite: false });
    const haze = new THREE.Mesh(hazeGeometry, hazeMaterial);
    haze.frustumCulled = false; mist.add(haze);

    const globe = { lat: 29, lon: -23, distance: 5.9 };
    const drift = { x: -.09, y: .035, z: 5.46, roll: 0 };
    const route = { progress: 0 };
    const scratch = new THREE.Vector3();
    const origin = new THREE.Vector3();
    const render = () => {
      const lat = THREE.MathUtils.degToRad(globe.lat);
      const lon = THREE.MathUtils.degToRad(globe.lon);
      scratch.set(Math.cos(lat)*Math.cos(lon), Math.sin(lat), -Math.cos(lat)*Math.sin(lon));
      spaceCamera.position.copy(scratch).multiplyScalar(globe.distance);
      spaceCamera.lookAt(origin);
      plateCamera.position.set(drift.x, drift.y, drift.z);
      plateCamera.rotation.set(.0, .0, drift.roll);
      panels.forEach(panel => { panel.frame.visible = panel.material.opacity > .001; });
      curves.forEach((curve, index) => curve.setDrawRange(0, Math.min(65, Math.max(0, Math.floor((route.progress - index * .066) * 112)))));
      renderer.clear();
      renderer.render(space, spaceCamera);
      renderer.clearDepth(); renderer.render(plates, plateCamera);
      if (fog.opacity.value > .001) { renderer.clearDepth(); renderer.render(mist, screen); }
    };

    const resize = () => {
      if (!host.clientWidth || !host.clientHeight) return;
      const aspect = host.clientWidth / host.clientHeight;
      renderer.setSize(host.clientWidth, host.clientHeight, false);
      spaceCamera.aspect = plateCamera.aspect = aspect;
      spaceCamera.fov = aspect < .9 ? 48 : 38;
      spaceCamera.updateProjectionMatrix(); plateCamera.updateProjectionMatrix();
      const verticalFit = Math.tan(THREE.MathUtils.degToRad(19)) * 2 * 5.95;
      panels.forEach(panel => {
        const height = Math.max(verticalFit, verticalFit * aspect / panel.aspect);
        const width = height * panel.aspect;
        panel.group.scale.set(width, height, width);
      });
      render();
    };

    const tl = gsap.timeline({ paused: true, defaults: { ease: 'sine.inOut' }, onUpdate: render, onComplete });
    const opacity = (index: number, amount: number, duration: number, at: number) => tl.to(panels[index].material, { opacity: amount, duration }, at);
    const clouds = (at: number, duration: number, power: number, color = '#bbcde4') => {
      tl.call(() => { fog.tint.value.set(color); }, [], at);
      tl.to(fog.opacity, { value: power, duration: duration * .39 }, at);
      tl.to(fog.opacity, { value: 0, duration: duration * .61 }, at + duration * .39);
      tl.to(fog.drift, { value: '+=2.6', duration, ease: 'power1.inOut' }, at);
    };

    tl.to(drift, { z: 4.71, x: .065, y: .03, roll: -.014, duration: 3.2 }, 0);
    tl.to(panels[0].hinge.rotation, { y: -.55, duration: 1.45, ease: 'power2.inOut' }, 1.72);
    clouds(1.92, 1.95, .82, '#ffcd89');
    const opening = [[2.64, 1.17, 4.52, -.14, .095], [5.30, 1.16, 4.42, .11, -.04], [8.08, 1.12, 4.63, .03, .055], [10.92, 1.48, 5.34, -.015, 0]];
    opening.forEach(([at, duration, endZ, endX, endY], index) => {
      opacity(index + 1, 1, duration, at);
      opacity(index, 0, duration * .65, at + duration * .55);
      tl.call(() => onShot(index + 1), [], at + duration * .5);
      tl.to(drift, { z: endZ, x: endX, y: endY, roll: index % 2 ? .012 : -.009, duration: 2.55 }, at + .14);
      if (index > 0) clouds(at - .22, duration + .62, index === 1 ? .88 : .66);
    });
    tl.to(globe, { lon: -2, lat: 32, distance: 5.55, duration: 2.1 }, 11.85);
    opacity(4, 0, 1.25, 13.45);

    let lastLon = -2;
    let at = 14.65;
    WONDERS.forEach((wonder, index) => {
      const frame = index + 5;
      const lon = lastLon + THREE.MathUtils.euclideanModulo(wonder.lon - lastLon + 180, 360) - 180;
      lastLon = lon;
      tl.to(globe, { lat: wonder.lat, lon, distance: 5.45, duration: 1.52, ease: 'power2.inOut' }, at);
      tl.to(globe, { distance: 1.66, duration: 1.46, ease: 'power2.inOut' }, at + 1.39);
      clouds(at + 1.96, 1.35, .95);
      tl.set(drift, { x: index % 2 ? .11 : -.11, y: .055, z: 5.28, roll: 0 }, at + 2.18);
      opacity(frame, 1, .7, at + 2.3);
      tl.call(() => onShot(frame), [], at + 2.71);
      tl.to(drift, { x: index % 2 ? -.12 : .12, y: -.03, z: 4.67, roll: index % 2 ? .013 : -.014, duration: 2.5 }, at + 2.25);
      clouds(at + 4.08, 1.54, .87);
      tl.to(globe, { distance: 5.58, duration: 1.48, ease: 'power2.inOut' }, at + 4.23);
      opacity(frame, 0, .76, at + 4.4);
      tl.call(() => onShot(4), [], at + 4.52);
      at += 5.7;
    });

    tl.to(globe, { lat: 19, lon: lastLon + 57, distance: 5.6, duration: 2.05 }, at);
    tl.to([routeMaterial, pinMaterial], { opacity: 1, duration: .8 }, at + .4);
    tl.to(route, { progress: 1.2, duration: 2.4, ease: 'power1.out' }, at + .4);
    tl.set(drift, { x: 0, y: 0, z: 5.28, roll: 0 }, at + 3.25);
    clouds(at + 2.92, 1.68, .52, '#e5c393');
    opacity(12, 1, 1.41, at + 3.22);
    tl.call(() => onShot(12), [], at + 4.08);
    tl.to(drift, { z: 4.93, y: .05, duration: 1.65 }, at + 3.4);

    const observer = new ResizeObserver(resize);
    observer.observe(host);
    const visibility = () => tl.paused(document.hidden);
    document.addEventListener('visibilitychange', visibility);
    resize(); tl.timeScale(mobile ? 1.25 : 1); visibility();
    return () => {
      observer.disconnect(); document.removeEventListener('visibilitychange', visibility); tl.kill();
      renderer.domElement.removeEventListener('webglcontextlost', onError);
      [plateGeometry, hazeGeometry, earthGeometry, pinGeometry, ...curves].forEach(item => item.dispose());
      panels.forEach(panel => panel.material.dispose());
      [earthMaterial, routeMaterial, pinMaterial, hazeMaterial, earthMap, ...maps].forEach(item => item.dispose());
      renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
    };
  }, [assets, onShot, onComplete, onError]);

  return <div ref={root} className="intro-canvas" aria-hidden="true"/>;
}