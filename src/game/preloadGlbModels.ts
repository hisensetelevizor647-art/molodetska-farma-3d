import { preloadMapleTreeGlb } from '../farm/loadMapleTreeGlb';
import { preloadWheatClusterGlb } from '../farm/loadWheatClusterGlb';
import { preloadNivaGlb } from '../niva/loadNivaGlb';
import { preloadTractorT25Glb } from '../tractor/loadTractorT25Glb';
import { preloadKamazGlb } from '../kamaz/loadKamazGlb';
import { preloadZil130Glb } from '../zil/loadZil130Glb';
import { preloadBogdanBusGlb } from '../vehicles/loadBogdanBusGlb';
import { preloadForestHarvesterGlb } from '../vehicles/loadForestHarvesterGlb';
import { preloadGaz52Glb } from '../vehicles/loadGaz52Glb';
import { preloadGaz66Glb } from '../vehicles/loadGaz66Glb';
import { preloadJohnDeere1270GGlb } from '../vehicles/loadJohnDeere1270GGlb';
import { preloadJohnDeereCombineGlb } from '../vehicles/loadJohnDeereCombineGlb';
import { preloadJohnDeereGlb } from '../vehicles/loadJohnDeereGlb';
import { preloadK700Glb } from '../vehicles/loadK700Glb';
import { preloadLadaPackGlb } from '../vehicles/loadLadaPackGlb';
import { preloadLaz699Glb } from '../vehicles/loadLaz699Glb';
import { preloadManTgxGlb } from '../vehicles/loadManTgxGlb';
import { preloadMaz500Glb } from '../vehicles/loadMaz500Glb';
import { preloadMtz1221Glb } from '../vehicles/loadMtz1221Glb';
import { preloadPaz3205Glb } from '../vehicles/loadPaz3205Glb';
import { preloadT150KGlb } from '../vehicles/loadT150KGlb';
import { preloadUaz452Glb } from '../vehicles/loadUaz452Glb';
import { preloadUaz469Glb } from '../vehicles/loadUaz469Glb';
import { preloadUral44202Glb } from '../vehicles/loadUral44202Glb';
import { preloadVaz2101Glb } from '../vehicles/loadVaz2101Glb';
import { preloadZil131Glb } from '../vehicles/loadZil131Glb';

/**
 * Ordered GLB warm-up list.
 * Priority: starter fleet & farm decor first (what the player sees immediately),
 * then common traffic/shop models, then the heaviest specialty machines last.
 */
const PRELOAD_STEPS: { label: string; run: () => Promise<unknown> }[] = [
  { label: 'combine', run: preloadJohnDeereCombineGlb },
  { label: 'niva', run: preloadNivaGlb },
  { label: 't25', run: preloadTractorT25Glb },
  { label: 't150k', run: preloadT150KGlb },
  { label: 'maple', run: preloadMapleTreeGlb },
  { label: 'wheat', run: preloadWheatClusterGlb },
  { label: 'uaz452', run: preloadUaz452Glb },
  { label: 'uaz469', run: preloadUaz469Glb },
  { label: 'gaz52', run: preloadGaz52Glb },
  { label: 'gaz66', run: preloadGaz66Glb },
  { label: 'vaz2101', run: preloadVaz2101Glb },
  { label: 'zil130', run: preloadZil130Glb },
  { label: 'kamaz', run: preloadKamazGlb },
  { label: 'maz500', run: preloadMaz500Glb },
  { label: 'bogdan', run: preloadBogdanBusGlb },
  { label: 'paz', run: preloadPaz3205Glb },
  { label: 'laz', run: preloadLaz699Glb },
  { label: 'man', run: preloadManTgxGlb },
  { label: 'k700', run: preloadK700Glb },
  { label: 'mtz1221', run: preloadMtz1221Glb },
  { label: 'johnDeere8r', run: preloadJohnDeereGlb },
  { label: 'jd1270g', run: preloadJohnDeere1270GGlb },
  { label: 'harvester', run: preloadForestHarvesterGlb },
  { label: 'ural', run: preloadUral44202Glb },
  { label: 'zil131', run: preloadZil131Glb },
  { label: 'ladapack', run: preloadLadaPackGlb },
];

let started = false;

/**
 * Sequentially warm every GLB template cache in the background.
 * Models are fetched+parsed ONE AT A TIME with idle gaps so weak phones
 * never stutter, and every vehicle/spawn afterwards attaches a COMPLETE model
 * instantly instead of a half-built placeholder that pops in later.
 */
export function startGlbPreload(opts?: {
  /** Pause between models so the main thread can breathe (ms). Default 140. */
  gapMs?: number;
  /** On mobile / low-RAM devices, only preload the 6 starter farm assets at boot; others stream on demand. */
  essentialOnly?: boolean;
  /** Called after each model finishes: (completed, total). */
  onProgress?: (completed: number, total: number, label: string) => void;
}): void {
  if (started) return;
  started = true;
  const gapMs = opts?.gapMs ?? 140;
  const steps = opts?.essentialOnly ? PRELOAD_STEPS.slice(0, 6) : PRELOAD_STEPS;
  const total = steps.length;

  void (async () => {
    let done = 0;
    for (const step of steps) {
      try {
        await step.run();
      } catch {
        // Individual preload failures are non-fatal; the loader will retry on demand.
      }
      done += 1;
      opts?.onProgress?.(done, total, step.label);
      if (done < total) {
        await new Promise((r) => setTimeout(r, gapMs));
      }
    }
  })();
}
