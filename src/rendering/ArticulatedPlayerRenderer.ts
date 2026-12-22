import { getWeaponIconSprite, getWeaponSpec, type WeaponId } from '../data/WeaponCatalog';
import { AIM_VECTORS, type PlayerDebugSnapshot } from '../entities/EntityTypes';
import { drawBakedSprite } from './SpriteBaker';

/**
 * Phase 8 Two-Part Articulated Commando Renderer:
 * Layer 1: Lower Body (8-frame run legs, tactical boots, prone, spin jump, swim, jetpack tuck)
 * Layer 2: Upper Torso + REAL Equipped Weapon Silhouette (all 34 weapons visibly swap!)
 *          with authentic shoulder recoil kickback, M1887 lever spin, Railgun capacitor glow,
 *          Laser Target Designator beam, Ballistic Shield, & dual Exo-Jetpack thrusters!
 */
export class ArticulatedPlayerRenderer {
  draw(
    ctx: CanvasRenderingContext2D,
    player: PlayerDebugSnapshot,
    screenX: number,
    screenBottomY: number,
    tickCount: number,
    barrierColor: string | null,
    victoryPose: boolean,
    equippedId: WeaponId,
    recoilKick: number,
    chargeProgress: number,
    leverSpinTicks: number,
    hasShield: boolean,
    jetpackEnabled: boolean,
    jetpackThrusting: boolean,
    jetpackFuelRatio: number,
    designatorBeam: { active: boolean; x: number; y: number; progress: number },
    cameraOffsetX: number,
  ): void {
    const facing = player.facing;
    const isProne = player.state === 'PRONE';
    const isSwim = player.state === 'SWIMMING' || player.inWater;
    const isSpin = (player.state === 'JUMP' || player.state === 'FALL') && !jetpackThrusting;
    const isRun = player.state === 'RUN';
    const spec = getWeaponSpec(equippedId);
    const icon = getWeaponIconSprite(equippedId);

    // Invincibility blink
    if (player.invincibleTicks > 0 && Math.floor(tickCount / 2) % 2 === 0 && !barrierColor) {
      return;
    }

    // Ground contact shadow
    if (!isSwim && player.grounded) {
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.fillRect(screenX - 10, screenBottomY - 2, 20, 4);
    }

    ctx.save();
    ctx.translate(screenX, screenBottomY);

    // Rainbow Barrier Aura
    if (barrierColor) {
      const r = 20 + (tickCount % 3);
      ctx.strokeStyle = barrierColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, isProne ? -8 : -18, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1;
    }

    // Somersault jump spin (when not jetpacking!)
    if (isSpin && !victoryPose) {
      ctx.save();
      ctx.translate(0, -16);
      ctx.rotate(tickCount * 0.45 * facing);
      ctx.fillStyle = '#08060a';
      ctx.fillRect(-10, -10, 20, 20);
      ctx.fillStyle = '#1e54d8';
      ctx.fillRect(-8, -8, 16, 16);
      ctx.fillStyle = '#f8be8e';
      ctx.fillRect(-4, -8, 10, 8);
      ctx.fillStyle = '#ff2a1c';
      ctx.fillRect(-9, -6, 14, 3);
      ctx.restore();
      ctx.restore();
      return;
    }

    // === LAYER 1: LOWER BODY ===
    const bob = isRun ? (Math.floor(tickCount / 4) % 2 === 0 ? -1 : 1) : 0;
    if (isProne) {
      ctx.save();
      if (facing === -1) ctx.scale(-1, 1);
      ctx.fillStyle = '#08060a';
      ctx.fillRect(-16, -9, 28, 9);
      ctx.fillStyle = '#1e54d8';
      ctx.fillRect(-14, -7, 14, 5);
      ctx.fillStyle = '#f8be8e';
      ctx.fillRect(0, -8, 8, 6);
      ctx.fillStyle = '#ff2a1c';
      ctx.fillRect(3, -8, 7, 2);
      ctx.restore();
    } else {
      ctx.save();
      if (facing === -1) ctx.scale(-1, 1);

      // Dual Exo-Jetpack nozzles mounted behind torso
      if (jetpackEnabled && !isSwim) {
        ctx.fillStyle = '#08060a';
        ctx.fillRect(-11, -29 + bob, 6, 14);
        ctx.fillStyle = '#505c6c';
        ctx.fillRect(-10, -28 + bob, 4, 12);
        ctx.fillStyle = '#58f0ff';
        ctx.fillRect(-9, -27 + bob, 2, 3);
        if (jetpackThrusting) {
          const fl = 6 + (tickCount % 4) * 3;
          ctx.fillStyle = '#ff8818';
          ctx.fillRect(-11, -15 + bob, 6, fl);
          ctx.fillStyle = '#58f0ff';
          ctx.fillRect(-10, -15 + bob, 4, Math.max(3, fl - 3));
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-9, -15 + bob, 2, Math.max(2, Math.floor(fl * 0.45)));
        }
      }

      if (!isSwim) {
        // Articulated 8-frame running legs & tactical boots
        const stride = isRun ? Math.sin(tickCount * 0.42) * 7 : jetpackThrusting ? -3 : 3;
        const backX = Math.round(-stride);
        const frontX = Math.round(stride);
        // Back leg
        ctx.fillStyle = '#08060a';
        ctx.fillRect(backX - 3, -15, 6, 15);
        ctx.fillStyle = '#0c2078';
        ctx.fillRect(backX - 2, -14, 4, 10);
        ctx.fillStyle = '#1a1c26';
        ctx.fillRect(backX - 2, -4, 5, 4);
        // Front leg
        ctx.fillStyle = '#08060a';
        ctx.fillRect(frontX - 3, -15, 6, 15);
        ctx.fillStyle = '#1e54d8';
        ctx.fillRect(frontX - 2, -14, 4, 10);
        ctx.fillStyle = '#5ea0ff';
        ctx.fillRect(frontX - 1, -13, 2, 6);
        ctx.fillStyle = '#242834';
        ctx.fillRect(frontX - 2, -4, 6, 4);
      }

      // === LAYER 2: UPPER TORSO & HEAD ===
      const ty = isSwim ? -18 : -36 + bob;
      // Head + flowing crimson headband tail
      ctx.fillStyle = '#08060a';
      ctx.fillRect(-5, ty, 10, 10);
      ctx.fillStyle = '#241004';
      ctx.fillRect(-4, ty + 1, 8, 4);
      ctx.fillStyle = '#f8be8e';
      ctx.fillRect(-3, ty + 5, 7, 4);
      ctx.fillStyle = '#08060a';
      ctx.fillRect(2, ty + 6, 2, 1); // fierce eye
      ctx.fillStyle = '#ff2a1c';
      ctx.fillRect(-5, ty + 3, 10, 2);
      const tailWave = Math.sin(tickCount * 0.35) * 2;
      ctx.fillRect(-10, ty + 4 + Math.round(tailWave), 5, 2);
      ctx.fillRect(-14, ty + 6 + Math.round(tailWave * 1.4), 4, 2);

      // Bare-chested heroic torso w/ moonlit rim highlights
      ctx.fillStyle = '#08060a';
      ctx.fillRect(-6, ty + 10, 12, 11);
      ctx.fillStyle = '#d87844';
      ctx.fillRect(-5, ty + 11, 10, 9);
      ctx.fillStyle = '#f8be8e';
      ctx.fillRect(-4, ty + 11, 8, 5);
      ctx.fillStyle = '#ffe6cc';
      ctx.fillRect(-4, ty + 11, 3, 2);
      ctx.fillStyle = '#48341c';
      ctx.fillRect(-5, ty + 20, 10, 2);
      ctx.fillStyle = '#ffe058';
      ctx.fillRect(1, ty + 20, 2, 2); // brass buckle

      // Victory raised arm pose!
      if (victoryPose) {
        ctx.fillStyle = '#f8be8e';
        ctx.fillRect(2, ty - 6, 4, 14);
        ctx.fillStyle = '#98a4bc';
        ctx.fillRect(1, ty - 16, 4, 11);
      }

      ctx.restore();
    }

