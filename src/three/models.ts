import {
  BoxGeometry, CapsuleGeometry, CylinderGeometry, DoubleSide, Group, InstancedMesh,
  Material, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial,
  Object3D, PlaneGeometry, PointLight, SpotLight, SphereGeometry, TorusGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { MetroPattern } from '../types';
import {
  createBrushedMetalTexture, createConcreteTexture, createFabricTexture, createFloorTexture,
  createJourneyDisplay, createPosterTexture, createRouteMapTexture, createSignTexture,
  createSpeedDisplay, createTileTexture, type JourneyDisplay, type SpeedDisplay,
} from './textures';

function standard(color: string, roughness = 0.5, metalness = 0.05): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness, metalness });
}

function box(width: number, height: number, depth: number, material: Material, x = 0, y = 0, z = 0): Mesh {
  const mesh = new Mesh(new BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function rounded(width: number, height: number, depth: number, radius: number, material: Material, x = 0, y = 0, z = 0): Mesh {
  const mesh = new Mesh(new RoundedBoxGeometry(width, height, depth, 4, radius), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function cylinder(radius: number, height: number, material: Material, x = 0, y = 0, z = 0, segments = 20): Mesh {
  const mesh = new Mesh(new CylinderGeometry(radius, radius, height, segments), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function panel(texture: ReturnType<typeof createSignTexture>, width: number, height: number): Mesh {
  const material = new MeshBasicMaterial({ map: texture, toneMapped: false });
  return new Mesh(new PlaneGeometry(width, height), material);
}

function glassMaterial(opacity = 0.72): MeshPhysicalMaterial {
  return new MeshPhysicalMaterial({
    color: '#8ea9b8', roughness: 0.08, metalness: 0.15, transparent: true,
    opacity, transmission: 0.12, thickness: 0.08, envMapIntensity: 1.4, side: DoubleSide,
  });
}

export function createTrack(): Group {
  const group = new Group();
  const ballast = standard('#25292c', 0.98);
  const rail = standard('#8d979d', 0.24, 0.88);
  const concrete = standard('#55585a', 0.92);
  group.add(box(4.2, 0.18, 400, ballast, 0, -0.16, 0));
  group.add(box(0.09, 0.15, 400, rail, -0.76, 0.02, 0));
  group.add(box(0.09, 0.15, 400, rail, 0.76, 0.02, 0));
  const sleepers = new InstancedMesh(new BoxGeometry(2.55, 0.13, 0.25), concrete, 240);
  const dummy = new Object3D();
  for (let index = 0; index < 240; index += 1) {
    dummy.position.set(0, -0.06, (index - 120) * 1.5);
    dummy.updateMatrix();
    sleepers.setMatrixAt(index, dummy.matrix);
  }
  sleepers.receiveShadow = true;
  group.add(sleepers);
  group.userData.sleepers = sleepers;
  return group;
}

export function createExteriorTrain(pattern: MetroPattern): Group {
  const group = new Group();
  const wheels: Mesh[] = [];
  const body = new MeshStandardMaterial({ map: createBrushedMetalTexture(), color: '#d9dddf', metalness: 0.72, roughness: 0.28 });
  const roof = standard('#767f85', 0.38, 0.65);
  const dark = standard('#11181d', 0.5, 0.45);
  const rubber = standard('#111315', 0.95);
  const glass = glassMaterial(0.88);
  const stripe = new MeshStandardMaterial({ color: pattern.color, roughness: 0.32, metalness: 0.25, emissive: pattern.color, emissiveIntensity: 0.08 });
  const light = new MeshStandardMaterial({ color: '#fff4d6', emissive: '#fff1c7', emissiveIntensity: 5, roughness: 0.2 });
  const redLight = new MeshStandardMaterial({ color: '#8b1e2d', emissive: '#ff2038', emissiveIntensity: 3 });

  for (let carIndex = 0; carIndex < 5; carIndex += 1) {
    const car = new Group();
    car.position.z = (carIndex - 2) * 10.35;
    car.add(rounded(2.8, 2.75, 9.75, 0.28, body, 0, 2.05, 0));
    car.add(rounded(2.62, 0.32, 9.35, 0.14, roof, 0, 3.48, 0));
    car.add(box(2.35, 0.38, 8.8, dark, 0, 0.62, 0));
    for (const side of [-1, 1]) {
      car.add(box(0.045, 0.17, 9.25, stripe, side * 1.415, 1.55, 0));
      for (const z of [-1.75, 0, 1.75]) {
        car.add(box(0.045, 0.88, 1.42, glass, side * 1.43, 2.52, z));
        car.add(box(0.055, 0.95, 0.055, dark, side * 1.45, 2.52, z - 0.74));
        car.add(box(0.055, 0.95, 0.055, dark, side * 1.45, 2.52, z + 0.74));
      }
      for (const z of [-3.75, 3.75]) {
        car.add(box(0.055, 2.05, 0.92, body, side * 1.44, 1.95, z));
        car.add(box(0.065, 0.82, 0.68, glass, side * 1.47, 2.48, z));
        car.add(box(0.07, 1.85, 0.035, dark, side * 1.48, 1.9, z));
      }
    }
    for (const bogieZ of [-3.15, 3.15]) {
      car.add(box(2.15, 0.28, 1.65, dark, 0, 0.55, bogieZ));
      for (const side of [-1, 1]) {
        for (const offset of [-0.52, 0.52]) {
          const wheel = cylinder(0.43, 0.17, rubber, side * 1.06, 0.42, bogieZ + offset, 24);
          wheel.rotation.z = Math.PI / 2;
          car.add(wheel);
          wheels.push(wheel);
        }
      }
    }
    if (carIndex === 0 || carIndex === 4) {
      const front = carIndex === 0 ? -1 : 1;
      car.add(box(2.25, 0.98, 0.055, glass, 0, 2.52, front * 4.89));
      car.add(box(2.35, 0.12, 0.08, dark, 0, 1.98, front * 4.91));
      for (const side of [-1, 1]) {
        const lamp = cylinder(0.13, 0.07, carIndex === 0 ? light : redLight, side * 0.88, 1.35, front * 4.93, 20);
        lamp.rotation.x = Math.PI / 2;
        car.add(lamp);
      }
      const sign = panel(createSignTexture(pattern.headsign, `Ligne ${pattern.line}`, pattern.line, pattern.color, pattern.textColor), 1.85, 0.46);
      sign.position.set(0, 3.18, front * 4.94);
      if (front < 0) sign.rotation.y = Math.PI;
      car.add(sign);
    }
    group.add(car);
    if (carIndex < 4) {
      group.add(box(2.25, 2.25, 0.62, rubber, 0, 2.0, car.position.z + 5.17));
    }
  }

  for (const side of [-1, 1]) {
    const spotlight = new SpotLight('#fff2d5', 180, 95, 0.28, 0.65, 1.4);
    spotlight.position.set(side * 0.82, 1.35, -25.8);
    spotlight.target.position.set(side * 0.82, 0.4, -75);
    group.add(spotlight, spotlight.target);
  }
  group.userData.wheels = wheels;
  return group;
}

export function createTunnelEnvironment(withArchitecture = true): Group {
  const group = new Group();
  const concrete = new MeshStandardMaterial({ map: createConcreteTexture(), color: '#777d80', roughness: 0.96 });
  const dark = standard('#15191c', 0.9);
  const cable = standard('#101214', 0.75, 0.25);
  const lampMaterial = new MeshStandardMaterial({ color: '#ffe8bc', emissive: '#ffd38a', emissiveIntensity: 4 });
  if (withArchitecture) {
    group.add(box(0.35, 4.4, 400, concrete, -3.1, 2, 0));
    group.add(box(0.35, 4.4, 400, concrete, 3.1, 2, 0));
    group.add(box(6.5, 0.25, 400, dark, 0, 4.25, 0));
  }
  for (const side of [-1, 1]) {
    group.add(cylinder(0.045, 400, cable, side * 2.88, 0.85, 0, 10).rotateX(Math.PI / 2));
    group.add(cylinder(0.035, 400, cable, side * 2.88, 1.05, 0, 10).rotateX(Math.PI / 2));
  }
  const lights = new Group();
  for (let index = -16; index <= 16; index += 1) {
    const z = index * 12;
    for (const side of [-1, 1]) lights.add(box(0.18, 0.12, 1.8, lampMaterial, side * 2.82, 3.25, z));
    if (index % 4 === 0) {
      const light = new PointLight('#ffd7a0', 18, 18, 1.7);
      light.position.set(0, 3.4, z);
      lights.add(light);
    }
  }
  group.add(lights);
  group.userData.lights = lights;
  return group;
}

export function createStationEnvironment(stationName: string, pattern: MetroPattern, withTrack = true, withArchitecture = true): Group {
  const group = new Group();
  const tile = new MeshStandardMaterial({ map: createTileTexture(), color: '#e2e0d7', roughness: 0.38, metalness: 0.04 });
  const floor = new MeshStandardMaterial({ map: createFloorTexture(), color: '#a5a6a2', roughness: 0.82 });
  const concrete = standard('#8d8f8c', 0.86);
  const dark = standard('#1d2428', 0.55, 0.35);
  const steel = standard('#aab4b8', 0.25, 0.82);
  const wood = standard('#6f4b32', 0.62);
  const yellow = new MeshStandardMaterial({ color: '#f5c443', emissive: '#c58b00', emissiveIntensity: 0.18, roughness: 0.55 });
  const lamp = new MeshStandardMaterial({ color: '#fff7e8', emissive: '#fff1d6', emissiveIntensity: 4 });
  if (withTrack) group.add(createTrack());
  for (const side of [-1, 1]) {
    group.add(box(4.6, 0.24, 110, floor, side * 3.95, -0.02, 0));
    group.add(box(0.2, 0.035, 110, yellow, side * 1.72, 0.12, 0));
    if (withArchitecture) {
      group.add(box(0.28, 4.5, 110, tile, side * 6.3, 2.2, 0));
      group.add(box(0.12, 0.22, 110, dark, side * 6.12, 1.05, 0));
    }
    for (const z of [-36, -12, 12, 36]) {
      const sign = panel(createSignTexture(stationName, `Direction ${pattern.headsign}`, pattern.line, pattern.color, pattern.textColor), 6.4, 1.6);
      sign.position.set(side * 6.14, 2.85, z);
      sign.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      sign.userData.isStationSign = true;
      group.add(sign);
    }
    for (const z of [-30, -10, 10, 30]) {
      const bench = new Group();
      bench.position.set(side * 4.75, 0, z);
      bench.add(box(0.75, 0.12, 2.8, wood, 0, 0.62, 0));
      bench.add(box(0.14, 0.85, 2.8, wood, side * 0.32, 1.0, 0));
      for (const legZ of [-1.1, 1.1]) bench.add(box(0.55, 0.55, 0.12, steel, 0, 0.3, legZ));
      group.add(bench);
    }
    for (const z of [-40, -20, 0, 20, 40]) {
      group.add(cylinder(0.18, 4.3, concrete, side * 5.25, 2.15, z, 16));
    }
    const posterA = panel(createPosterTexture('PARIS', 'EN MOUVEMENT', pattern.color, 1), 1.45, 2.15);
    posterA.position.set(side * 6.12, 2.1, -23);
    posterA.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    group.add(posterA);
    const posterB = panel(createPosterTexture('LE MOUVEMENT', 'VOUS APPARTIENT', '#285b78', 2), 1.45, 2.15);
    posterB.position.set(side * 6.12, 2.1, 23);
    posterB.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    group.add(posterB);
  }
  if (withArchitecture) group.add(box(13, 0.22, 110, dark, 0, 4.45, 0));
  for (let index = -5; index <= 5; index += 1) {
    const z = index * 10;
    group.add(box(3.8, 0.08, 1.1, lamp, 0, 4.28, z));
    if (index % 2 === 0) {
      const light = new PointLight('#fff0d8', 32, 24, 1.6);
      light.position.set(0, 3.95, z);
      group.add(light);
    }
  }
  group.userData.setStationName = (name: string) => {
    group.traverse((object) => {
      if (!(object instanceof Mesh) || !object.userData.isStationSign) return;
      const material = object.material as MeshBasicMaterial;
      const previous = material.map;
      material.map = createSignTexture(name, `Direction ${pattern.headsign}`, pattern.line, pattern.color, pattern.textColor);
      material.needsUpdate = true;
      previous?.dispose();
    });
  };
  return group;
}

function createSeat(pattern: MetroPattern, side: number, z: number): Group {
  const group = new Group();
  const fabric = new MeshStandardMaterial({ map: createFabricTexture(pattern.color), color: '#b7bdc2', roughness: 0.88 });
  const steel = standard('#9aa5aa', 0.24, 0.85);
  group.add(box(0.72, 0.16, 1.65, fabric, side * 1.03, 0.58, z));
  const back = box(0.18, 0.82, 1.65, fabric, side * 1.34, 1.0, z);
  back.rotation.z = side * -0.12;
  group.add(back);
  group.add(box(0.55, 0.45, 0.12, steel, side * 1.03, 0.3, z - 0.55));
  group.add(box(0.55, 0.45, 0.12, steel, side * 1.03, 0.3, z + 0.55));
  return group;
}

export function createPassenger(index: number, seated = false): Group {
  const group = new Group();
  const clothes = ['#253b53', '#5b3b46', '#31473d', '#5a5142', '#37313f', '#685c4c'][index % 6];
  const skin = ['#c98f70', '#8b5b43', '#e0b298', '#6b4232'][index % 4];
  const fabric = standard(clothes, 0.92);
  const skinMaterial = standard(skin, 0.78);
  const trousers = standard('#20252b', 0.9);
  const body = new Mesh(new CapsuleGeometry(0.21, 0.52, 5, 10), fabric);
  body.position.y = seated ? 1.0 : 1.12;
  body.castShadow = true;
  group.add(body);
  const head = new Mesh(new SphereGeometry(0.145, 18, 14), skinMaterial);
  head.position.y = seated ? 1.48 : 1.65;
  head.castShadow = true;
  group.add(head);
  const hair = new Mesh(new SphereGeometry(0.148, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), standard('#2b211d', 0.95));
  hair.position.y = head.position.y + 0.035;
  group.add(hair);
  for (const side of [-1, 1]) {
    const leg = cylinder(0.072, seated ? 0.62 : 0.78, trousers, side * 0.11, seated ? 0.55 : 0.43, seated ? -0.2 : 0, 12);
    if (seated) leg.rotation.x = Math.PI / 2.8;
    group.add(leg);
    const arm = cylinder(0.052, 0.58, fabric, side * 0.27, seated ? 1.0 : 1.12, 0, 10);
    arm.rotation.z = side * 0.13;
    group.add(arm);
  }
  return group;
}

export function createTrainInterior(pattern: MetroPattern): Group {
  const group = new Group();
  const floor = new MeshStandardMaterial({ map: createFloorTexture(), color: '#b0b3b4', roughness: 0.88 });
  const wall = standard('#d7d8d2', 0.42, 0.18);
  const ceiling = standard('#c6cdcf', 0.32, 0.55);
  const dark = standard('#20282d', 0.42, 0.55);
  const steel = standard('#c3ced2', 0.2, 0.92);
  const glass = glassMaterial(0.2);
  const lamp = new MeshStandardMaterial({ color: '#fff9e9', emissive: '#fff3d8', emissiveIntensity: 3.5 });
  const doors: Array<{ mesh: Group; closedZ: number; openZ: number }> = [];
  group.add(box(3.15, 0.16, 18.2, floor, 0, 0, 0));
  group.add(box(3.15, 0.14, 18.2, ceiling, 0, 2.72, 0));
  for (const side of [-1, 1]) {
    group.add(box(0.12, 1.0, 18.2, wall, side * 1.55, 0.55, 0));
    group.add(box(0.12, 0.42, 18.2, wall, side * 1.55, 2.48, 0));
    group.add(box(0.035, 1.35, 17.8, glass, side * 1.57, 1.72, 0));
    group.add(box(0.08, 0.09, 18.1, dark, side * 1.5, 1.05, 0));
    group.add(box(0.08, 0.09, 18.1, dark, side * 1.5, 2.25, 0));
    for (const z of [-9, -6, -3, 0, 3, 6, 9]) group.add(box(0.15, 2.65, 0.14, dark, side * 1.52, 1.35, z));
    for (const doorCenter of [-4.5, 4.5]) {
      for (const leaf of [-1, 1]) {
        const door = new Group();
        const closedZ = doorCenter + leaf * 0.53;
        door.position.set(side * 1.48, 0, closedZ);
        door.add(box(0.09, 2.25, 1.02, wall, 0, 1.25, 0));
        door.add(box(0.1, 0.92, 0.74, glass, 0, 1.72, 0));
        door.add(box(0.11, 0.06, 0.12, steel, -side * 0.02, 1.25, -leaf * 0.32));
        group.add(door);
        doors.push({ mesh: door, closedZ, openZ: closedZ + leaf * 0.92 });
      }
    }
    for (const z of [-7.2, -1.8, 1.4, 7.1]) group.add(createSeat(pattern, side, z));
    for (const z of [-6.2, 0, 6.2]) group.add(cylinder(0.028, 2.65, steel, side * 0.78, 1.35, z, 12));
    const horizontal = cylinder(0.026, 17.4, steel, side * 0.78, 2.28, 0, 12);
    horizontal.rotation.x = Math.PI / 2;
    group.add(horizontal);
    for (let index = -6; index <= 6; index += 1) {
      const z = index * 1.25;
      group.add(box(0.025, 0.28, 0.025, dark, side * 0.78, 2.12, z));
      const handle = new Mesh(new TorusGeometry(0.09, 0.014, 8, 18), steel);
      handle.position.set(side * 0.78, 1.93, z);
      group.add(handle);
    }
    for (const z of [-6, 0, 6]) group.add(box(0.22, 0.055, 4.8, lamp, side * 0.72, 2.62, z));
  }
  for (const end of [-1, 1]) {
    const z = end * 9.05;
    group.add(box(0.82, 2.7, 0.14, wall, -1.16, 1.35, z));
    group.add(box(0.82, 2.7, 0.14, wall, 1.16, 1.35, z));
    group.add(box(1.5, 0.42, 0.14, wall, 0, 0.22, z));
    group.add(box(1.5, 0.48, 0.14, wall, 0, 2.47, z));
    group.add(box(1.45, 1.75, 0.035, glass, 0, 1.42, z - end * 0.08));
    group.add(box(0.07, 2.1, 0.18, dark, -0.74, 1.3, z));
    group.add(box(0.07, 2.1, 0.18, dark, 0.74, 1.3, z));
  }
  for (const z of [-6, 0, 6]) {
    const light = new PointLight('#fff1dc', 16, 8, 1.6);
    light.position.set(0, 2.45, z);
    group.add(light);
  }
  const routeMap = panel(createRouteMapTexture(pattern), 6.8, 0.85);
  routeMap.position.set(-1.47, 1.75, 0.2);
  routeMap.rotation.y = Math.PI / 2;
  group.add(routeMap);
  for (const [index, z] of [-2.2, 2.4].entries()) {
    const poster = panel(createPosterTexture(index ? 'ENSEMBLE' : 'PARIS', index ? 'AUTREMENT' : 'À VÉLO', index ? '#6b3c90' : '#d14b36', index), 1.15, 1.72);
    poster.position.set(1.47, 1.72, z);
    poster.rotation.y = -Math.PI / 2;
    group.add(poster);
  }
  const journey = createJourneyDisplay(pattern);
  const display = panel(journey.texture, 2.55, 0.64);
  display.position.set(0, 2.28, -8.94);
  group.add(display);
  group.userData.journeyDisplay = journey as JourneyDisplay;
  group.userData.doors = doors;
  const passengers: Group[] = [];
  const passengerPlacements: Array<[number, number, number, boolean, number]> = [
    [-1.0, 0.05, -7.2, true, Math.PI / 2], [1.0, 0.05, -1.8, true, -Math.PI / 2],
    [-0.65, 0, 2.8, false, 0.2], [0.62, 0, 8.2, false, -0.25], [1.0, 0.05, 7.1, true, -Math.PI / 2],
  ];
  passengerPlacements.forEach(([x, y, z, seated, rotation], index) => {
    const passenger = createPassenger(index, seated);
    passenger.position.set(x, y, z);
    passenger.rotation.y = rotation;
    passenger.userData.baseY = y;
    group.add(passenger);
    passengers.push(passenger);
  });
  group.userData.passengers = passengers;
  return group;
}

export function createDriverCab(pattern: MetroPattern): Group {
  const group = new Group();
  const dark = standard('#171e24', 0.48, 0.35);
  const dashboard = standard('#242d34', 0.62, 0.18);
  const wall = standard('#c8cdcb', 0.5, 0.15);
  const steel = standard('#9ca9af', 0.24, 0.82);
  const glass = glassMaterial(0.16);
  const red = new MeshStandardMaterial({ color: '#7d1f2d', emissive: '#ff3148', emissiveIntensity: 1.8 });
  const green = new MeshStandardMaterial({ color: '#276347', emissive: '#45dc92', emissiveIntensity: 1.4 });
  group.add(box(3.2, 0.15, 6.2, dark, 0, 0, 0));
  group.add(box(3.2, 0.14, 6.2, wall, 0, 2.8, 0));
  for (const side of [-1, 1]) {
    group.add(box(0.14, 1.0, 6.2, wall, side * 1.6, 0.5, 0));
    group.add(box(0.14, 0.42, 6.2, wall, side * 1.6, 2.58, 0));
    group.add(box(0.035, 1.55, 5.8, glass, side * 1.61, 1.72, 0));
    group.add(box(0.16, 2.8, 0.16, dark, side * 1.52, 1.4, -3));
  }
  group.add(box(3.2, 2.8, 0.15, wall, 0, 1.4, 3.05));
  group.add(box(2.95, 0.82, 1.05, dashboard, 0, 0.82, -1.7));
  const top = box(2.95, 0.16, 1.15, dashboard, 0, 1.28, -1.55);
  top.rotation.x = -0.12;
  group.add(top);
  group.add(box(2.95, 1.55, 0.035, glass, 0, 1.92, -3.02));
  group.add(box(3.1, 0.13, 0.18, dark, 0, 1.12, -3));
  group.add(box(3.1, 0.13, 0.18, dark, 0, 2.72, -3));
  for (const side of [-1, 1]) {
    const wiper = box(1.15, 0.025, 0.025, dark, side * 0.63, 1.28, -2.96);
    wiper.rotation.z = side * 0.28;
    group.add(wiper);
  }
  const speedDisplay = createSpeedDisplay();
  const display = panel(speedDisplay.texture, 1.65, 0.82);
  display.position.set(0.42, 1.55, -1.02);
  display.rotation.x = -0.12;
  group.add(display);
  const lever = new Group();
  lever.position.set(-0.88, 1.32, -1.15);
  lever.add(cylinder(0.18, 0.12, steel, 0, 0, 0, 20));
  const arm = box(0.075, 0.58, 0.075, steel, 0, 0.3, 0);
  lever.add(arm);
  lever.add(rounded(0.18, 0.16, 0.2, 0.05, dark, 0, 0.62, 0));
  lever.rotation.x = -0.35;
  group.add(lever);
  for (let index = 0; index < 5; index += 1) {
    const button = cylinder(0.045, 0.035, index === 0 ? red : index === 1 ? green : steel, -0.55 + index * 0.22, 1.39, -1.45, 14);
    group.add(button);
  }
  const cabLight = new PointLight('#e5efff', 12, 7, 1.5);
  cabLight.position.set(0, 2.55, 0.5);
  group.add(cabLight);
  const consoleLight = new PointLight('#8fc7ff', 3, 2.5, 1.5);
  consoleLight.position.set(0.4, 1.8, -0.8);
  group.add(consoleLight);
  group.userData.speedDisplay = speedDisplay as SpeedDisplay;
  group.userData.lever = lever;
  group.userData.pattern = pattern;
  return group;
}
