import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import type { MetroPattern } from '../types';

function canvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  const context = element.getContext('2d');
  if (!context) throw new Error('Canvas 2D indisponible');
  return [element, context];
}

function texture(element: HTMLCanvasElement, repeat = false): CanvasTexture {
  const result = new CanvasTexture(element);
  result.colorSpace = SRGBColorSpace;
  result.anisotropy = 8;
  if (repeat) {
    result.wrapS = RepeatWrapping;
    result.wrapT = RepeatWrapping;
  }
  return result;
}

function roundedRect(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number): void {
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
}

export function createTileTexture(base = '#d9d7ce', accent = '#b7b5ac'): CanvasTexture {
  const [element, context] = canvas(512, 512);
  context.fillStyle = '#77776f';
  context.fillRect(0, 0, 512, 512);
  const width = 64;
  const height = 32;
  for (let row = 0; row < 16; row += 1) {
    for (let column = -1; column < 9; column += 1) {
      const offset = row % 2 ? width / 2 : 0;
      const x = column * width + offset;
      const y = row * height;
      const variation = ((row * 17 + column * 31) % 9) - 4;
      context.fillStyle = variation > 0 ? base : accent;
      context.globalAlpha = 0.92 + Math.abs(variation) * 0.01;
      context.fillRect(x + 1, y + 1, width - 2, height - 2);
      const gradient = context.createLinearGradient(x, y, x, y + height);
      gradient.addColorStop(0, 'rgba(255,255,255,0.18)');
      gradient.addColorStop(1, 'rgba(0,0,0,0.08)');
      context.fillStyle = gradient;
      context.fillRect(x + 2, y + 2, width - 4, height - 4);
    }
  }
  context.globalAlpha = 1;
  const result = texture(element, true);
  result.repeat.set(5, 2);
  return result;
}

export function createConcreteTexture(): CanvasTexture {
  const [element, context] = canvas(256, 256);
  context.fillStyle = '#34383b';
  context.fillRect(0, 0, 256, 256);
  for (let index = 0; index < 4500; index += 1) {
    const value = 35 + (index * 37 % 45);
    context.fillStyle = `rgba(${value},${value + 2},${value + 3},0.24)`;
    context.fillRect((index * 73) % 256, (index * 151) % 256, 1 + index % 2, 1 + index % 3);
  }
  for (let index = 0; index < 8; index += 1) {
    context.strokeStyle = 'rgba(10,12,13,0.18)';
    context.beginPath();
    context.moveTo(index * 37, 0);
    context.lineTo(index * 37 + 21, 256);
    context.stroke();
  }
  const result = texture(element, true);
  result.repeat.set(4, 12);
  return result;
}

export function createBrushedMetalTexture(): CanvasTexture {
  const [element, context] = canvas(256, 256);
  const gradient = context.createLinearGradient(0, 0, 256, 0);
  gradient.addColorStop(0, '#8f969c');
  gradient.addColorStop(0.25, '#d7dcdf');
  gradient.addColorStop(0.5, '#aab1b6');
  gradient.addColorStop(0.75, '#e2e5e7');
  gradient.addColorStop(1, '#929aa0');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 256, 256);
  for (let index = 0; index < 700; index += 1) {
    const alpha = 0.025 + (index % 5) * 0.008;
    context.strokeStyle = index % 2 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
    context.beginPath();
    const y = index * 17 % 256;
    context.moveTo(0, y);
    context.lineTo(256, y + (index % 3) - 1);
    context.stroke();
  }
  const result = texture(element, true);
  result.repeat.set(2, 2);
  return result;
}

export function createFloorTexture(): CanvasTexture {
  const [element, context] = canvas(256, 256);
  context.fillStyle = '#24282b';
  context.fillRect(0, 0, 256, 256);
  for (let index = 0; index < 2500; index += 1) {
    const value = 45 + index * 13 % 35;
    context.fillStyle = `rgba(${value},${value},${value},0.35)`;
    context.fillRect(index * 47 % 256, index * 89 % 256, 1, 1);
  }
  context.strokeStyle = 'rgba(0,0,0,0.32)';
  for (let index = 0; index <= 256; index += 32) {
    context.beginPath(); context.moveTo(index, 0); context.lineTo(index, 256); context.stroke();
    context.beginPath(); context.moveTo(0, index); context.lineTo(256, index); context.stroke();
  }
  const result = texture(element, true);
  result.repeat.set(3, 12);
  return result;
}

