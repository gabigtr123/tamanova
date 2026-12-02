import * as THREE from 'three';
import type { AccessoryId, MoodState, SpeciesId } from '../../engine/types';
import {
  createGlossyEyeMaterial,
  createGoldMaterial,
  createPlushMaterial,
  getBlushTexture,
  getContactShadowTexture,
  getEggSpeckleTexture,
  getKnitBumpTexture,
} from './materials';

export interface Companion3DFrame {
  mood: MoodState;
  accessory: AccessoryId;
  timeSec: number;
  dt: number;
  eggWarmth: number;
  lookX: number; // -1..1
  lookY: number; // -1..1
  bounceY: number; // world units
  squashX: number;
  squashY: number;
  eatingPhase: number; // 0..1
  spinBoost: number; // radians
  isFocusing: boolean;
  isRaining: boolean;
  isPlaydate: boolean;
  waveBoost: number; // 0..1
}

interface SpeciesPalette {
  body: string;
  belly: string;
  accent: string;
  earInner: string;
  cheek: string;
  archetype: 'egg' | 'mochi_blob' | 'fox' | 'bear' | 'lynx' | 'spirit';
}

const SPECIES_PALETTES: Record<SpeciesId, SpeciesPalette> = {
  egg: {
    body: '#FFF8EE',
    belly: '#F4DFC8',
    accent: '#E88356',
    earInner: '#F4DFC8',
    cheek: '#F4A69E',
    archetype: 'egg',
  },
  sproutling: {
    body: '#F2A98E',
    belly: '#FFF3E4',
    accent: '#6BB074',
    earInner: '#FFD9C8',
    cheek: '#F27E78',
    archetype: 'mochi_blob',
  },
  spark: {
    body: '#EE7E4E',
    belly: '#FFF4E6',
    accent: '#F4C44E',
    earInner: '#FFD5BD',
    cheek: '#F48A78',
    archetype: 'fox',
  },
  cloud: {
    body: '#EBDCCB',
    belly: '#FFF8F0',
    accent: '#82B592',
    earInner: '#D4B094',
    cheek: '#EB9B94',
    archetype: 'bear',
  },
  solis: {
    body: '#E56D3B',
    belly: '#FFF5E8',
    accent: '#F5C451',
    earInner: '#F7C9AD',
    cheek: '#EE7E76',
    archetype: 'fox',
  },
  volt: {
    body: '#5E9BE5',
    belly: '#F0F6FF',
    accent: '#F6C945',
    earInner: '#D2E5FA',
    cheek: '#E88FA0',
    archetype: 'lynx',
  },
  mochi: {
    body: '#F7EAD9',
    belly: '#E3A499',
    accent: '#F2C55C',
    earInner: '#DC9A8F',
    cheek: '#EE8B88',
    archetype: 'bear',
  },
  moss: {
    body: '#74AE87',
    belly: '#EEF7EE',
    accent: '#F2C85B',
    earInner: '#C6E3CC',
    cheek: '#E99B96',
    archetype: 'spirit',
  },
};

function createPearTorsoGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 18;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps; // 0 bottom -> 1 top
    const y = (t - 0.5) * 0.92;
    // Plump cozy pear silhouette wider at base, gently tapering to neck
    const baseRadius = Math.sin(t * Math.PI);
    const pearBias = 1 + (0.45 - t) * 0.34;
    const r = Math.max(0.002, baseRadius * 0.48 * pearBias);
    pts.push(new THREE.Vector2(r, y));
  }
  return new THREE.LatheGeometry(pts, 32);
}

function createEggGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 28;
  for (let i = 0; i <= steps; i += 1) {
    const theta = (i / steps) * Math.PI; // 0 bottom -> PI top
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const y = (1 - cosT) * 0.68;
    // Classic smooth rounded ceramic egg: slightly plumper lower half, smoothly rounded dome top
    const taper = 1 - 0.16 * ((1 - cosT) * 0.5);
    const r = Math.max(0.002, sinT * 0.56 * taper);
    pts.push(new THREE.Vector2(r, y));
  }
  return new THREE.LatheGeometry(pts, 36);
}

function createUmbrellaCanopyGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 14;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps; // 0 tip -> 1 rim
    const r = t * 1.18;
    const y = Math.cos(t * Math.PI * 0.52) * 0.44;
    pts.push(new THREE.Vector2(r, y));
  }
  return new THREE.LatheGeometry(pts, 10);
}

