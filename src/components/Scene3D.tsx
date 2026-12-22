import { useEffect, useRef, useState } from 'react';
import {
  ACESFilmicToneMapping, Clock, Color, DirectionalLight, FogExp2, Group, HemisphereLight,
  MathUtils, PCFSoftShadowMap, PerspectiveCamera, Scene, SRGBColorSpace, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { PMREMGenerator } from 'three';
import type { MetroPattern, Station, Train, ViewMode } from '../types';
import {
  createDriverCab, createExteriorTrain, createPassenger, createStationEnvironment,
  createTrack, createTrainInterior, createTunnelEnvironment,
} from '../three/models';
import type { JourneyDisplay, SpeedDisplay } from '../three/textures';

interface Scene3DProps {
  mode: Exclude<ViewMode, 'map'>;
  train?: Train;
  pattern?: MetroPattern;
  station?: Station;
  quality: 'high' | 'balanced';
}

type CameraPreset = 'profile' | 'front' | 'aerial';

interface DynamicData {
  train?: Train;
  pattern?: MetroPattern;
  station?: Station;
}

interface TickData extends DynamicData {
  train: Train;
  pattern: MetroPattern;
}

function remainingDistance(data: DynamicData): number {
  if (!data.train || !data.pattern) return 0;
  const stop = data.pattern.stops[Math.min(data.train.nextStopIndex, data.pattern.stops.length - 1)];
  return Math.max(0, stop.distance - data.train.distance);
}

function disposeScene(scene: Scene): void {
  const materials = new Set<import('three').Material>();
  const textures = new Set<import('three').Texture>();
  scene.traverse((object) => {
    if (!(object instanceof Group) && !('geometry' in object)) return;
    const mesh = object as import('three').Mesh;
    mesh.geometry?.dispose();
    const objectMaterials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of objectMaterials) {
      if (!material) continue;
      materials.add(material);
      for (const value of Object.values(material)) {
        if (value && typeof value === 'object' && 'isTexture' in value) textures.add(value as import('three').Texture);
      }
    }
  });
  materials.forEach((material) => material.dispose());
  textures.forEach((texture) => texture.dispose());
}

