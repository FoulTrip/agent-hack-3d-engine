"use client";

import { memo, type ReactNode } from "react";
import {
  CANVAS_H,
  CANVAS_W,
  SCALE,
} from "@/features/retro-office/core/constants";
import {
  REMOTE_OFFICE_ZONE,
} from "@/features/retro-office/core/district";
import { toWorld } from "@/features/retro-office/core/geometry";

function ColombiaFlagArt() {
  const flagWidth = 0.52;
  const flagHeight = 0.3;
  return (
    <group>
      {/* Yellow (Top 50%) */}
      <mesh position={[0, flagHeight / 4, 0]}>
        <planeGeometry args={[flagWidth, flagHeight / 2]} />
        <meshBasicMaterial color="#fcd116" side={2} />
      </mesh>
      {/* Blue (Middle 25%) */}
      <mesh position={[0, 0, 0]}>
        <planeGeometry args={[flagWidth, flagHeight / 4]} />
        <meshBasicMaterial color="#003893" side={2} />
      </mesh>
      {/* Red (Bottom 25%) */}
      <mesh position={[0, -flagHeight / 4, 0]}>
        <planeGeometry args={[flagWidth, flagHeight / 4]} />
        <meshBasicMaterial color="#ce1126" side={2} />
      </mesh>
    </group>
  );
}

function OfficeFlagPole({
  position,
  rotY = 0,
  art,
}: {
  position: [number, number, number];
  rotY?: number;
  art: ReactNode;
}) {
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh position={[0, 0.08, 0]} receiveShadow>
        <cylinderGeometry args={[0.22, 0.28, 0.16, 18]} />
        <meshStandardMaterial color="#2c2c2c" roughness={0.9} metalness={0.1} />
      </mesh>
      <mesh position={[0, 1.32, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.024, 0.03, 2.48, 14]} />
        <meshStandardMaterial color="#d1d5db" roughness={0.3} metalness={0.8} />
      </mesh>
      <mesh position={[0, 2.6, 0]}>
        <sphereGeometry args={[0.06, 16, 16]} />
        <meshStandardMaterial color="#fbbf24" roughness={0.2} metalness={0.9} />
      </mesh>
      <group position={[0.42, 2.16, 0.02]} scale={[1.9, 1.9, 1.9]}>
        {art}
      </group>
    </group>
  );
}

function UsaFlagArt() {
  const flagWidth = 0.52;
  const flagHeight = 0.3;
  const stripeHeight = flagHeight / 13;
  const cantonWidth = flagWidth * 0.4;
  const cantonHeight = stripeHeight * 7;

  return (
    <>
      {Array.from({ length: 13 }).map((_, index) => (
        <mesh
          key={`usa-stripe-${index}`}
          position={[0, flagHeight / 2 - stripeHeight / 2 - index * stripeHeight, 0]}
        >
          <planeGeometry args={[flagWidth, stripeHeight]} />
          <meshBasicMaterial
            color={index % 2 === 0 ? "#b22234" : "#ffffff"}
            side={2}
          />
        </mesh>
      ))}
      <mesh
        position={[
          -flagWidth / 2 + cantonWidth / 2,
          flagHeight / 2 - cantonHeight / 2,
          0.001,
        ]}
      >
        <planeGeometry args={[cantonWidth, cantonHeight]} />
        <meshBasicMaterial color="#3c3b6e" side={2} />
      </mesh>
      {Array.from({ length: 5 }).map((_, row) =>
        Array.from({ length: 6 }).map((__, column) => (
          <mesh
            key={`usa-star-${row}-${column}`}
            position={[
              -flagWidth / 2 + 0.04 + column * 0.025,
              flagHeight / 2 - 0.03 - row * 0.035,
              0.002,
            ]}
          >
            <circleGeometry args={[0.0045, 6]} />
            <meshBasicMaterial color="#ffffff" side={2} />
          </mesh>
        )),
      )}
    </>
  );
}

export const FloorAndWalls = memo(function FloorAndWalls({
  showRemoteOffice = true,
}: {
  showRemoteOffice?: boolean;
}) {
  const [districtCenterX, , rawDistrictCenterZ] = toWorld(CANVAS_W / 2, CANVAS_H / 2);
  const [ , , remoteZoneCenterZ] = toWorld(0, (REMOTE_OFFICE_ZONE.minY + REMOTE_OFFICE_ZONE.maxY) / 2);
  
  const districtCenterZ = showRemoteOffice ? remoteZoneCenterZ : rawDistrictCenterZ;
  
  const districtWidth = CANVAS_W * SCALE * 2.5; 
  const districtHeight = CANVAS_H * SCALE * 3.5;

  return (
    <group>
      {/* Mega Ground - Total Darkness */}
      <mesh
        position={[districtCenterX, -0.02, districtCenterZ]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      >
        <planeGeometry args={[districtWidth * 5, districtHeight * 5]} />
        <meshStandardMaterial color="#050505" roughness={1} metalness={0} />
      </mesh>

      {/* Main Floor - High Fidelity Slate surface */}
      <mesh
        position={[districtCenterX, -0.01, districtCenterZ]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      >
        <planeGeometry args={[districtWidth, districtHeight]} />
        <meshStandardMaterial color="#141b2d" roughness={0.7} metalness={0.1} />
      </mesh>

      {/* Cyber Grid Lines Overlay */}
      <group position={[districtCenterX, 0.001, districtCenterZ]}>
        {Array.from({ length: 61 }).map((_, i) => (
          <mesh key={`grid-v-${i}`} position={[(i - 30) * (districtWidth / 60), 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.02, districtHeight]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.15} />
          </mesh>
        ))}
        {Array.from({ length: 61 }).map((_, i) => (
          <mesh key={`grid-h-${i}`} position={[0, 0, (i - 30) * (districtHeight / 60)]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[districtWidth, 0.02]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.15} />
          </mesh>
        ))}
      </group>
      
      {/* Central Axis Glow */}
      <mesh position={[districtCenterX, 0.002, districtCenterZ]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.1, districtHeight]} />
        <meshBasicMaterial color="#0ea5e9" transparent opacity={0.15} />
      </mesh>
    </group>
  );
});

export const WallPictures = memo(function WallPictures({
  showRemoteOffice = true,
  country = "CO",
}: {
  showRemoteOffice?: boolean;
  country?: string;
}) {
  const [flagX, , flagZ] = toWorld(150, REMOTE_OFFICE_ZONE.minY + 200);
  
  return (
    <group>
      <OfficeFlagPole
        position={[flagX, 0, flagZ]}
        rotY={0.5}
        art={country === "US" ? <UsaFlagArt /> : <ColombiaFlagArt />}
      />
    </group>
  );
});
