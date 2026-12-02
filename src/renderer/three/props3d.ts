import * as THREE from 'three';
import type { PropId } from '../../engine/types';
import { createGoldMaterial, createPlushMaterial, getContactShadowTexture } from './materials';

export interface Prop3DHandle {
  id: PropId;
  group: THREE.Group;
  update: (timeSec: number, pulse: number) => void;
}

function addShadowDisc(parent: THREE.Group, size = 0.72): void {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.01;
  parent.add(mesh);
}

export function createProp3D(id: PropId): Prop3DHandle {
  const group = new THREE.Group();
  group.userData = { propId: id };
  addShadowDisc(group, 0.76);

  if (id === 'turntable') {
    const wood = createPlushMaterial('#C99A6B', { roughness: 0.68, bumpScale: 0.004 });
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.48), wood);
    plinth.position.y = 0.09;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    group.add(plinth);

    const recordPivot = new THREE.Group();
    recordPivot.position.set(-0.04, 0.185, 0);
    const vinyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, 0.025, 28),
      new THREE.MeshStandardMaterial({ color: '#1F2229', roughness: 0.28, metalness: 0.25 })
    );
    recordPivot.add(vinyl);

    const label = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.068, 0.029, 18),
      createPlushMaterial('#E86A4A', { roughness: 0.6 })
    );
    recordPivot.add(label);

    const grooveDot = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.03, 0.1),
      new THREE.MeshBasicMaterial({ color: '#454C59' })
    );
    grooveDot.position.set(0.11, 0.002, 0);
    recordPivot.add(grooveDot);
    group.add(recordPivot);

    const arm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.24, 8),
      createGoldMaterial()
    );
    arm.rotation.z = Math.PI / 2 - 0.12;
    arm.rotation.y = 0.45;
    arm.position.set(0.17, 0.22, -0.05);
    group.add(arm);

    return {
      id,
      group,
      update: (timeSec, pulse) => {
        recordPivot.rotation.y = -timeSec * (1.8 + pulse * 4);
        const s = 1 + Math.sin(pulse * Math.PI) * 0.14;
        group.scale.set(s, s, s);
      },
    };
  }

  if (id === 'teaset') {
    const tray = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.28, 0.05, 24),
      createPlushMaterial('#B8895C', { roughness: 0.72 })
    );
    tray.position.y = 0.03;
    tray.receiveShadow = true;
    group.add(tray);

    const potMat = new THREE.MeshPhysicalMaterial({
      color: '#6CA082',
      roughness: 0.35,
      clearcoat: 0.45,
      clearcoatRoughness: 0.3,
    });
    const pot = new THREE.Mesh(new THREE.SphereGeometry(0.15, 22, 18), potMat);
    pot.scale.set(1.05, 0.88, 1.05);
    pot.position.set(-0.07, 0.17, 0);
    pot.castShadow = true;
    group.add(pot);

    const lid = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 12, 10),
      createPlushMaterial('#EAE0D0')
    );
    lid.position.set(-0.07, 0.31, 0);
    group.add(lid);

    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.054, 0.11, 18),
      new THREE.MeshPhysicalMaterial({ color: '#F6F0E6', roughness: 0.3, clearcoat: 0.5 })
    );
    cup.position.set(0.14, 0.11, 0.06);
    cup.castShadow = true;
    group.add(cup);

    return {
      id,
      group,
      update: (_timeSec, pulse) => {
        const s = 1 + Math.sin(pulse * Math.PI) * 0.14;
        group.scale.set(s, s, s);
      },
    };
  }

  if (id === 'cushion') {
    const pillow = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 24, 18),
      createPlushMaterial('#F5ECDF', { roughness: 0.9 })
    );
    pillow.scale.set(1.12, 0.42, 1.02);
    pillow.position.y = 0.14;
    pillow.castShadow = true;
    pillow.receiveShadow = true;
    group.add(pillow);

    const piping = new THREE.Mesh(
      new THREE.TorusGeometry(0.34, 0.022, 10, 28),
      createPlushMaterial('#E86A4A')
    );
    piping.rotation.x = Math.PI / 2;
    piping.position.y = 0.14;
    group.add(piping);

    const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 12), createGoldMaterial());
    tuft.position.y = 0.26;
    group.add(tuft);

    return {
      id,
      group,
      update: (_timeSec, pulse) => {
        const squish = Math.sin(pulse * Math.PI);
        group.scale.set(1 + squish * 0.18, 1 - squish * 0.22, 1 + squish * 0.18);
      },
    };
  }

  // Warm Paper Lamp ('lantern') with real warm PointLight illuminating the sanctuary!
  const legMat = createPlushMaterial('#8C6544', { roughness: 0.72 });
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.015, 0.22, 8), legMat);
    leg.position.set(Math.cos(a) * 0.11, 0.11, Math.sin(a) * 0.11);
    leg.rotation.z = Math.cos(a) * 0.22;
    leg.rotation.x = -Math.sin(a) * 0.22;
    group.add(leg);
  }

  const shadeMat = new THREE.MeshStandardMaterial({
    color: '#FFF4DA',
    emissive: '#FFBE62',
    emissiveIntensity: 0.65,
    roughness: 0.78,
  });
  const shade = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 18), shadeMat);
  shade.scale.set(0.95, 1.15, 0.95);
  shade.position.y = 0.42;
  shade.castShadow = true;
  group.add(shade);

  const warmLight = new THREE.PointLight('#FFCA78', 1.4, 4.2, 1.8);
  warmLight.position.set(0, 0.46, 0.08);
  group.add(warmLight);

  return {
    id,
    group,
    update: (timeSec, pulse) => {
      const flicker = 0.65 + Math.sin(timeSec * 2.4) * 0.12 + pulse * 0.7;
      shadeMat.emissiveIntensity = flicker;
      warmLight.intensity = 1.2 + Math.sin(timeSec * 2.4) * 0.22 + pulse * 1.4;
      const s = 1 + Math.sin(pulse * Math.PI) * 0.12;
      group.scale.set(s, s, s);
    },
  };
}