export function Scene3D({ mode, train, pattern, station, quality }: Scene3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const cameraCommandRef = useRef<((preset: CameraPreset) => void) | null>(null);
  const dynamicRef = useRef<DynamicData>({ train, pattern, station });
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  dynamicRef.current = { train, pattern, station };

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !pattern) return;
    setReady(false);
    setError('');
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      setError('WebGL est indisponible. Activez l’accélération graphique pour explorer les vues 3D.');
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality === 'high' ? 2 : 1.35));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = mode === 'driver' ? 1.0 : mode === 'exterior' ? 1.28 : 1.12;
    renderer.shadowMap.enabled = quality === 'high';
    renderer.shadowMap.type = PCFSoftShadowMap;
    renderer.domElement.className = 'scene-canvas';
    container.appendChild(renderer.domElement);

    const scene = new Scene();
    const background = mode === 'station' ? '#111820' : mode === 'exterior' ? '#101820' : '#070b10';
    scene.background = new Color(background);
    scene.fog = new FogExp2(background, mode === 'exterior' ? 0.005 : 0.012);
    const camera = new PerspectiveCamera(mode === 'exterior' || mode === 'station' ? 48 : 68, container.clientWidth / Math.max(1, container.clientHeight), 0.05, 550);
    camera.rotation.order = 'YXZ';
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.enabled = mode === 'exterior' || mode === 'station';
    controls.minDistance = 8;
    controls.maxDistance = 115;
    controls.maxPolarAngle = Math.PI / 2.05;

    const pmrem = new PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const environmentTarget = pmrem.fromScene(room, 0.04);
    scene.environment = environmentTarget.texture;
    scene.environmentIntensity = mode === 'passenger' || mode === 'driver' ? 0.42 : 0.65;
    room.dispose();
    pmrem.dispose();

    const hemisphere = new HemisphereLight('#d7e6ff', '#24232a', mode === 'exterior' ? 2.1 : mode === 'station' ? 1.65 : 0.48);
    scene.add(hemisphere);
    const sun = new DirectionalLight('#fff1dc', mode === 'exterior' ? 3.8 : mode === 'station' ? 3.2 : 0.65);
    sun.position.set(18, 28, -22);
    sun.castShadow = quality === 'high' && (mode === 'exterior' || mode === 'station');
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -65;
    sun.shadow.camera.right = 65;
    sun.shadow.camera.top = 65;
    sun.shadow.camera.bottom = -65;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 140;
    sun.shadow.bias = -0.00025;
    scene.add(sun);

    let baseCameraPosition = { x: 0, y: 1.65, z: 6.7 };
    let lastStationName = '';
    let displayTimer = 0;
    let doorProgress = 0;
    const updateStation = (environment: Group, name: string) => {
      if (lastStationName === name) return;
      lastStationName = name;
      environment.userData.setStationName?.(name);
    };

    if (mode === 'exterior' && train) {
      camera.position.set(26, 13, -34);
      controls.target.set(0, 1.6, -2);
      const track = createTrack();
      const tunnel = createTunnelEnvironment(false);
      const nextStop = pattern.stops[Math.min(train.nextStopIndex, pattern.stops.length - 1)];
      const stationEnvironment = createStationEnvironment(nextStop.name, pattern, false, false);
      const exterior = createExteriorTrain(pattern);
      scene.add(track, tunnel, stationEnvironment, exterior);
      scene.userData.tick = (_time: number, delta: number, data: TickData) => {
        const remaining = remainingDistance(data);
        const next = data.pattern.stops[Math.min(data.train.nextStopIndex, data.pattern.stops.length - 1)];
        const atStation = data.train.status === 'dwelling' || remaining < 145;
        stationEnvironment.visible = atStation;
        tunnel.visible = !atStation;
        stationEnvironment.position.z = data.train.status === 'dwelling' ? 0 : -Math.min(remaining, 90);
        updateStation(stationEnvironment, next.name);
        (track.userData.sleepers as import('three').Object3D).position.z = data.train.distance % 1.5;
        (tunnel.userData.lights as Group).position.z = data.train.distance % 12;
        for (const wheel of exterior.userData.wheels as import('three').Mesh[]) wheel.rotation.y -= data.train.speed * delta / 0.43;
      };
    } else if (mode === 'passenger' && train) {
      baseCameraPosition = { x: 0, y: 1.64, z: 6.7 };
      camera.position.set(baseCameraPosition.x, baseCameraPosition.y, baseCameraPosition.z);
      const track = createTrack();
      const tunnel = createTunnelEnvironment();
      const nextStop = pattern.stops[Math.min(train.nextStopIndex, pattern.stops.length - 1)];
      const stationEnvironment = createStationEnvironment(nextStop.name, pattern, false);
      const interior = createTrainInterior(pattern);
      scene.add(track, tunnel, stationEnvironment, interior);
      scene.userData.tick = (time: number, delta: number, data: TickData) => {
        const remaining = remainingDistance(data);
        const next = data.pattern.stops[Math.min(data.train.nextStopIndex, data.pattern.stops.length - 1)];
        const atStation = data.train.status === 'dwelling' || remaining < 155;
        stationEnvironment.visible = atStation;
        tunnel.visible = !atStation;
        stationEnvironment.position.z = data.train.status === 'dwelling' ? 0 : -Math.min(remaining, 110);
        updateStation(stationEnvironment, next.name);
        (track.userData.sleepers as import('three').Object3D).position.z = data.train.distance % 1.5;
        (tunnel.userData.lights as Group).position.z = data.train.distance % 12;
        doorProgress = MathUtils.damp(doorProgress, data.train.doorsOpen ? 1 : 0, 5.5, delta);
        for (const door of interior.userData.doors as Array<{ mesh: Group; closedZ: number; openZ: number }>) {
          door.mesh.position.z = MathUtils.lerp(door.closedZ, door.openZ, doorProgress);
        }
        const journey = interior.userData.journeyDisplay as JourneyDisplay;
        displayTimer += delta;
        if (displayTimer > 0.2) {
          displayTimer = 0;
          journey.update(next.name, data.pattern.headsign, data.train.doorsOpen);
        }
        (interior.userData.passengers as Group[]).forEach((passenger, index) => {
          passenger.rotation.z = Math.sin(time * 2.2 + index * 1.7) * 0.008 * Math.min(1, data.train.speed / 8);
          passenger.position.y = (passenger.userData.baseY as number) + Math.sin(time * 5 + index) * 0.002 * Math.min(1, data.train.speed / 8);
        });
      };
    } else if (mode === 'driver' && train) {
      baseCameraPosition = { x: 0, y: 1.67, z: 2.35 };
      camera.position.set(baseCameraPosition.x, baseCameraPosition.y, baseCameraPosition.z);
      const track = createTrack();
      const tunnel = createTunnelEnvironment();
      const nextStop = pattern.stops[Math.min(train.nextStopIndex, pattern.stops.length - 1)];
      const stationEnvironment = createStationEnvironment(nextStop.name, pattern, false);
      const cab = createDriverCab(pattern);
      scene.add(track, tunnel, stationEnvironment, cab);
      scene.userData.tick = (_time: number, delta: number, data: TickData) => {
        const remaining = remainingDistance(data);
        const next = data.pattern.stops[Math.min(data.train.nextStopIndex, data.pattern.stops.length - 1)];
        const atStation = data.train.status === 'dwelling' || data.train.status === 'terminated' || remaining < 185;
        stationEnvironment.visible = atStation;
        tunnel.visible = !atStation;
        stationEnvironment.position.z = -Math.min(remaining, 135);
        updateStation(stationEnvironment, next.name);
        (track.userData.sleepers as import('three').Object3D).position.z = data.train.distance % 1.5;
        (tunnel.userData.lights as Group).position.z = data.train.distance % 12;
        const lever = cab.userData.lever as Group;
        lever.rotation.x = MathUtils.damp(lever.rotation.x, -0.35 - data.train.throttle * 0.62 + data.train.brake * 0.42, 7, delta);
        displayTimer += delta;
        if (displayTimer > 0.12) {
          displayTimer = 0;
          (cab.userData.speedDisplay as SpeedDisplay).update(data.train.speed * 3.6, next.name, data.train.throttle, data.train.brake, data.train.doorsOpen);
        }
      };
    } else if (mode === 'station') {
      camera.position.set(4.8, 3.4, 15);
      controls.target.set(0, 1.4, 0);
      const stationName = station?.name ?? pattern.stops[0].name;
      const stationEnvironment = createStationEnvironment(stationName, pattern, true);
      const exterior = createExteriorTrain(pattern);
      scene.add(stationEnvironment, exterior);
      for (let index = 0; index < 9; index += 1) {
        const passenger = createPassenger(index + 2, index % 3 === 0);
        const side = index % 2 ? -1 : 1;
        passenger.position.set(side * (3.6 + (index % 3) * 0.55), 0.12, -12 + index * 3.1);
        passenger.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        stationEnvironment.add(passenger);
      }
      scene.userData.tick = () => updateStation(stationEnvironment, stationName);
    }

    if (mode === 'exterior' || mode === 'station') {
      cameraCommandRef.current = (preset) => {
        if (mode === 'exterior') {
          if (preset === 'front') {
            camera.position.set(0, 4.2, -42);
            controls.target.set(0, 1.8, -10);
          } else if (preset === 'aerial') {
            camera.position.set(28, 24, -24);
            controls.target.set(0, 0.8, -4);
          } else {
            camera.position.set(26, 13, -34);
            controls.target.set(0, 1.6, -2);
          }
        } else if (preset === 'front') {
          camera.position.set(0, 2.8, -32);
          controls.target.set(0, 1.6, 0);
        } else if (preset === 'aerial') {
          camera.position.set(4.8, 3.9, 24);
          controls.target.set(0, 1, 0);
        } else {
          camera.position.set(4.8, 3.4, 15);
          controls.target.set(0, 1.4, 0);
        }
        controls.update();
      };
    }

    let dragging = false;
    let previousX = 0;
    let previousY = 0;
    let yaw = 0;
    let pitch = 0;
    const pointerDown = (event: PointerEvent) => {
      if (controls.enabled) return;
      dragging = true;
      previousX = event.clientX;
      previousY = event.clientY;
      renderer.domElement.setPointerCapture(event.pointerId);
      renderer.domElement.style.cursor = 'grabbing';
    };
    const pointerMove = (event: PointerEvent) => {
      if (!dragging) return;
      yaw -= (event.clientX - previousX) * 0.0032;
      pitch -= (event.clientY - previousY) * 0.0028;
      pitch = MathUtils.clamp(pitch, -0.85, 0.85);
      previousX = event.clientX;
      previousY = event.clientY;
    };
    const pointerUp = () => {
      dragging = false;
      renderer.domElement.style.cursor = controls.enabled ? '' : 'grab';
    };
    renderer.domElement.addEventListener('pointerdown', pointerDown);
    renderer.domElement.addEventListener('pointermove', pointerMove);
    renderer.domElement.addEventListener('pointerup', pointerUp);
    renderer.domElement.addEventListener('pointercancel', pointerUp);
    if (!controls.enabled) renderer.domElement.style.cursor = 'grab';

    const resize = () => {
      const width = container.clientWidth;
      const height = Math.max(1, container.clientHeight);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    const clock = new Clock();
    let animationFrame = 0;
    let elapsed = 0;
    let firstFrame = true;
    const animate = () => {
      const delta = Math.min(clock.getDelta(), 0.05);
      elapsed += delta;
      const data = dynamicRef.current;
      if (data.train && data.pattern) scene.userData.tick?.(elapsed, delta, data as TickData);
      else scene.userData.tick?.(elapsed, delta, data as TickData);
      if (controls.enabled) {
        controls.update();
      } else {
        const speedFactor = Math.min(1, (data.train?.speed ?? 0) / 10);
        camera.position.x = baseCameraPosition.x + Math.sin(elapsed * 5.2) * 0.006 * speedFactor;
        camera.position.y = baseCameraPosition.y + Math.sin(elapsed * 7.1) * 0.004 * speedFactor;
        camera.position.z = baseCameraPosition.z;
        camera.rotation.set(pitch, yaw, Math.sin(elapsed * 3.7) * 0.0025 * speedFactor);
      }
      renderer.render(scene, camera);
      if (firstFrame) {
        firstFrame = false;
        setReady(true);
      }
      animationFrame = requestAnimationFrame(animate);
    };
    animate();

    return () => {
      cameraCommandRef.current = null;
      cancelAnimationFrame(animationFrame);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', pointerDown);
      renderer.domElement.removeEventListener('pointermove', pointerMove);
      renderer.domElement.removeEventListener('pointerup', pointerUp);
      renderer.domElement.removeEventListener('pointercancel', pointerUp);
      disposeScene(scene);
      environmentTarget.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [mode, train?.id, pattern?.id, station?.key, quality]);

  return (
    <div className="scene-3d">
      <div ref={containerRef} className="scene-container" />
      {!ready && !error && <div className="scene-loading"><span className="loading-spinner" /><strong>Construction de la scène 3D</strong><small>Matériaux, éclairage et environnement</small></div>}
      {error && <div className="scene-loading"><strong>Vue 3D indisponible</strong><small>{error}</small></div>}
      {(mode === 'exterior' || mode === 'station') && (
        <div className="camera-presets glass-panel"><span>CAMÉRA</span><button onClick={() => cameraCommandRef.current?.('profile')}>Profil</button><button onClick={() => cameraCommandRef.current?.('front')}>Face</button><button onClick={() => cameraCommandRef.current?.('aerial')}>Plongée</button></div>
      )}
      <div className="scene-vignette" />
    </div>
  );
}
