import type { AudioHooks } from '../audio/AudioHooks';
import type { Camera } from '../core/Camera';
import { VIRTUAL_WIDTH } from '../core/Config';
import type { LevelData, OneWayLedge } from '../levels/LevelTypes';
import { PALETTE } from '../rendering/Palette';
import { bakeCanvas } from '../rendering/SpriteBaker';
import type { ParticleSystem } from '../systems/ParticleSystem';

interface BridgeSegmentState {
  index: number;
  x: number;
  y: number;
  w: number;
  status: 'INTACT' | 'FUSING' | 'DESTROYED';
  fuseTicks: number;
}

interface BridgeState {
  id: string;
  triggerX: number;
  triggered: boolean;
  nextSegmentIndex: number;
  nextDelayTicks: number;
  segments: BridgeSegmentState[];
}

function bakeRopePlankSegment(w: number): HTMLCanvasElement {
  return bakeCanvas(w, 16, (ctx) => {
    // Upper suspension rope rail
    ctx.fillStyle = PALETTE.rockUmber;
    ctx.fillRect(0, 1, w, 2);
    ctx.fillStyle = PALETTE.rockOchre;
    ctx.fillRect(0, 1, w, 1);

    // Timber planks with iron bolts
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 3, w, 5);
    for (let px = 0; px < w; px += 8) {
      ctx.fillStyle = PALETTE.bridgeRust;
      ctx.fillRect(px + 1, 3, 6, 4);
      ctx.fillStyle = PALETTE.rockAmber;
      ctx.fillRect(px + 1, 3, 6, 2);
      ctx.fillStyle = PALETTE.podLight;
      ctx.fillRect(px + 2, 4, 1, 1);
      ctx.fillRect(px + 5, 4, 1, 1);
    }

    // Truss cables & dark shadow underside
    ctx.fillStyle = PALETTE.bridgeDark;
    ctx.fillRect(0, 8, w, 3);
    ctx.fillStyle = PALETTE.bridgeMid;
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(i * 3, 8 + Math.min(6, i), 2, 2);
      ctx.fillRect(w - 2 - i * 3, 8 + Math.min(6, i), 2, 2);
    }
    ctx.fillRect(0, 14, w, 2);
  });
}

/**
 * Manages the two exploding jungle bridges spanning abyss gorges in Stage 1.
 * Sequentially flashes, erupts in tall fire columns, shakes the camera, and drops solid collision.
 */
export class BridgeSystem {
  private bridges: BridgeState[] = [];
  private readonly segmentSprite = bakeRopePlankSegment(32);

  reset(level: LevelData): void {
    this.bridges = level.bridgeSpans.map((span) => {
      const segments: BridgeSegmentState[] = [];
      for (let i = 0; i < span.segmentCount; i++) {
        segments.push({
          index: i,
          x: span.x + i * span.segmentWidth,
          y: span.y,
          w: span.segmentWidth,
          status: 'INTACT',
          fuseTicks: 0,
        });
      }
      return {
        id: span.id,
        triggerX: span.triggerX,
        triggered: false,
        nextSegmentIndex: 0,
        nextDelayTicks: 0,
        segments,
      };
    });
  }

  /**
   * Returns active level collision ledges with destroyed bridge segments carved out immediately.
   */
  filterPlayableLevel(baseLevel: LevelData): LevelData {
    const hasDestroyed = this.bridges.some((b) => b.segments.some((s) => s.status === 'DESTROYED'));
    if (!hasDestroyed) {
      return baseLevel;
    }

    const filteredLedges: OneWayLedge[] = [];
    for (const ledge of baseLevel.oneWayLedges) {
      if (ledge.style !== 'bridge') {
        filteredLedges.push(ledge);
        continue;
      }
      const match = this.bridges.find((b) => b.segments[0]?.x === ledge.x && b.segments[0]?.y === ledge.y);
      if (!match) {
        filteredLedges.push(ledge);
        continue;
      }
      // Emit separate walkable ledges only for non-destroyed segments
      for (const seg of match.segments) {
        if (seg.status !== 'DESTROYED') {
          filteredLedges.push({ x: seg.x, y: seg.y, w: seg.w, style: 'bridge' });
        }
      }
    }

    return {
      ...baseLevel,
      oneWayLedges: filteredLedges,
    };
  }

  update(
    playerCenterX: number,
    camera: Camera,
    particles: ParticleSystem,
    audio: AudioHooks,
  ): void {
    for (const bridge of this.bridges) {
      if (!bridge.triggered && playerCenterX >= bridge.triggerX) {
        bridge.triggered = true;
        bridge.nextSegmentIndex = 0;
        bridge.nextDelayTicks = 6;
      }

      if (bridge.triggered && bridge.nextSegmentIndex < bridge.segments.length) {
        bridge.nextDelayTicks -= 1;
        const currentSeg = bridge.segments[bridge.nextSegmentIndex];
        if (currentSeg && bridge.nextDelayTicks <= 0) {
          currentSeg.status = 'FUSING';
          currentSeg.fuseTicks = 14;
          bridge.nextSegmentIndex += 1;
          bridge.nextDelayTicks = 19;
        }
      }

      for (const seg of bridge.segments) {
        if (seg.status !== 'FUSING') continue;
        seg.fuseTicks -= 1;
        if (seg.fuseTicks <= 0) {
          seg.status = 'DESTROYED';
          const cx = seg.x + seg.w / 2;
          const cy = seg.y + 4;
          audio.onExplode('large');
          camera.shake(4.5, 0.28);
          particles.spawnExplosion(cx, cy, 'large');
          particles.spawnBridgeFirePillar(cx, cy);
        }
      }
    }
  }

  render(ctx: CanvasRenderingContext2D, camera: Camera, tickCount: number): void {
    for (const bridge of this.bridges) {
      for (const seg of bridge.segments) {
        if (seg.status === 'DESTROYED') continue;
        const sx = camera.worldToScreenX(seg.x);
        const sy = camera.worldToScreenY(seg.y);
        if (sx + seg.w < 0 || sx > VIRTUAL_WIDTH) continue;

        if (seg.status === 'FUSING' && Math.floor(tickCount / 2) % 2 === 0) {
          // Flashing warning detonation frame before collapse
          ctx.fillStyle = PALETTE.logoYellow;
          ctx.fillRect(sx, sy, seg.w, 12);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(sx + 2, sy + 2, seg.w - 4, 6);
        } else {
          ctx.drawImage(this.segmentSprite, 0, 0, seg.w, 16, sx, sy, seg.w, 16);
        }
      }
    }
  }
}
