import { useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float } from '@react-three/drei';
import * as THREE from 'three';

function FloatingShape({ position, scale, speed, rotationSpeed }: { 
  position: [number, number, number]; 
  scale: number;
  speed: number;
  rotationSpeed: number;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  
  useFrame((state) => {
    if (meshRef.current) {
      meshRef.current.rotation.x += rotationSpeed * 0.002;
      meshRef.current.rotation.y += rotationSpeed * 0.003;
      meshRef.current.position.y = position[1] + Math.sin(state.clock.elapsedTime * speed) * 0.3;
    }
  });

  return (
    <Float speed={1.5} rotationIntensity={0.2} floatIntensity={0.3}>
      <mesh ref={meshRef} position={position} scale={scale}>
        <icosahedronGeometry args={[1, 0]} />
        <meshStandardMaterial 
          color="#3B82F6" 
          transparent 
          opacity={0.15}
          wireframe
        />
      </mesh>
    </Float>
  );
}

function FloatingRing({ position, scale, speed }: { 
  position: [number, number, number]; 
  scale: number;
  speed: number;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  
  useFrame((state) => {
    if (meshRef.current) {
      meshRef.current.rotation.x = Math.sin(state.clock.elapsedTime * speed * 0.3) * 0.2;
      meshRef.current.rotation.y += 0.003;
      meshRef.current.rotation.z = Math.cos(state.clock.elapsedTime * speed * 0.2) * 0.1;
    }
  });

  return (
    <mesh ref={meshRef} position={position} scale={scale}>
      <torusGeometry args={[1, 0.02, 16, 100]} />
      <meshStandardMaterial 
        color="#3B82F6" 
        transparent 
        opacity={0.2}
        emissive="#3B82F6"
        emissiveIntensity={0.3}
      />
    </mesh>
  );
}

function Particles({ count = 50 }) {
  const points = useMemo(() => {
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 20;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 20;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 10;
    }
    return positions;
  }, [count]);

  const pointsRef = useRef<THREE.Points>(null);

  useFrame((state) => {
    if (pointsRef.current) {
      pointsRef.current.rotation.y = state.clock.elapsedTime * 0.02;
      pointsRef.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.01) * 0.1;
    }
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          count={count}
          array={points}
          itemSize={3}
        />
      </bufferGeometry>
      <pointsMaterial 
        color="#3B82F6" 
        size={0.03} 
        transparent 
        opacity={0.6}
        sizeAttenuation
      />
    </points>
  );
}

function Scene() {
  return (
    <>
      <ambientLight intensity={0.2} />
      <pointLight position={[10, 10, 10]} intensity={0.5} color="#3B82F6" />
      <pointLight position={[-10, -10, -10]} intensity={0.3} color="#60A5FA" />
      
      <Particles count={80} />
      
      <FloatingShape position={[-4, 2, -5]} scale={1.2} speed={0.5} rotationSpeed={1} />
      <FloatingShape position={[4, -1, -6]} scale={0.8} speed={0.7} rotationSpeed={0.8} />
      <FloatingShape position={[-2, -3, -4]} scale={0.6} speed={0.6} rotationSpeed={1.2} />
      <FloatingShape position={[5, 3, -7]} scale={1} speed={0.4} rotationSpeed={0.6} />
      
      <FloatingRing position={[0, 0, -8]} scale={3} speed={0.3} />
      <FloatingRing position={[-3, 1, -6]} scale={1.5} speed={0.5} />
      <FloatingRing position={[3, -2, -5]} scale={1.8} speed={0.4} />
    </>
  );
}

export const Hero3DBackground = () => {
  return (
    <div className="absolute inset-0 z-0">
      <Canvas
        camera={{ position: [0, 0, 5], fov: 60 }}
        dpr={[1, 2]}
        style={{ background: 'transparent' }}
      >
        <Scene />
      </Canvas>
    </div>
  );
};