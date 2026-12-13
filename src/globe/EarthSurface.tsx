import { useEffect, useMemo } from 'react';
import { useTexture, useGLTF } from '@react-three/drei';
import { AdditiveBlending, BackSide, Box3, SRGBColorSpace, Vector3 } from 'three';
import { EARTH_RADIUS } from './geo';

const vertexShader = `varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vPos;
void main(){
  vUv=uv; vNormalW=normalize(mat3(modelMatrix)*normal);
  vPos=(modelMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
}`;

export const earthFragment = `uniform sampler2D dayMap;
uniform sampler2D nightMap;
uniform sampler2D cloudMap;
varying vec2 vUv; varying vec3 vNormalW; varying vec3 vPos;
void main(){
  vec3 n=normalize(vNormalW);
  vec3 view=normalize(cameraPosition-vPos);
  vec3 light=normalize(view+vec3(.25,.65,-.5));
  float lit=.17+.56*smoothstep(-.35,.9,dot(n,light));
  vec3 day=texture2D(dayMap,vUv).rgb;
  vec3 night=texture2D(nightMap,vUv).rgb;
  float clouds=texture2D(cloudMap,vUv).r;
  float city=max(night.r,max(night.g,night.b));
  float haze=pow(1.-max(0.,dot(n,view)),3.7);
  vec3 color=day*vec3(.62,.75,1.03)*lit+vec3(.006,.012,.023);
  color+=vec3(1.,.63,.30)*pow(city,.8)*(.63-lit*.55);
  color+=clouds*vec3(.11,.15,.21)*lit;
  color+=haze*vec3(.021,.062,.13);
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const atmosphereFragment = `varying vec3 vNormalW; varying vec3 vPos;
void main(){
  vec3 dir=normalize(cameraPosition-vPos);
  float edge=pow(1.-abs(dot(normalize(vNormalW),dir)),4.0);
  gl_FragColor=vec4(.20,.44,.77,edge*.47);
}`;

export function TexturedEarth({ mobile, ready }: { mobile: boolean; ready: () => void }) {
  const resolution = mobile ? 1024 : 2048;
  const [day, night, clouds] = useTexture([`/geo/earth-day-${resolution}.webp`, `/geo/earth-night-${resolution}.webp`, '/geo/earth-clouds.webp']);
  const uniforms = useMemo(() => {
    day.colorSpace = night.colorSpace = SRGBColorSpace;
    return { dayMap: { value: day }, nightMap: { value: night }, cloudMap: { value: clouds } };
  }, [day, night, clouds]);
  useEffect(() => { ready(); }, [ready]);
  return <mesh>
    <sphereGeometry args={[EARTH_RADIUS, mobile ? 48 : 88, mobile ? 32 : 60]}/>
    <shaderMaterial uniforms={uniforms} vertexShader={vertexShader} fragmentShader={earthFragment}/>
  </mesh>;
}

export function ModelEarth({ url, yaw, ready }: { url: string; yaw: number; ready: () => void }) {
  const { scene } = useGLTF(url);
  const model = useMemo(() => {
    const object = scene.clone(true);
    const bounds = new Box3().setFromObject(object);
    const center = bounds.getCenter(new Vector3());
    const size = bounds.getSize(new Vector3());
    const scale = (2 * EARTH_RADIUS) / Math.max(size.x, size.y, size.z);
    object.position.sub(center);
    return { object, scale };
  }, [scene]);
  useEffect(() => { ready(); }, [ready]);
  return <group rotation-y={yaw} scale={model.scale}>
    <ambientLight intensity={1.05}/><directionalLight position={[3, 4, 4]} intensity={2.0}/>
    <primitive object={model.object}/>
  </group>;
}

export function Atmosphere() {
  return <mesh>
    <sphereGeometry args={[EARTH_RADIUS * 1.045, 48, 32]}/>
    <shaderMaterial vertexShader={vertexShader} fragmentShader={atmosphereFragment} side={BackSide} transparent blending={AdditiveBlending} depthWrite={false}/>
  </mesh>;
}