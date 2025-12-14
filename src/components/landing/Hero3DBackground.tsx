import { useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

function WaveGrid() {
  const meshRef = useRef<THREE.Mesh>(null);
  const geometryRef = useRef<THREE.PlaneGeometry>(null);
  
  const { positions, originalPositions } = useMemo(() => {
    const segments = 80;
    const geometry = new THREE.PlaneGeometry(40, 40, segments, segments);
    const positions = geometry.attributes.position.array as Float32Array;
    const originalPositions = new Float32Array(positions.length);
    originalPositions.set(positions);
    return { positions, originalPositions, geometry };
  }, []);

  useFrame((state) => {
    if (geometryRef.current) {
      const positionAttribute = geometryRef.current.attributes.position;
      const positions = positionAttribute.array as Float32Array;
      const time = state.clock.elapsedTime;

      for (let i = 0; i < positions.length; i += 3) {
        const x = originalPositions[i];
        const y = originalPositions[i + 1];
        
        // Create wave effect
        const waveX = Math.sin(x * 0.3 + time * 0.8) * 0.3;
        const waveY = Math.cos(y * 0.3 + time * 0.6) * 0.3;
        const wave = waveX + waveY;
        
        positions[i + 2] = wave;
      }
      
      positionAttribute.needsUpdate = true;
    }
  });

  return (
    <mesh 
      ref={meshRef} 
      rotation={[-Math.PI / 2.5, 0, 0]} 
      position={[0, -2, -5]}
    >
      <planeGeometry ref={geometryRef} args={[40, 40, 80, 80]} />
      <meshStandardMaterial 
        color="#1a1a1a"
        wireframe
        transparent
        opacity={0.4}
      />
    </mesh>
  );
}

function Scene() {
  return (
    <>
      <ambientLight intensity={0.1} />
      <pointLight position={[0, 10, 10]} intensity={0.3} color="#ffffff" />
      <WaveGrid />
    </>
  );
}

export const Hero3DBackground = () => {
  return (
    <div className="absolute inset-0 z-0">
      <Canvas
        camera={{ position: [0, 5, 12], fov: 50 }}
        dpr={[1, 2]}
        style={{ background: 'transparent' }}
      >
        <Scene />
      </Canvas>
    </div>
  );
};
