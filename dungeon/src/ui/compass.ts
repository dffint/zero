// src/ui/compass.ts
import type { DungeonBus } from "../bus";

export function yawToCardinal(yaw: number): string {
  const deg = ((-yaw * (180 / Math.PI)) % 360 + 360) % 360;
  if (deg >= 315 || deg < 45) return "North";
  if (deg >= 45 && deg < 135) return "East";
  if (deg >= 135 && deg < 225) return "South";
  return "West";
}

export function yawToDegrees(yaw: number): number {
  return -yaw * (180 / Math.PI);
}

export class DungeonCompass extends HTMLElement {
  private bus!: DungeonBus;
  private currentYaw = 0;
  private needleEl: SVGGElement | null = null;
  private cardinalLabelEl: HTMLElement | null = null;

  init(bus: DungeonBus, initialYaw = 0) {
    this.bus = bus;
    this.currentYaw = initialYaw;

    this.bus.addEventListener("camera-heading", (ev) => {
      const detail = (ev as CustomEvent<{ yaw: number }>).detail;
      if (typeof detail?.yaw === "number") {
        this.setYaw(detail.yaw);
      }
    });

    this.render();
  }

  getYaw(): number {
    return this.currentYaw;
  }

  getCardinal(): string {
    return yawToCardinal(this.currentYaw);
  }

  setYaw(yaw: number) {
    this.currentYaw = yaw;
    this.updateNeedle();
  }

  private updateNeedle() {
    const deg = yawToDegrees(this.currentYaw);
    if (this.needleEl) {
      this.needleEl.style.transform = `rotate(${deg}deg)`;
    }
    const cardinal = yawToCardinal(this.currentYaw);
    if (this.cardinalLabelEl) {
      this.cardinalLabelEl.textContent = cardinal;
    }
    this.title = `Facing: ${cardinal} (Click to turn)`;
  }

  private render() {
    this.innerHTML = `
      <div class="compass-wrapper" title="Facing: North (Click left/right to turn)">
        <button class="compass-turn-btn turn-left" aria-label="Turn Left" title="Turn Left (↺)">↺</button>
        <div class="compass-dial" role="img" aria-label="Compass heading">
          <svg viewBox="0 0 52 52" width="46" height="46" class="compass-svg">
            <circle cx="26" cy="26" r="24" fill="#14171f" stroke="#3d4454" stroke-width="2" />
            <circle cx="26" cy="26" r="20" fill="none" stroke="#262b36" stroke-dasharray="1.5 3.5" />
            <!-- Cardinal markers -->
            <text x="26" y="8.5" text-anchor="middle" font-size="7.5" font-weight="bold" fill="#facc15" font-family="system-ui">N</text>
            <text x="26" y="46.5" text-anchor="middle" font-size="6.5" font-weight="bold" fill="#64748b" font-family="system-ui">S</text>
            <text x="46" y="28" text-anchor="middle" font-size="6.5" font-weight="bold" fill="#64748b" font-family="system-ui">E</text>
            <text x="6" y="28" text-anchor="middle" font-size="6.5" font-weight="bold" fill="#64748b" font-family="system-ui">W</text>
            <!-- Needle -->
            <g class="compass-needle" style="transform-origin: 26px 26px; transition: transform 0.25s cubic-bezier(0.2, 0, 0, 1);">
              <!-- North tip (red) -->
              <polygon points="26,10 22.5,26 29.5,26" fill="#ef4444" />
              <polygon points="26,10 26,26 29.5,26" fill="#dc2626" />
              <!-- South tip (slate) -->
              <polygon points="26,42 22.5,26 29.5,26" fill="#64748b" />
              <polygon points="26,42 26,26 29.5,26" fill="#475569" />
              <!-- Pivot -->
              <circle cx="26" cy="26" r="3.5" fill="#facc15" stroke="#14171f" stroke-width="1.2" />
            </g>
          </svg>
          <span class="compass-heading-text">North</span>
        </div>
        <button class="compass-turn-btn turn-right" aria-label="Turn Right" title="Turn Right (↻)">↻</button>
      </div>
    `;

    this.needleEl = this.querySelector<SVGGElement>(".compass-needle");
    this.cardinalLabelEl = this.querySelector<HTMLElement>(".compass-heading-text");

    const dialEl = this.querySelector<HTMLElement>(".compass-dial");
    dialEl?.addEventListener("click", (e) => {
      const rect = dialEl.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      if (clickX < rect.width / 2) {
        this.bus.emitCameraTurn(Math.PI / 2); // Turn Left
      } else {
        this.bus.emitCameraTurn(-Math.PI / 2); // Turn Right
      }
    });

    const leftBtn = this.querySelector<HTMLButtonElement>(".turn-left");
    leftBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      this.bus.emitCameraTurn(Math.PI / 2);
    });

    const rightBtn = this.querySelector<HTMLButtonElement>(".turn-right");
    rightBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      this.bus.emitCameraTurn(-Math.PI / 2);
    });

    this.updateNeedle();
  }
}