export function createFabricTexture(color: string): CanvasTexture {
  const [element, context] = canvas(128, 128);
  context.fillStyle = color;
  context.fillRect(0, 0, 128, 128);
  for (let index = 0; index < 128; index += 3) {
    context.strokeStyle = index % 2 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.08)';
    context.beginPath(); context.moveTo(index, 0); context.lineTo(index, 128); context.stroke();
    context.beginPath(); context.moveTo(0, index); context.lineTo(128, index); context.stroke();
  }
  const result = texture(element, true);
  result.repeat.set(3, 3);
  return result;
}

export function createSignTexture(title: string, subtitle: string, line: string, color: string, textColor = '#ffffff'): CanvasTexture {
  const [element, context] = canvas(1024, 256);
  context.fillStyle = '#f1f0e9';
  context.fillRect(0, 0, 1024, 256);
  context.fillStyle = '#15191d';
  context.fillRect(0, 0, 1024, 12);
  roundedRect(context, 34, 48, 150, 150, 24);
  context.fillStyle = color;
  context.fill();
  context.fillStyle = textColor;
  context.font = 'bold 82px Arial';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(line, 109, 126);
  context.textAlign = 'left';
  context.fillStyle = '#15191d';
  context.font = 'bold 54px Arial';
  context.fillText(title.slice(0, 30), 220, 105);
  context.fillStyle = '#4c5256';
  context.font = '30px Arial';
  context.fillText(subtitle.slice(0, 48), 222, 165);
  return texture(element);
}

export function createPosterTexture(title: string, subtitle: string, color: string, variant: number): CanvasTexture {
  const [element, context] = canvas(512, 768);
  const gradient = context.createLinearGradient(0, 0, 512, 768);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, '#111827');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 512, 768);
  context.globalAlpha = 0.28;
  for (let index = 0; index < 7; index += 1) {
    context.strokeStyle = '#ffffff';
    context.lineWidth = 2 + index % 3;
    context.beginPath();
    context.arc(256 + (variant % 2 ? 130 : -100), 330, 50 + index * 35, 0, Math.PI * 2);
    context.stroke();
  }
  context.globalAlpha = 1;
  context.fillStyle = '#ffffff';
  context.font = 'bold 54px Arial';
  context.textAlign = 'center';
  context.fillText(title, 256, 570);
  context.font = '25px Arial';
  context.fillText(subtitle, 256, 620);
  context.font = '18px Arial';
  context.fillText('PARIS · MÉTRO', 256, 710);
  return texture(element);
}

export function createRouteMapTexture(pattern: MetroPattern): CanvasTexture {
  const [element, context] = canvas(2048, 256);
  context.fillStyle = '#ecefe9';
  context.fillRect(0, 0, 2048, 256);
  context.fillStyle = '#20262b';
  context.font = 'bold 28px Arial';
  context.textAlign = 'left';
  context.fillText(`LIGNE ${pattern.line} · ${pattern.headsign}`, 36, 42);
  const startX = 50;
  const endX = 1998;
  const y = 128;
  context.strokeStyle = pattern.color;
  context.lineWidth = 12;
  context.beginPath(); context.moveTo(startX, y); context.lineTo(endX, y); context.stroke();
  const sampleCount = Math.min(pattern.stops.length, 18);
  for (let index = 0; index < sampleCount; index += 1) {
    const stopIndex = Math.round(index * (pattern.stops.length - 1) / Math.max(1, sampleCount - 1));
    const stop = pattern.stops[stopIndex];
    const x = startX + index * (endX - startX) / Math.max(1, sampleCount - 1);
    context.fillStyle = '#f7f7f2';
    context.strokeStyle = '#20262b';
    context.lineWidth = 4;
    context.beginPath(); context.arc(x, y, 10, 0, Math.PI * 2); context.fill(); context.stroke();
    context.save();
    context.translate(x, index % 2 ? 172 : 82);
    context.rotate(index % 2 ? 0.12 : -0.12);
    context.fillStyle = '#252b30';
    context.font = '18px Arial';
    context.textAlign = 'center';
    context.fillText(stop.name.slice(0, 20), 0, 0);
    context.restore();
  }
  return texture(element);
}

