import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Line, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { Severity } from '@gridops/sim';
import { ARCS, GLOBE_RADIUS, SITES, arcPoints, landDots, siteById, toVec, type Site } from './data';

export interface GlobeColors {
  ocean: string;
  land: string;
  grid: string;
  accent: string;
  warning: string;
  surface: string;
  status: Record<Severity, string>;
}

export interface GlobeApi {
  zoom(factor: number): void;
  reset(): void;
}

interface Props {
  colors: GlobeColors;
  statuses: Record<string, Severity>;
  selected: string | null;
  onSelect: (id: string) => void;
  reducedMotion: boolean;
  apiRef: React.MutableRefObject<GlobeApi | null>;
  label: string;
}

const HOME = new THREE.Vector3(...toVec(35, -55, 3.1));

export function GlobeScene({ colors, statuses, selected, onSelect, reducedMotion, apiRef, label }: Props) {
  const labels = useRef<Record<string, HTMLDivElement | null>>({});
  return (
    <div className="relative h-full w-full">
    <Canvas
      camera={{ position: HOME.toArray(), fov: 38, near: 0.1, far: 50 }}
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true }}
      frameloop={reducedMotion ? 'demand' : 'always'}
      aria-label={label}
      role="img"
    >
      <Globe colors={colors} />
      {ARCS.map(a => (
        <ArcLink key={a.id} from={siteById(a.from)} to={siteById(a.to)} color={a.degraded ? colors.warning : colors.accent} animate={!reducedMotion} />
      ))}
      {SITES.map(s => (
        <SiteMarker
          key={s.id}
          site={s}
          status={statuses[s.id] ?? 'good'}
          colors={colors}
          selected={selected === s.id}
          onSelect={onSelect}
          animate={!reducedMotion}
        />
      ))}
      <CameraRig selected={selected} reducedMotion={reducedMotion} apiRef={apiRef} />
      <LabelProjector labels={labels} />
    </Canvas>
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {SITES.map(s => (
        <div
          key={s.id}
          ref={el => {
            labels.current[s.id] = el;
          }}
          className={`absolute left-0 top-0 whitespace-nowrap rounded border bg-surface/90 px-1.5 py-0.5 text-xs text-fg opacity-0 transition-opacity will-change-transform ${selected === s.id ? 'border-accent' : 'border-line'}`}
        >
          {s.name}
        </div>
      ))}
    </div>
    </div>
  );
}

/** Positions the HTML site labels from the 3D scene each frame and hides ones on the far side. */
function LabelProjector({ labels }: { labels: React.MutableRefObject<Record<string, HTMLDivElement | null>> }) {
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    const camDir = camera.position.clone().normalize();
    for (const s of SITES) {
      const el = labels.current[s.id];
      if (!el) continue;
      const p = toVec(s.lat, s.lon, GLOBE_RADIUS * 1.004);
      const facing = camDir.dot(v.set(p[0], p[1], p[2]).normalize());
      v.set(p[0], p[1], p[2]).project(camera);
      const x = (v.x * 0.5 + 0.5) * size.width;
      const y = (-v.y * 0.5 + 0.5) * size.height;
      el.style.transform = `translate(${Math.round(x + 10)}px, ${Math.round(y - 26)}px)`;
      el.style.opacity = facing > 0.2 ? '1' : '0';
    }
  });
  return null;
}

