import { Grid } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { COURSE } from '../../domain/course';
import type { SimEngine } from '../../sim/engine';

const ARMS = [
  { x: -0.24, z: -0.24, light: '#ff5d5d' },
  { x: 0.24, z: -0.24, light: '#3ee08a' },
  { x: -0.24, z: 0.24, light: '#d5e2ef' },
  { x: 0.24, z: 0.24, light: '#d5e2ef' },
] as const;

const RIDGES = [
  { x: -28, z: -36, h: 9, r: 7 },
  { x: -18, z: 16, h: 6, r: 5 },
  { x: 48, z: -8, h: 11, r: 8 },
  { x: 16, z: 22, h: 5, r: 4.5 },
  { x: -40, z: -8, h: 8, r: 6 },
  { x: 52, z: -36, h: 7, r: 6 },
];

const BLOCKS = [
  { x: -22, z: -48, w: 6, h: 4, d: 5 },
  { x: 42, z: -52, w: 5, h: 7, d: 5 },
  { x: -36, z: 8, w: 4, h: 3.2, d: 4 },
];

function carbonTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(canvas);
  ctx.fillStyle = '#1a1e27';
  ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (let i = -64; i < 64; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 64, 64);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function padTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(canvas);
  ctx.clearRect(0, 0, 256, 256);
  ctx.strokeStyle = '#9cf0d5';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(128, 128, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#e7fff6';
  ctx.font = '700 86px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('H', 128, 134);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function Sky() {
  const geometry = useMemo(() => {
    const geo = new THREE.SphereGeometry(240, 28, 18);
    const position = geo.attributes.position;
    if (!position) return geo;
    const colors = new Float32Array(position.count * 3);
    const top = new THREE.Color('#071018');
    const horizon = new THREE.Color('#3c2b2a');
    const color = new THREE.Color();
    for (let i = 0; i < position.count; i += 1) {
      const height = THREE.MathUtils.clamp((position.getY(i) / 240 + 0.08) / 0.85, 0, 1);
      color.copy(horizon).lerp(top, height);
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  }, []);
  return (
    <mesh geometry={geometry} frustumCulled={false}>
      <meshBasicMaterial vertexColors side={THREE.BackSide} depthWrite={false} />
    </mesh>
  );
}

function Sun({ engine }: { engine: SimEngine }) {
  const light = useRef<THREE.DirectionalLight>(null);
  const target = useMemo(() => new THREE.Object3D(), []);
  useFrame(() => {
    const current = light.current;
    if (!current) return;
    const { x, z } = engine.state.position;
    current.position.set(x + 14, 22, z + 8);
    target.position.set(x, 0, z);
    target.updateMatrixWorld();
  });
  return (
    <>
      <primitive object={target} />
      <directionalLight
        ref={light}
        target={target}
        castShadow
        intensity={3.4}
        color="#ffd3a8"
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={2}
        shadow-camera-far={64}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
        shadow-bias={-0.00045}
      />
    </>
  );
}

function ChaseCamera({ engine }: { engine: SimEngine }) {
  const desired = useRef(new THREE.Vector3(6, 3, 8));
  const look = useRef(new THREE.Vector3());
  useFrame((state, dt) => {
    if (engine.paused && engine.mode !== 'menu') return;
    const pose = engine.state;
    const menu = engine.mode === 'menu';
    const dist = menu ? 8.6 : 5.5;
    const height = menu ? 2.55 : 1.95;
    const yaw = pose.rotation.yaw;
    let behindX = -Math.sin(yaw) * dist;
    let behindZ = Math.cos(yaw) * dist;
    if (menu && !engine.reducedMotion) {
      const orbit = state.clock.elapsedTime * 0.16;
      const cos = Math.cos(orbit);
      const sin = Math.sin(orbit);
      const x = behindX;
      const z = behindZ;
      behindX = x * cos - z * sin;
      behindZ = x * sin + z * cos;
    }
    desired.current.set(
      pose.position.x + behindX + (menu ? 1.8 : 0),
      pose.position.y + height,
      pose.position.z + behindZ,
    );
    const lambda = engine.reducedMotion ? 10 : menu ? 1.5 : 3.4;
    state.camera.position.lerp(desired.current, 1 - Math.exp(-lambda * dt));
    const lead = menu ? 0.2 : 0.45;
    look.current.set(
      pose.position.x + Math.sin(yaw) * lead,
      pose.position.y + 0.28,
      pose.position.z - Math.cos(yaw) * lead,
    );
    state.camera.lookAt(look.current);
  });
  return null;
}

function Drone({ engine }: { engine: SimEngine }) {
  const body = useRef<THREE.Group>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const props = useRef<Array<THREE.Group | null>>([null, null, null, null]);
  const spin = useRef(0);
  const carbon = useMemo(() => carbonTexture(), []);

  useFrame((_, dt) => {
    const group = body.current;
    if (!group) return;
    const pose = engine.state;
    group.position.set(pose.position.x, pose.position.y, pose.position.z);
    group.rotation.order = 'YXZ';
    group.rotation.y = -pose.rotation.yaw;
    group.rotation.x = -pose.rotation.pitch;
    group.rotation.z = -pose.rotation.roll;
    const rate = pose.motorsArmed && !engine.paused ? (engine.reducedMotion ? 16 : 32) : 0.4;
    spin.current += dt * rate;
    props.current.forEach((prop, index) => {
      if (!prop) return;
      prop.rotation.y = spin.current * (index % 2 === 0 ? 1 : -1);
    });
    const disc = shadow.current;
    if (!disc) return;
    const height = Math.max(0, pose.position.y);
    disc.position.set(pose.position.x, 0.035, pose.position.z);
    const scale = THREE.MathUtils.clamp(1.15 - height / 14, 0.35, 1.15);
    disc.scale.setScalar(scale);
    const material = disc.material;
    if (material instanceof THREE.MeshBasicMaterial) {
      material.opacity = THREE.MathUtils.clamp(0.42 - height / 28, 0.05, 0.42);
    }
  });

  return (
    <>
      <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]}>
        <circleGeometry args={[0.5, 24]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.22} depthWrite={false} />
      </mesh>
      <group ref={body} scale={1.18}>
        {ARMS.map((arm, index) => {
          const length = Math.hypot(arm.x, arm.z);
          return (
            <group key={`${arm.x}-${arm.z}`}>
              <mesh
                position={[arm.x / 2, 0.02, arm.z / 2]}
                rotation={[0, Math.atan2(arm.x, arm.z), 0]}
                castShadow
              >
                <boxGeometry args={[0.032, 0.012, length]} />
                <meshStandardMaterial map={carbon} color="#9aa3b2" roughness={0.72} metalness={0.25} />
              </mesh>
              <mesh position={[arm.x, 0.045, arm.z]} castShadow>
                <cylinderGeometry args={[0.03, 0.034, 0.032, 18]} />
                <meshStandardMaterial color="#2a303a" metalness={0.62} roughness={0.32} />
              </mesh>
              <group
                ref={(node) => {
                  props.current[index] = node;
                }}
                position={[arm.x, 0.066, arm.z]}
              >
                <mesh rotation={[0, index % 2 === 0 ? 0.2 : 0.9, 0]}>
                  <boxGeometry args={[0.02, 0.004, 0.3]} />
                  <meshStandardMaterial color="#f7fbff" transparent opacity={0.78} roughness={0.25} />
                </mesh>
              </group>
              <mesh position={[arm.x, 0.02, arm.z]}>
                <sphereGeometry args={[0.012, 12, 12]} />
                <meshBasicMaterial color={arm.light} />
              </mesh>
            </group>
          );
        })}
        <mesh position={[0, 0.02, 0.01]} castShadow>
          <boxGeometry args={[0.16, 0.046, 0.22]} />
          <meshStandardMaterial color="#2c3342" metalness={0.5} roughness={0.38} />
        </mesh>
        <mesh position={[0, 0.055, -0.01]} scale={[1, 0.48, 1.2]} castShadow>
          <sphereGeometry args={[0.075, 28, 18]} />
          <meshStandardMaterial color="#10141c" metalness={0.18} roughness={0.28} />
        </mesh>
        <mesh position={[0, 0.028, 0.112]}>
          <boxGeometry args={[0.07, 0.008, 0.012]} />
          <meshStandardMaterial color="#bff7e6" emissive="#8ef0d0" emissiveIntensity={1.1} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * 0.055, -0.175, 0.01]}>
            <boxGeometry args={[0.014, 0.018, 0.26]} />
            <meshStandardMaterial color="#0d1016" metalness={0.55} roughness={0.38} />
          </mesh>
        ))}
      </group>
    </>
  );
}