export interface JourneyDisplay {
  texture: CanvasTexture;
  update: (nextStop: string, destination: string, doorsOpen: boolean) => void;
}

export function createJourneyDisplay(pattern: MetroPattern): JourneyDisplay {
  const [element, context] = canvas(1024, 256);
  const result = texture(element);
  const update = (nextStop: string, destination: string, doorsOpen: boolean) => {
    context.fillStyle = '#07110e';
    context.fillRect(0, 0, 1024, 256);
    context.fillStyle = pattern.color;
    context.fillRect(0, 0, 20, 256);
    context.fillStyle = '#a7f3d0';
    context.font = '28px monospace';
    context.textAlign = 'left';
    context.fillText(`LIGNE ${pattern.line}  ·  ${doorsOpen ? 'PORTES OUVERTES' : 'PROCHAIN ARRÊT'}`, 52, 55);
    context.fillStyle = '#f3f8df';
    context.font = 'bold 54px Arial';
    context.fillText(nextStop.slice(0, 30), 52, 135);
    context.fillStyle = '#9eb5aa';
    context.font = '28px Arial';
    context.fillText(`Direction ${destination}`.slice(0, 48), 52, 205);
    result.needsUpdate = true;
  };
  update(pattern.stops[1]?.name ?? pattern.destination, pattern.headsign, false);
  return { texture: result, update };
}

export interface SpeedDisplay {
  texture: CanvasTexture;
  update: (speed: number, nextStop: string, throttle: number, brake: number, doorsOpen: boolean) => void;
}

export function createSpeedDisplay(): SpeedDisplay {
  const [element, context] = canvas(768, 384);
  const result = texture(element);
  const update = (speed: number, nextStop: string, throttle: number, brake: number, doorsOpen: boolean) => {
    context.fillStyle = '#080d12';
    context.fillRect(0, 0, 768, 384);
    context.strokeStyle = '#27333d';
    context.lineWidth = 6;
    context.strokeRect(3, 3, 762, 378);
    context.fillStyle = '#9fb3c4';
    context.font = '24px monospace';
    context.textAlign = 'left';
    context.fillText('VITESSE', 36, 48);
    context.fillStyle = speed > 70 ? '#ffcc66' : '#d9f99d';
    context.font = 'bold 112px monospace';
    context.fillText(String(Math.round(speed)).padStart(2, '0'), 34, 165);
    context.fillStyle = '#9fb3c4';
    context.font = '28px monospace';
    context.fillText('km/h', 280, 155);
    context.fillStyle = doorsOpen ? '#fb7185' : '#a7f3d0';
    context.font = 'bold 25px monospace';
    context.fillText(doorsOpen ? 'PORTES OUVERTES' : 'INTERVERROUILLAGE OK', 410, 70);
    context.fillStyle = '#e5edf3';
    context.font = 'bold 30px Arial';
    context.fillText(nextStop.slice(0, 24), 410, 125);
    context.fillStyle = '#91a4b3';
    context.font = '22px monospace';
    context.fillText(`TRACTION ${Math.round(throttle * 100)}%`, 410, 185);
    context.fillText(`FREIN    ${Math.round(brake * 100)}%`, 410, 225);
    context.fillStyle = '#26333d';
    context.fillRect(36, 285, 696, 22);
    context.fillStyle = '#d9f99d';
    context.fillRect(36, 285, 696 * Math.min(1, speed / 80), 22);
    context.fillStyle = '#9fb3c4';
    context.font = '20px monospace';
    context.fillText('CABINE · MÉTRO PARIS', 36, 350);
    result.needsUpdate = true;
  };
  update(0, 'En attente', 0, 1, false);
  return { texture: result, update };
}