function Globe({ colors }: { colors: GlobeColors }) {
  const dots = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(landDots(), 3));
    return g;
  }, []);
  const dotMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        uniforms: { uColor: { value: new THREE.Color() }, uSize: { value: 3 } },
        vertexShader: `
          uniform float uSize;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = uSize * (3.0 / -mv.z);
          }`,
        fragmentShader: `
          uniform vec3 uColor;
          void main() {
            float d = length(gl_PointCoord - 0.5);
            if (d > 0.5) discard;
            gl_FragColor = vec4(uColor, 1.0 - smoothstep(0.35, 0.5, d));
          }`,
      }),
    [],
  );
  const gl = useThree(s => s.gl);
  useEffect(() => {
    dotMaterial.uniforms.uColor!.value.set(colors.land);
    dotMaterial.uniforms.uSize!.value = 3.8 * gl.getPixelRatio();
  }, [colors.land, dotMaterial, gl]);

  const graticule = useMemo(() => {
    const pts: number[] = [];
    const push = (a: [number, number, number], b: [number, number, number]) => pts.push(...a, ...b);
    for (let lat = -60; lat <= 75; lat += 15)
      for (let lon = -180; lon < 180; lon += 4) push(toVec(lat, lon, 1.0005), toVec(lat, lon + 4, 1.0005));
    for (let lon = -180; lon < 180; lon += 15)
      for (let lat = -84; lat < 84; lat += 4) push(toVec(lat, lon, 1.0005), toVec(lat + 4, lon, 1.0005));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, []);

  const atmosphere = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        side: THREE.BackSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uColor: { value: new THREE.Color() } },
        vertexShader: `
          varying vec3 vNormal;
          void main() {
            vNormal = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: `
          uniform vec3 uColor;
          varying vec3 vNormal;
          void main() {
            float i = pow(0.62 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 3.0);
            gl_FragColor = vec4(uColor, clamp(i, 0.0, 1.0) * 0.9);
          }`,
      }),
    [],
  );
  useEffect(() => {
    atmosphere.uniforms.uColor!.value.set(colors.accent);
  }, [colors.accent, atmosphere]);

  return (
    <group>
      <mesh>
        <sphereGeometry args={[GLOBE_RADIUS, 96, 96]} />
        <meshBasicMaterial color={colors.ocean} />
      </mesh>
      <lineSegments geometry={graticule}>
        <lineBasicMaterial color={colors.grid} transparent opacity={0.55} />
      </lineSegments>
      <points geometry={dots} material={dotMaterial} />
      <mesh scale={1.16}>
        <sphereGeometry args={[GLOBE_RADIUS, 64, 64]} />
        <primitive object={atmosphere} attach="material" />
      </mesh>
    </group>
  );
}

function ArcLink({ from, to, color, animate }: { from: Site; to: Site; color: string; animate: boolean }) {
  const points = useMemo(() => arcPoints(from, to), [from, to]);
  const lineRef = useRef<{ material: { dashOffset: number } } | null>(null);
  const packet = useRef<THREE.Mesh>(null);
  const offset = useMemo(() => Math.random(), []);
  useFrame((_, dt) => {
    if (!animate) return;
    if (lineRef.current) lineRef.current.material.dashOffset -= dt * 0.25;
    if (packet.current) {
      const t = (performance.now() / 4000 + offset) % 1;
      const f = t * (points.length - 1);
      const i = Math.floor(f);
      const a = points[i]!;
      const b = points[Math.min(points.length - 1, i + 1)]!;
      const k = f - i;
      packet.current.position.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
    }
  });
  const mid = points[Math.floor(points.length * 0.6)]!;
  return (
    <group>
      <Line ref={lineRef as never} points={points} color={color} lineWidth={1.6} dashed dashSize={0.035} gapSize={0.025} transparent opacity={0.95} />
      <mesh ref={packet} position={mid}>
        <sphereGeometry args={[0.012, 12, 12]} />
        <meshBasicMaterial color={color} />
      </mesh>
    </group>
  );
}

function SiteMarker({
  site,
  status,
  colors,
  selected,
  onSelect,
  animate,
}: {
  site: Site;
  status: Severity;
  colors: GlobeColors;
  selected: boolean;
  onSelect: (id: string) => void;
  animate: boolean;
}) {
  const pos = useMemo(() => new THREE.Vector3(...toVec(site.lat, site.lon, GLOBE_RADIUS * 1.004)), [site]);
  const normal = useMemo(() => pos.clone().normalize(), [pos]);
  const quat = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal), [normal]);
  const ring = useRef<THREE.Mesh>(null);
  const color = colors.status[status];

  useFrame(({ clock }) => {
    if (ring.current) {
      const pulse = status !== 'good' && animate ? 1 + ((clock.elapsedTime * 0.8) % 1) * 1.4 : 1;
      ring.current.scale.setScalar(pulse);
      (ring.current.material as THREE.MeshBasicMaterial).opacity = status !== 'good' && animate ? 1 - ((clock.elapsedTime * 0.8) % 1) : 0.8;
    }
  });

  return (
    <group position={pos} quaternion={quat}>
      <mesh
        onClick={e => {
          e.stopPropagation();
          onSelect(site.id);
        }}
        onPointerOver={() => (document.body.style.cursor = 'pointer')}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        <circleGeometry args={[0.022, 24]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <mesh position={[0, 0, -0.0005]}>
        <circleGeometry args={[0.03, 24]} />
        <meshBasicMaterial color={colors.surface} />
      </mesh>
      <mesh ref={ring}>
        <ringGeometry args={[0.036, 0.042, 32]} />
        <meshBasicMaterial color={selected ? colors.accent : color} transparent opacity={0.8} />
      </mesh>
    </group>
  );
}

function CameraRig({ selected, reducedMotion, apiRef }: { selected: string | null; reducedMotion: boolean; apiRef: React.MutableRefObject<GlobeApi | null> }) {
  const controls = useRef<OrbitControlsImpl>(null);
  const { camera, invalidate } = useThree();
  const target = useRef<THREE.Vector3 | null>(null);
  const userActive = useRef(false);

  useEffect(() => {
    if (!selected) return;
    const s = siteById(selected);
    const dist = Math.min(camera.position.length(), 2.6);
    target.current = new THREE.Vector3(...toVec(s.lat, s.lon, dist));
    invalidate();
  }, [selected, camera, invalidate]);

  useEffect(() => {
    apiRef.current = {
      zoom(factor) {
        const len = THREE.MathUtils.clamp(camera.position.length() * factor, 1.5, 5);
        camera.position.setLength(len);
        controls.current?.update();
        invalidate();
      },
      reset() {
        target.current = HOME.clone();
        userActive.current = false;
        invalidate();
      },
    };
  }, [apiRef, camera, invalidate]);

  useFrame(() => {
    const goal = target.current;
    if (!goal) return;
    if (reducedMotion) {
      camera.position.copy(goal);
      target.current = null;
    } else {
      // Rotate toward the goal along the sphere, easing the distance as well.
      const from = camera.position.clone();
      const len = THREE.MathUtils.lerp(from.length(), goal.length(), 0.08);
      const dir = from.normalize().lerp(goal.clone().normalize(), 0.08).normalize();
      camera.position.copy(dir.multiplyScalar(len));
      if (camera.position.distanceTo(goal) < 0.005) target.current = null;
      invalidate();
    }
    controls.current?.update();
  });

  return (
    <OrbitControls
      ref={controls}
      enablePan={false}
      enableDamping={!reducedMotion}
      dampingFactor={0.08}
      minDistance={1.5}
      maxDistance={5}
      rotateSpeed={0.5}
      zoomSpeed={0.6}
      autoRotate={!reducedMotion && !selected}
      autoRotateSpeed={0.35}
      onStart={() => {
        userActive.current = true;
        target.current = null;
      }}
    />
  );
}