export class CompanionRig3D {
  public readonly root = new THREE.Group();
  private readonly bodyPivot = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly leftEye = new THREE.Group();
  private readonly rightEye = new THREE.Group();
  private readonly sleepLids = new THREE.Group();
  private readonly leftEar = new THREE.Group();
  private readonly rightEar = new THREE.Group();
  private readonly leftArm = new THREE.Group();
  private readonly rightArm = new THREE.Group();
  private readonly tailGroup = new THREE.Group();
  private readonly sproutGroup = new THREE.Group();
  private readonly shadowMesh: THREE.Mesh;

  private readonly accessoryGroups: Partial<Record<AccessoryId, THREE.Group>> = {};
  private readonly umbrellaGroup = new THREE.Group();

  private currentSpecies: SpeciesId;
  private blinkTimer = 2.6;
  private blinkDuration = 0;
  private smoothLookX = 0;
  private smoothLookY = 0;
  private eggEmblemMat: THREE.MeshStandardMaterial | null = null;

  constructor(initialSpecies: SpeciesId) {
    this.currentSpecies = initialSpecies;

    // Ground contact AO shadow disc
    const shadowGeo = new THREE.PlaneGeometry(1.75, 1.75);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    });
    this.shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    this.shadowMesh.rotation.x = -Math.PI / 2;
    this.shadowMesh.position.y = 0.008;
    this.root.add(this.shadowMesh);
    this.root.add(this.bodyPivot);

    this.rebuildSpecies(initialSpecies);
  }

  public setSpecies(species: SpeciesId): void {
    if (species === this.currentSpecies) return;
    this.currentSpecies = species;
    this.rebuildSpecies(species);
  }

  private clearGroup(g: THREE.Group): void {
    while (g.children.length > 0) {
      const child = g.children[0]!;
      g.remove(child);
    }
  }

  private rebuildSpecies(species: SpeciesId): void {
    this.clearGroup(this.bodyPivot);
    this.clearGroup(this.headGroup);
    this.clearGroup(this.leftEye);
    this.clearGroup(this.rightEye);
    this.clearGroup(this.sleepLids);
    this.clearGroup(this.leftEar);
    this.clearGroup(this.rightEar);
    this.clearGroup(this.leftArm);
    this.clearGroup(this.rightArm);
    this.clearGroup(this.tailGroup);
    this.clearGroup(this.sproutGroup);
    this.clearGroup(this.umbrellaGroup);
    for (const k of Object.keys(this.accessoryGroups) as AccessoryId[]) {
      delete this.accessoryGroups[k];
    }
    this.eggEmblemMat = null;

    const palette = SPECIES_PALETTES[species];
    if (palette.archetype === 'egg') {
      this.buildSolarEgg();
      return;
    }

    const bodyMat = createPlushMaterial(palette.body);
    const bellyMat = createPlushMaterial(palette.belly, { roughness: 0.86 });
    const accentMat = createPlushMaterial(palette.accent, { roughness: 0.65 });
    const earInnerMat = createPlushMaterial(palette.earInner, { roughness: 0.85 });
    const eyeMat = createGlossyEyeMaterial();
    const goldMat = createGoldMaterial();
    const catchlightMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });

    const isBlob = palette.archetype === 'mochi_blob';
    const isFox = palette.archetype === 'fox';
    const isBear = palette.archetype === 'bear';
    const isLynx = palette.archetype === 'lynx';
    const isSpirit = palette.archetype === 'spirit';

    // 1. Torso
    const torsoMesh = new THREE.Mesh(
      isBlob ? new THREE.SphereGeometry(0.58, 32, 24) : createPearTorsoGeometry(),
      bodyMat
    );
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    if (isBlob) {
      torsoMesh.scale.set(1.12, 0.92, 1.0);
      torsoMesh.position.y = 0.56;
    } else {
      torsoMesh.position.y = 0.62;
    }
    this.bodyPivot.add(torsoMesh);

    // Soft belly patch (cleanly proud of torso surface with zero z-fighting)
    const bellyMesh = new THREE.Mesh(
      new THREE.SphereGeometry(isBlob ? 0.27 : 0.32, 24, 20),
      bellyMat
    );
    bellyMesh.scale.set(0.95, 0.96, 0.44);
    bellyMesh.position.set(0, isBlob ? 0.43 : 0.56, isBlob ? 0.49 : 0.37);
    this.bodyPivot.add(bellyMesh);

    // 2. Sculpted Feet / Paws grounded cleanly on y = 0
    const footMat = species === 'mochi' ? bellyMat : bodyMat;
    const pawPadMat = createPlushMaterial(species === 'mochi' ? '#C4776B' : '#E6A096', {
      roughness: 0.72,
    });
    for (const side of [-1, 1] as const) {
      const footGroup = new THREE.Group();
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.21, 22, 18), footMat);
      foot.scale.set(0.95, 0.78, 1.22);
      foot.castShadow = true;
      footGroup.add(foot);

      // Cute toe beans on seated bear/blob (proud of foot surface)
      if (isBear || isBlob) {
        const mainPad = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 12), pawPadMat);
        mainPad.scale.set(1.08, 0.88, 0.45);
        mainPad.position.set(0, -0.02, 0.248);
        footGroup.add(mainPad);
        for (const toeX of [-0.074, 0, 0.074]) {
          const toe = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), pawPadMat);
          toe.scale.set(1, 1, 0.65);
          toe.position.set(toeX, 0.075 - Math.abs(toeX) * 0.22, 0.24);
          footGroup.add(toe);
        }
      } else {
        // Clean rounded cream paw pads for Fox / Lynx / Spirit (zero z-fighting)
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 14), bellyMat);
        tip.scale.set(0.95, 0.72, 0.92);
        tip.position.set(0, -0.015, 0.155);
        footGroup.add(tip);
      }

      footGroup.position.set(side * 0.28, 0.16, 0.24);
      footGroup.rotation.y = side * 0.24;
      this.bodyPivot.add(footGroup);
    }

    // 3. Articulated Arms
    const armMat = species === 'mochi' ? bellyMat : bodyMat;
    for (const side of [-1, 1] as const) {
      const armPivot = side === -1 ? this.leftArm : this.rightArm;
      const armGeo = new THREE.CapsuleGeometry(0.11, 0.22, 10, 16);
      const arm = new THREE.Mesh(armGeo, armMat);
      arm.position.set(0, -0.13, 0.06);
      arm.rotation.z = side * 0.35;
      arm.rotation.x = -0.35;
      arm.castShadow = true;
      armPivot.add(arm);

      armPivot.position.set(side * (isBlob ? 0.56 : 0.42), isBlob ? 0.6 : 0.84, 0.12);
      this.bodyPivot.add(armPivot);
    }

    // 4. Sculpted Head Group (articulates smoothly in 3D!)
    this.headGroup.position.set(0, isBlob ? 0.72 : 1.34, 0.04);
    this.bodyPivot.add(this.headGroup);

    if (!isBlob) {
      const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.54, 36, 28), bodyMat);
      headSphere.scale.set(1.12, 0.96, 0.98);
      headSphere.castShadow = true;
      headSphere.receiveShadow = true;
      this.headGroup.add(headSphere);
    }

    // Soft sculpted cream cheeks & muzzle (blends smoothly into Pixar fox/lynx/bear face!)
    if (isFox || isLynx || isSpirit) {
      for (const side of [-1, 1] as const) {
        const cheekFluff = new THREE.Mesh(new THREE.SphereGeometry(0.24, 22, 18), bellyMat);
        cheekFluff.scale.set(1.18, 0.72, 0.75);
        cheekFluff.position.set(side * 0.25, -0.14, 0.29);
        this.headGroup.add(cheekFluff);
      }
      const snout = new THREE.Mesh(new THREE.SphereGeometry(0.19, 22, 18), bellyMat);
      snout.scale.set(1.18, 0.78, 0.92);
      snout.position.set(0, -0.13, 0.45);
      this.headGroup.add(snout);
    } else if (isBear) {
      const snout = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 22, 18),
        species === 'mochi' ? bellyMat : createPlushMaterial('#FFF7EE')
      );
      snout.scale.set(1.18, 0.84, 0.82);
      snout.position.set(0, -0.11, 0.45);
      this.headGroup.add(snout);
    }

    // Cute sculpted dark nose + clearly visible ':3' smile on snout tip
    const noseY = isBlob ? 0.05 : -0.08;
    const noseZ = isBlob ? 0.62 : 0.62;
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 12), eyeMat);
    nose.scale.set(1.25, 0.85, 0.85);
    nose.position.set(0, noseY, noseZ);
    this.headGroup.add(nose);

    for (const side of [-1, 1] as const) {
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(0.044, 0.011, 10, 18, Math.PI * 0.82),
        eyeMat
      );
      arc.position.set(side * 0.04, noseY - 0.048, noseZ - 0.01);
      arc.rotation.z = Math.PI + (side === -1 ? 0.16 : 0.04);
      this.headGroup.add(arc);
    }

    // 5. Expressive Glossy 3D Eyes with Dual Specular Catchlights
    const eyeY = isBlob ? 0.14 : 0.05;
    const eyeZ = isBlob ? 0.55 : 0.49;
    const eyeSpacing = isBlob ? 0.22 : 0.22;

    for (const side of [-1, 1] as const) {
      const eyeGroup = side === -1 ? this.leftEye : this.rightEye;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.092, 20, 18), eyeMat);
      orb.scale.set(0.96, 1.06, 0.78);
      eyeGroup.add(orb);

      const bigDot = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), catchlightMat);
      bigDot.position.set(0.026, 0.03, 0.064);
      eyeGroup.add(bigDot);

      const smallDot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), catchlightMat);
      smallDot.position.set(-0.02, -0.024, 0.066);
      eyeGroup.add(smallDot);

      eyeGroup.position.set(side * eyeSpacing, eyeY, eyeZ);
      this.headGroup.add(eyeGroup);

      // Sleeping closed eyelid arcs
      const lid = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.014, 8, 16, Math.PI), eyeMat);
      lid.position.set(side * eyeSpacing, eyeY, eyeZ + 0.045);
      lid.rotation.z = Math.PI;
      this.sleepLids.add(lid);

      // Soft rosy blush cheek planes
      const blush = new THREE.Mesh(
        new THREE.PlaneGeometry(0.24, 0.16),
        new THREE.MeshBasicMaterial({
          map: getBlushTexture(),
          transparent: true,
          depthWrite: false,
          opacity: 0.78,
        })
      );
      blush.position.set(side * (eyeSpacing + 0.14), eyeY - 0.13, eyeZ - 0.02);
      blush.rotation.y = side * 0.36;
      this.headGroup.add(blush);
    }
    this.sleepLids.visible = false;
    this.headGroup.add(this.sleepLids);

    // 6. Species Ears & Crown Accents
    if (isBlob) {
      // Bouncy 2-leaf emerald sprout rooted snugly into Sproutling's head
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.24, 10), accentMat);
      stem.position.y = 0.12;
      this.sproutGroup.add(stem);

      for (const side of [-1, 1] as const) {
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), accentMat);
        leaf.scale.set(1.35, 0.45, 0.75);
        leaf.position.set(side * 0.13, 0.24, 0);
        leaf.rotation.z = side * -0.42;
        this.sproutGroup.add(leaf);
      }
      this.sproutGroup.position.set(0, 0.32, 0);
      this.headGroup.add(this.sproutGroup);
    } else if (isFox || isLynx || isSpirit) {
      for (const side of [-1, 1] as const) {
        const earPivot = side === -1 ? this.leftEar : this.rightEar;
        const earOuter = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.5, 22), bodyMat);
        earOuter.scale.set(1.0, 1.0, 0.65);
        earOuter.position.y = 0.22;
        earOuter.castShadow = true;
        earPivot.add(earOuter);

        // Soft rounded ear tip so ears feel plush instead of razor-sharp
        const tipBall = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), bodyMat);
        tipBall.position.y = 0.45;
        earPivot.add(tipBall);

        const earInner = new THREE.Mesh(new THREE.ConeGeometry(0.125, 0.34, 16), earInnerMat);
        earInner.scale.set(1.0, 1.0, 0.4);
        earInner.position.set(0, 0.2, 0.068);
        earPivot.add(earInner);

        // Golden lynx ear tufts
        if (isLynx) {
          const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.15, 12), goldMat);
          tuft.position.set(0, 0.51, 0);
          earPivot.add(tuft);
        }

        earPivot.position.set(side * 0.34, 0.4, -0.02);
        earPivot.rotation.z = side * -0.3;
        earPivot.rotation.x = 0.08;
        this.headGroup.add(earPivot);
      }

      // Forehead emblem
      if (isSpirit) {
        const bud = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 14), goldMat);
        bud.position.set(0, 0.54, 0.08);
        this.headGroup.add(bud);
      } else {
        const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.062, 0), goldMat);
        crest.scale.set(1, 1, 0.42);
        crest.position.set(0, 0.28, 0.51);
        this.headGroup.add(crest);
      }
    } else if (isBear) {
      const earMat = species === 'mochi' ? bellyMat : bodyMat;
      for (const side of [-1, 1] as const) {
        const earPivot = side === -1 ? this.leftEar : this.rightEar;
        const outer = new THREE.Mesh(new THREE.SphereGeometry(0.19, 22, 18), earMat);
        outer.scale.set(1, 0.96, 0.65);
        outer.castShadow = true;
        earPivot.add(outer);

        const inner = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 14), earInnerMat);
        inner.scale.set(1, 0.95, 0.45);
        inner.position.set(0, 0, 0.075);
        earPivot.add(inner);

        earPivot.position.set(side * 0.42, 0.42, -0.02);
        this.headGroup.add(earPivot);
      }

      if (species === 'mochi') {
        // Golden crescent moon charm proudly seated on Mochi Bear's forehead
        const moon = new THREE.Mesh(
          new THREE.TorusGeometry(0.064, 0.02, 12, 24, Math.PI * 1.35),
          goldMat
        );
        moon.position.set(0, 0.27, 0.525);
        moon.rotation.z = 0.65;
        this.headGroup.add(moon);
      } else {
        // Little sprout sprig on Puffkin
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), accentMat);
        leaf.scale.set(1.2, 0.5, 0.8);
        leaf.position.set(0, 0.54, 0.02);
        this.headGroup.add(leaf);
      }
    }

    // 7. Articulated Fluffy 3D Tail
    this.tailGroup.position.set(0, 0.36, -0.38);
    this.bodyPivot.add(this.tailGroup);

    if (isFox || isLynx || isSpirit) {
      // Plush sculpted S-curved fox/lynx tail with cream fluffy tip
      const seg1 = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 16), bodyMat);
      seg1.position.set(0.2, 0.12, -0.1);
      seg1.scale.set(0.95, 1.0, 1.2);
      seg1.castShadow = true;
      this.tailGroup.add(seg1);

      const seg2 = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 16), bodyMat);
      seg2.position.set(0.42, 0.32, -0.14);
      seg2.scale.set(1.0, 1.15, 1.0);
      seg2.castShadow = true;
      this.tailGroup.add(seg2);

      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.23, 0.38, 18), bellyMat);
      tip.position.set(0.54, 0.58, -0.12);
      tip.rotation.z = -0.35;
      this.tailGroup.add(tip);
    } else if (isBear) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.18, 18, 14), bellyMat);
      puff.position.set(0, 0.04, -0.1);
      this.tailGroup.add(puff);
    }

    // 8. Build Real 3D Accessories & Contextual 3D Rain Umbrella
    this.buildAccessories(isBlob, goldMat);
    this.buildRainUmbrella(isBlob);
  }

  private buildSolarEgg(): void {
    // Cozy ceramic saucer nest
    const nest = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.11, 14, 32),
      createPlushMaterial('#DECBB6', { roughness: 0.9 })
    );
    nest.rotation.x = Math.PI / 2;
    nest.position.y = 0.1;
    nest.receiveShadow = true;
    this.bodyPivot.add(nest);

    // Speckled handmade ceramic egg
    const eggMat = new THREE.MeshPhysicalMaterial({
      map: getEggSpeckleTexture(),
      roughness: 0.42,
      metalness: 0.02,
      clearcoat: 0.25,
      clearcoatRoughness: 0.35,
    });
    const eggMesh = new THREE.Mesh(createEggGeometry(), eggMat);
    eggMesh.position.y = 0.08;
    eggMesh.castShadow = true;
    eggMesh.receiveShadow = true;
    this.bodyPivot.add(eggMesh);

    // Glowing golden starlight emblem on front of egg
    this.eggEmblemMat = new THREE.MeshStandardMaterial({
      color: '#F5C451',
      emissive: '#F5A631',
      emissiveIntensity: 0.35,
      metalness: 0.7,
      roughness: 0.25,
    });
    const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), this.eggEmblemMat);
    emblem.scale.set(1, 1.2, 0.35);
    emblem.position.set(0, 0.72, 0.53);
    this.bodyPivot.add(emblem);
  }

  private buildAccessories(isBlob: boolean, goldMat: THREE.MeshStandardMaterial): void {
    // Cozy Ribbed Knit Scarf (snug collar + rounded capsule tail cleanly proud of chest)
    const scarfGroup = new THREE.Group();
    const knitMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#D95B43'),
      roughness: 0.9,
      sheen: 0.65,
      sheenColor: new THREE.Color('#F5A28C'),
      bumpMap: getKnitBumpTexture(),
      bumpScale: 0.022,
    });
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.105, 16, 32), knitMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, isBlob ? 0.36 : 0.95, 0.05);
    scarfGroup.add(collar);

    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.24, 10, 16), knitMat);
    tail.scale.set(1.05, 1, 0.55);
    tail.position.set(0.24, isBlob ? 0.22 : 0.74, 0.48);
    tail.rotation.z = -0.22;
    scarfGroup.add(tail);

    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.088, 0.042, 16),
      createPlushMaterial('#FFF4E4')
    );
    stripe.scale.set(1.06, 1, 0.58);
    stripe.position.set(0.26, isBlob ? 0.14 : 0.65, 0.485);
    stripe.rotation.z = -0.22;
    scarfGroup.add(stripe);

    scarfGroup.visible = false;
    this.bodyPivot.add(scarfGroup);
    this.accessoryGroups.scarf = scarfGroup;

    // Studio Headphones (snugly fitted to headGroup!)
    const hpGroup = new THREE.Group();
    const bandMat = new THREE.MeshStandardMaterial({
      color: '#2A2F38',
      roughness: 0.42,
      metalness: 0.15,
    });
    const padMat = createPlushMaterial('#E86A4A', { roughness: 0.65 });
    const bandRadius = isBlob ? 0.58 : 0.6;
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(bandRadius, 0.045, 12, 32, Math.PI),
      bandMat
    );
    band.position.set(0, isBlob ? -0.02 : 0.04, 0.0);
    hpGroup.add(band);

    for (const side of [-1, 1] as const) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.1, 20), bandMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(side * bandRadius, isBlob ? -0.04 : 0.02, 0.02);
      hpGroup.add(cup);

      const cushion = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.04, 10, 20), padMat);
      cushion.rotation.y = Math.PI / 2;
      cushion.position.set(side * (bandRadius - 0.05), isBlob ? -0.04 : 0.02, 0.02);
      hpGroup.add(cushion);
    }
    hpGroup.visible = false;
    this.headGroup.add(hpGroup);
    this.accessoryGroups.headphones = hpGroup;

    // Amber Pocket Shades (attached to headGroup)
    const shadesGroup = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({
      color: '#23272E',
      roughness: 0.3,
      metalness: 0.3,
    });
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: '#F2A23C',
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: 0.82,
      clearcoat: 1,
    });
    const sy = isBlob ? 0.14 : 0.05;
    const sz = isBlob ? 0.6 : 0.57;
    for (const side of [-1, 1] as const) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.02, 10, 24), frameMat);
      rim.position.set(side * 0.21, sy, sz);
      shadesGroup.add(rim);

      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.12, 22), lensMat);
      lens.position.set(side * 0.21, sy, sz + 0.005);
      shadesGroup.add(lens);
    }
    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.14, 8), frameMat);
    bridge.rotation.z = Math.PI / 2;
    bridge.position.set(0, sy + 0.02, sz);
    shadesGroup.add(bridge);
    shadesGroup.visible = false;
    this.headGroup.add(shadesGroup);
    this.accessoryGroups.shades = shadesGroup;

    // Brushed Gold Nova Crown
    const crownGroup = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.17, 0.14, 20), goldMat);
    crownGroup.add(ring);
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.13, 10), goldMat);
      spike.position.set(Math.cos(a) * 0.18, 0.11, Math.sin(a) * 0.18);
      crownGroup.add(spike);
    }
    crownGroup.position.set(0.05, isBlob ? 0.45 : 0.58, 0.02);
    crownGroup.rotation.z = -0.14;
    crownGroup.visible = false;
    this.headGroup.add(crownGroup);
    this.accessoryGroups.crown = crownGroup;

    // Floating Starlight Halo
    const haloGroup = new THREE.Group();
    const haloMat = new THREE.MeshStandardMaterial({
      color: '#F7D26A',
      emissive: '#F5B841',
      emissiveIntensity: 0.45,
      metalness: 0.8,
      roughness: 0.2,
    });
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.03, 12, 32), haloMat);
    halo.rotation.x = Math.PI / 2;
    haloGroup.add(halo);
    haloGroup.position.set(0, isBlob ? 0.65 : 0.84, 0);
    haloGroup.visible = false;
    this.headGroup.add(haloGroup);
    this.accessoryGroups.halo = haloGroup;
  }

  /**
   * Builds a charming Pixar-style 3D Red Rain Umbrella (auto-pops up during Rain weather!).
   */
  private buildRainUmbrella(isBlob: boolean): void {
    const canopyMat = new THREE.MeshPhysicalMaterial({
      color: '#DF3B34',
      roughness: 0.34,
      metalness: 0.05,
      clearcoat: 0.55,
      clearcoatRoughness: 0.24,
      side: THREE.DoubleSide,
    });
    const shaftMat = new THREE.MeshStandardMaterial({
      color: '#343840',
      metalness: 0.72,
      roughness: 0.28,
    });
    const handleMat = new THREE.MeshStandardMaterial({
      color: '#A86442',
      roughness: 0.52,
    });

    const canopyY = isBlob ? 1.62 : 2.02;
    const canopy = new THREE.Mesh(createUmbrellaCanopyGeometry(), canopyMat);
    canopy.scale.set(0.92, 0.92, 0.92);
    canopy.position.set(0.06, canopyY, 0.04);
    canopy.castShadow = true;
    this.umbrellaGroup.add(canopy);

    // Finial tip centered cleanly atop the canopy
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.12, 10), handleMat);
    tip.position.set(0.06, canopyY + 0.44, 0.04);
    this.umbrellaGroup.add(tip);

    // Slim metallic shaft anchored cleanly underneath the canopy down to the right paw
    const pawY = isBlob ? 0.62 : 0.78;
    const topY = canopyY + 0.28;
    const shaftLen = topY - pawY;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, shaftLen, 10), shaftMat);
    shaft.position.set(0.24, (topY + pawY) * 0.5, 0.14);
    shaft.rotation.z = 0.21;
    this.umbrellaGroup.add(shaft);

    // J-hook wooden handle in paw
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.02, 8, 16, Math.PI), handleMat);
    hook.position.set(0.38, pawY - 0.03, 0.16);
    hook.rotation.z = Math.PI;
    this.umbrellaGroup.add(hook);

    this.umbrellaGroup.visible = false;
    this.bodyPivot.add(this.umbrellaGroup);
  }

  public update(frame: Companion3DFrame): void {
    const t = frame.timeSec;
    const isEgg = this.currentSpecies === 'egg';

    // Shadow subtly scales smaller & softer when jumping
    const jumpFactor = Math.max(0.55, 1 - frame.bounceY * 0.26);
    this.shadowMesh.scale.set(jumpFactor, jumpFactor, 1);

    if (isEgg) {
      const wobble = Math.sin(t * 2.8) * 0.04 + (frame.eggWarmth / 100) * Math.sin(t * 9) * 0.045;
      this.bodyPivot.rotation.z = wobble;
      this.bodyPivot.position.y = frame.bounceY;
      this.bodyPivot.scale.set(frame.squashX, frame.squashY, frame.squashX);
      if (this.eggEmblemMat) {
        this.eggEmblemMat.emissiveIntensity =
          0.35 + (frame.eggWarmth / 100) * 0.9 + Math.sin(t * 3.5) * 0.18;
      }
      return;
    }

    const sleeping = frame.mood === 'sleeping';
    const happy = frame.mood === 'ecstatic' || frame.mood === 'happy';

    // Smooth 3D head look tracking toward pointer/touch
    const targetLookX = sleeping ? 0 : frame.lookX;
    const targetLookY = sleeping ? -0.35 : frame.lookY;
    this.smoothLookX += (targetLookX - this.smoothLookX) * Math.min(1, frame.dt * 6.5);
    this.smoothLookY += (targetLookY - this.smoothLookY) * Math.min(1, frame.dt * 6.5);

    // Breathing & idle bounce
    const breathSpeed = sleeping ? 1.35 : 2.3;
    const breathAmp = sleeping ? 0.032 : 0.024;
    const breath = Math.sin(t * breathSpeed) * breathAmp;

    this.bodyPivot.position.y =
      frame.bounceY + (sleeping ? -0.06 : Math.abs(Math.sin(t * 1.4)) * 0.02);
    this.bodyPivot.scale.set(
      frame.squashX * (1 + breath * 0.7),
      frame.squashY * (1 - breath * 0.5),
      frame.squashX * (1 + breath * 0.7)
    );
    this.bodyPivot.rotation.y = frame.spinBoost;

    // Articulated head motion + eating chomp nod
    const eatNod = frame.eatingPhase > 0 ? Math.sin(frame.eatingPhase * Math.PI * 6) * 0.16 : 0;
    this.headGroup.rotation.y = this.smoothLookX * 0.42 + Math.sin(t * 0.9) * 0.04;
    this.headGroup.rotation.x = -this.smoothLookY * 0.24 + (sleeping ? 0.24 : 0) + eatNod;
    this.headGroup.rotation.z =
      -this.smoothLookX * 0.09 + Math.sin(t * 1.2) * (happy ? 0.05 : 0.02);

    // Natural eye blink state machine
    if (sleeping) {
      this.leftEye.visible = false;
      this.rightEye.visible = false;
      this.sleepLids.visible = true;
    } else {
      this.leftEye.visible = true;
      this.rightEye.visible = true;
      this.sleepLids.visible = false;

      this.blinkTimer -= frame.dt;
      if (this.blinkTimer <= 0) {
        this.blinkDuration = 0.13;
        this.blinkTimer = 3.0 + Math.random() * 2.8;
      }
      if (this.blinkDuration > 0) {
        this.blinkDuration = Math.max(0, this.blinkDuration - frame.dt);
        const blinkCurve = Math.sin((this.blinkDuration / 0.13) * Math.PI);
        const sy = Math.max(0.08, 1 - blinkCurve * 0.92);
        this.leftEye.scale.y = sy;
        this.rightEye.scale.y = sy;
      } else {
        this.leftEye.scale.y = 1;
        this.rightEye.scale.y = 1;
      }
    }

    // Independent organic ear twitches & sprout sway
    const earTwitch = Math.pow(Math.max(0, Math.sin(t * 2.4)), 14) * 0.14;
    this.leftEar.rotation.z = 0.32 + earTwitch + (sleeping ? 0.15 : 0);
    this.rightEar.rotation.z = -0.32 - earTwitch * 0.6 - (sleeping ? 0.15 : 0);
    this.sproutGroup.rotation.z = Math.sin(t * 3.1) * 0.12;

    // Fluffy tail wagging speed reacts to mood & playdate!
    const wagSpeed = sleeping ? 0.9 : happy || frame.isPlaydate ? 6.2 : 3.2;
    const wagAmp = sleeping ? 0.08 : happy || frame.isPlaydate ? 0.28 : 0.14;
    this.tailGroup.rotation.y = Math.sin(t * wagSpeed) * wagAmp;

    // Arm animation (waves during greeting/playdate, raises right paw to hold 3D umbrella in rain!)
    const wave =
      frame.waveBoost > 0 || frame.isPlaydate
        ? Math.sin(t * 8.5) * 0.45 * Math.max(frame.waveBoost, frame.isPlaydate ? 0.45 : 0)
        : Math.sin(t * 2.1) * 0.08;
    this.leftArm.rotation.z = 0.2 + wave;
    if (frame.isRaining && !sleeping) {
      this.rightArm.rotation.z = -0.85;
      this.rightArm.rotation.x = -0.55;
    } else {
      this.rightArm.rotation.z = -0.2 - wave * 0.6;
      this.rightArm.rotation.x = 0;
    }

    // Sync active 3D accessories
    const activeAcc: AccessoryId = frame.isFocusing ? 'headphones' : frame.accessory;
    for (const [id, group] of Object.entries(this.accessoryGroups) as Array<
      [AccessoryId, THREE.Group]
    >) {
      group.visible = id === activeAcc;
    }
    if (this.accessoryGroups.halo?.visible) {
      this.accessoryGroups.halo.position.y =
        (this.currentSpecies === 'sproutling' ? 0.8 : 0.86) + Math.sin(t * 2.8) * 0.04;
      this.accessoryGroups.halo.rotation.y = t * 0.9;
    }

    // Sync 3D Red Rain Umbrella
    this.umbrellaGroup.visible = frame.isRaining && !sleeping;
    if (this.umbrellaGroup.visible) {
      this.umbrellaGroup.rotation.z = Math.sin(t * 1.8) * 0.04;
    }
  }
}