function Rings({ engine }: { engine: SimEngine }) {
  const materials = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  useFrame(({ clock }) => {
    const course = engine.course;
    materials.current.forEach((material, index) => {
      if (!material) return;
      const next = engine.mode === 'course' && index === course.nextIndex && !course.finished;
      const passed = engine.mode === 'course' && index < course.nextIndex;
      const pulse = engine.reducedMotion ? 1 : 0.62 + Math.sin(clock.elapsedTime * 3.1) * 0.38;
      if (next) {
        material.color.set('#e9fff7');
        material.emissive.set('#7ddec4');
        material.emissiveIntensity = 0.45 + pulse * 0.7;
        material.opacity = 0.95;
      } else if (passed) {
        material.color.set('#8a7754');
        material.emissive.set('#4a3b24');
        material.emissiveIntensity = 0.25;
        material.opacity = 0.45;
      } else {
        material.color.set('#c5d2e2');
        material.emissive.set('#243246');
        material.emissiveIntensity = engine.mode === 'menu' ? 0.18 : 0.4;
        material.opacity = engine.mode === 'menu' ? 0.28 : 0.72;
      }
    });
  });

  return (
    <group>
      {COURSE.map((ring, index) => (
        <group
          key={ring.id}
          position={[ring.position.x, ring.position.y, ring.position.z]}
          rotation={[0, ring.heading, 0]}
        >
          <mesh>
            <torusGeometry args={[ring.radius, 0.07, 12, 56]} />
            <meshStandardMaterial
              ref={(node) => {
                materials.current[index] = node;
              }}
              transparent
              roughness={0.28}
              metalness={0.08}
              emissive="#243246"
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Stepper({ engine }: { engine: SimEngine }) {
  useFrame((_, dt) => {
    engine.step(dt);
  });
  return null;
}

export function FlightWorld({ engine }: { engine: SimEngine }) {
  const pad = useMemo(() => padTexture(), []);
  return (
    <Canvas
      className="flight-canvas"
      shadows
      dpr={[1, 1.5]}
      camera={{ fov: 38, near: 0.08, far: 420, position: [7, 3.2, 8] }}
      gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.2;
        gl.shadowMap.type = THREE.PCFShadowMap;
        gl.setClearColor('#10131a');
      }}
    >
      <Stepper engine={engine} />
      <ChaseCamera engine={engine} />
      <Sky />
      <hemisphereLight args={['#c5d4e8', '#3a2c24', 0.88]} />
      <ambientLight intensity={0.28} />
      <Sun engine={engine} />
      <directionalLight position={[-12, 8, -6]} intensity={0.55} color="#8eb4d6" />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <circleGeometry args={[170, 64]} />
        <meshStandardMaterial color="#121722" roughness={1} metalness={0} />
      </mesh>
      <Grid
        args={[200, 200]}
        position={[0, 0.01, 0]}
        cellSize={2}
        cellThickness={0.6}
        cellColor="#243044"
        sectionSize={10}
        sectionThickness={1.15}
        sectionColor="#3c4d66"
        fadeDistance={78}
        fadeStrength={1.6}
        infiniteGrid
      />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <circleGeometry args={[1.7, 40]} />
        <meshBasicMaterial map={pad} transparent depthWrite={false} />
      </mesh>
      {RIDGES.map((ridge) => (
        <mesh key={`${ridge.x}-${ridge.z}`} position={[ridge.x, ridge.h / 2, ridge.z]} castShadow receiveShadow>
          <coneGeometry args={[ridge.r, ridge.h, 6]} />
          <meshStandardMaterial color="#1c2433" roughness={0.92} metalness={0.04} />
        </mesh>
      ))}
      {BLOCKS.map((block) => (
        <mesh
          key={`${block.x}-${block.z}`}
          position={[block.x, block.h / 2, block.z]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[block.w, block.h, block.d]} />
          <meshStandardMaterial color="#171c28" roughness={0.86} metalness={0.08} />
        </mesh>
      ))}
      <Rings engine={engine} />
      <Drone engine={engine} />
      <fog attach="fog" args={['#141820', 28, 125]} />
    </Canvas>
  );
}
