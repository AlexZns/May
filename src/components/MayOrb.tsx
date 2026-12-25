import { useEffect, useRef } from "react";
import { MOOD_CONFIGS } from "../constants/may";
import { MoodId, OrbState } from "../types/may";

interface MayOrbProps {
  mood: MoodId;
  state: OrbState;
  size?: "sm" | "md" | "lg";
  onInteract?: () => void;
  ariaLabel?: string;
}

type RGB = [number, number, number];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(from: RGB, to: RGB, t: number): RGB {
  return [
    lerp(from[0], to[0], t),
    lerp(from[1], to[1], t),
    lerp(from[2], to[2], t),
  ];
}

function rgba(rgb: RGB, alpha: number): string {
  return `rgba(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])}, ${alpha})`;
}

const SIZE_CLASSES: Record<NonNullable<MayOrbProps["size"]>, string> = {
  sm: "w-24 h-24 sm:w-28 sm:h-28",
  md: "w-44 h-44 sm:w-52 sm:h-52",
  lg: "w-56 h-56 sm:w-64 sm:h-64 xl:w-72 xl:h-72",
};

export function MayOrb({
  mood,
  state,
  size = "lg",
  onInteract,
  ariaLabel = "Esfera luminosa animada de MAY",
}: MayOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const moodRef = useRef<MoodId>(mood);
  const stateRef = useRef<OrbState>(state);
  const pulseRef = useRef<number>(0);

  moodRef.current = mood;
  stateRef.current = state;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduceMotion = mediaQuery.matches;
    const onMotionChange = (event: MediaQueryListEvent) => {
      reduceMotion = event.matches;
    };
    mediaQuery.addEventListener("change", onMotionChange);

    let frameId = 0;
    let time = 0;
    let lastTimestamp = performance.now();

    const initialConfig = MOOD_CONFIGS[moodRef.current];
    let currentCore: RGB = [...initialConfig.coreRgb];
    let currentInner: RGB = [...initialConfig.innerRgb];
    let currentOuter: RGB = [...initialConfig.outerRgb];
    let currentAccent: RGB = [...initialConfig.accentRgb];
    let currentSpeed = initialConfig.speed;
    let currentAmp = initialConfig.amplitude;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.round(rect.width * dpr));
      const height = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
    };

    const drawBlobPath = (
      cx: number,
      cy: number,
      radius: number,
      phase: number,
      wobble: number,
      lobes: number,
    ) => {
      const points = 72;
      ctx.beginPath();
      for (let i = 0; i <= points; i += 1) {
        const angle = (i / points) * Math.PI * 2;
        const n1 = Math.sin(angle * lobes + phase) * wobble;
        const n2 = Math.cos(angle * (lobes + 2) - phase * 0.72) * (wobble * 0.52);
        const n3 = Math.sin(angle * 2 + phase * 1.15) * (wobble * 0.35);
        const r = radius * (1 + n1 + n2 + n3);
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
    };

    const renderFrame = (now: number) => {
      resize();
      const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
      lastTimestamp = now;

      const targetConfig = MOOD_CONFIGS[moodRef.current];
      const orbState = stateRef.current;

      const stateSpeedFactor =
        orbState === "pensando"
          ? 2.1
          : orbState === "escuchando"
            ? 1.55
            : orbState === "respondiendo"
              ? 1.35
              : 1.0;

      const stateAmpBoost =
        orbState === "escuchando"
          ? 0.06
          : orbState === "respondiendo"
            ? 0.045
            : orbState === "pensando"
              ? 0.03
              : 0;

      const colorSmooth = Math.min(1, dt * 2.2);
      currentCore = lerpRgb(currentCore, targetConfig.coreRgb, colorSmooth);
      currentInner = lerpRgb(currentInner, targetConfig.innerRgb, colorSmooth);
      currentOuter = lerpRgb(currentOuter, targetConfig.outerRgb, colorSmooth);
      currentAccent = lerpRgb(currentAccent, targetConfig.accentRgb, colorSmooth);
      currentSpeed = lerp(currentSpeed, targetConfig.speed * stateSpeedFactor, dt * 2.5);
      currentAmp = lerp(currentAmp, targetConfig.amplitude + stateAmpBoost, dt * 2.5);

      if (pulseRef.current > 0.001) {
        pulseRef.current *= Math.pow(0.06, dt);
      } else {
        pulseRef.current = 0;
      }

      if (!reduceMotion) {
        time += dt * currentSpeed;
      }

      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;
      const minDim = Math.min(w, h);
      const breathe = reduceMotion ? 0 : Math.sin(time * 1.15) * 0.035;
      const baseRadius = minDim * (0.295 + breathe + pulseRef.current * 0.035);

      ctx.clearRect(0, 0, w, h);

      // Soft ambient deep-navy & violet aura
      const auraGrad = ctx.createRadialGradient(
        cx,
        cy,
        baseRadius * 0.45,
        cx,
        cy,
        minDim * 0.5,
      );
      auraGrad.addColorStop(0, rgba(currentOuter, 0.36 + pulseRef.current * 0.2));
      auraGrad.addColorStop(0.55, rgba(currentInner, 0.14));
      auraGrad.addColorStop(1, "rgba(6, 10, 24, 0)");
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, minDim * 0.5, 0, Math.PI * 2);
      ctx.fill();

      // Subtle harmonic rings (only active ripple intensifies during voice/thinking)
      const ringCount = orbState === "escuchando" || orbState === "respondiendo" ? 3 : 2;
      for (let r = 0; r < ringCount; r += 1) {
        const ringPhase = reduceMotion
          ? r * 0.35
          : (time * 0.28 + r / ringCount) % 1;
        const ringRadius = baseRadius * (1.1 + ringPhase * 0.48);
        const ringAlpha =
          (orbState === "reposo" ? 0.16 : 0.28) * (1 - ringPhase) +
          pulseRef.current * 0.14 * (1 - ringPhase);
        ctx.strokeStyle = rgba(currentAccent, Math.max(0, ringAlpha));
        ctx.lineWidth = Math.max(1, minDim * 0.004);
        ctx.beginPath();
        ctx.arc(cx, cy, ringRadius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Clipped interior sphere body
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2);
      ctx.clip();

      // Deep midnight glass base
      const baseGrad = ctx.createRadialGradient(
        cx - baseRadius * 0.26,
        cy - baseRadius * 0.3,
        baseRadius * 0.08,
        cx,
        cy,
        baseRadius * 1.15,
      );
      baseGrad.addColorStop(0, rgba(currentInner, 0.72));
      baseGrad.addColorStop(0.55, rgba(currentOuter, 0.94));
      baseGrad.addColorStop(1, "rgba(8, 12, 34, 1)");
      ctx.fillStyle = baseGrad;
      ctx.fillRect(cx - baseRadius, cy - baseRadius, baseRadius * 2, baseRadius * 2);

      // Additive fluid luminous layers
      ctx.globalCompositeOperation = "screen";

      const layerConfigs = [
        { offsetX: -0.22, offsetY: -0.14, scale: 0.78, speedMul: 0.9, lobes: 3, rgb: currentInner, alpha: 0.56 },
        { offsetX: 0.2, offsetY: 0.16, scale: 0.82, speedMul: -0.7, lobes: 4, rgb: currentAccent, alpha: 0.48 },
        { offsetX: 0.04, offsetY: -0.18, scale: 0.62, speedMul: 1.25, lobes: 3, rgb: currentCore, alpha: 0.42 },
      ];

      layerConfigs.forEach((layer, index) => {
        const lx =
          cx +
          Math.cos(time * layer.speedMul + index * 2.1) *
            baseRadius *
            Math.abs(layer.offsetX);
        const ly =
          cy +
          Math.sin(time * layer.speedMul * 0.85 + index * 1.7) *
            baseRadius *
            Math.abs(layer.offsetY);
        const lRadius = baseRadius * layer.scale;

        drawBlobPath(
          lx,
          ly,
          lRadius,
          time * layer.speedMul + index,
          currentAmp * 0.38,
          layer.lobes,
        );

        const grad = ctx.createRadialGradient(lx, ly, lRadius * 0.05, lx, ly, lRadius * 1.1);
        grad.addColorStop(0, rgba(layer.rgb, layer.alpha));
        grad.addColorStop(0.6, rgba(layer.rgb, layer.alpha * 0.35));
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = grad;
        ctx.fill();
      });

      // Soft inner core heart light
      const coreGrad = ctx.createRadialGradient(
        cx - baseRadius * 0.12,
        cy - baseRadius * 0.14,
        0,
        cx,
        cy,
        baseRadius * 0.58,
      );
      coreGrad.addColorStop(0, rgba(currentCore, 0.85 + pulseRef.current * 0.12));
      coreGrad.addColorStop(0.42, rgba(currentAccent, 0.28));
      coreGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius * 0.62, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Delicate optical rim light
      const rimGrad = ctx.createLinearGradient(
        cx - baseRadius,
        cy - baseRadius,
        cx + baseRadius,
        cy + baseRadius,
      );
      rimGrad.addColorStop(0, rgba(currentCore, 0.55));
      rimGrad.addColorStop(0.45, rgba(currentAccent, 0.18));
      rimGrad.addColorStop(1, rgba(currentOuter, 0.45));
      ctx.strokeStyle = rimGrad;
      ctx.lineWidth = Math.max(1.2, minDim * 0.005);
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2);
      ctx.stroke();

      frameId = window.requestAnimationFrame(renderFrame);
    };

    frameId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(frameId);
      mediaQuery.removeEventListener("change", onMotionChange);
    };
  }, []);

  const handleClick = () => {
    pulseRef.current = 1;
    onInteract?.();
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={ariaLabel}
      className={`group relative ${SIZE_CLASSES[size]} shrink-0 cursor-pointer rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 focus-visible:ring-offset-4 focus-visible:ring-offset-[#060A18] transition-transform duration-200 active:scale-[0.97]`}
    >
      <canvas
        ref={canvasRef}
        className="h-full w-full block pointer-events-none"
      />
    </button>
  );
}