    // === EQUIPPED WEAPON SILHOUETTE (All 34 weapons visibly swap & aim in 8 dirs!) ===
    if (!victoryPose) {
      const aimVec = AIM_VECTORS[player.aimDir];
      const aimAngle = Math.atan2(aimVec.y, aimVec.x);
      const shoulderY = isProne ? -6 : isSwim ? -9 : -20 + bob;
      const kick = Math.round(recoilKick * 1.6);

      ctx.save();
      ctx.translate(0, shoulderY);
      ctx.rotate(aimAngle);
      if (facing === -1) ctx.scale(1, -1);
      if (leverSpinTicks > 0) ctx.rotate((leverSpinTicks / 12) * Math.PI * 2);

      // Draw exact pre-baked weapon silhouette with shoulder recoil kickback!
      drawBakedSprite(ctx, icon, -4 - kick, -7, false);

      // Railgun capacitor / Minigun spin charge glow at muzzle!
      if (chargeProgress > 0.05) {
        const cr = Math.round(2 + chargeProgress * 5);
        ctx.fillStyle = spec.id === 'RAILGUN' ? '#58f4ff' : '#ffaa28';
        ctx.fillRect(16 - cr / 2, -cr / 2, cr, cr);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(15, -1, 3, 3);
      }
      ctx.restore();

      // Ballistic Tactical Shield deflection plate in front of commando!
      if (hasShield && !isProne) {
        const shX = facing === 1 ? 8 : -14;
        ctx.fillStyle = '#08060a';
        ctx.fillRect(shX, -32, 6, 28);
        ctx.fillStyle = '#2d3644';
        ctx.fillRect(shX + 1, -31, 4, 26);
        ctx.fillStyle = '#68e8ff';
        ctx.fillRect(shX + 1, -27, 4, 5); // armored viewport glass
      }

      // Tactical Laser Target Designator thin red beam!
      if (designatorBeam.active) {
        const tx = Math.round(designatorBeam.x - cameraOffsetX) - screenX;
        const ty = designatorBeam.y - screenBottomY;
        ctx.strokeStyle = 'rgba(255, 36, 36, 0.85)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(facing * 12, shoulderY);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.strokeStyle = '#ff2828';
        const r = 6 + Math.round((1 - designatorBeam.progress) * 10);
        ctx.strokeRect(tx - r, ty - r, r * 2, r * 2);
      }
    }

    // Sleek vertical cyan-to-orange Jetpack Fuel Bar beside commando when airborne!
    if (jetpackEnabled && !player.grounded && !isSwim) {
      const bx = facing === 1 ? -18 : 14;
      const bh = 22;
      const fillH = Math.round(bh * jetpackFuelRatio);
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillRect(bx, -32, 4, bh + 2);
      ctx.fillStyle = jetpackFuelRatio > 0.35 ? '#58f0ff' : '#ff6818';
      ctx.fillRect(bx + 1, -31 + (bh - fillH), 2, fillH);
    }

    ctx.restore();
  }
}
