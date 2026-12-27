import { useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Ruler, X } from 'lucide-react';
import {
  AnimationState,
  CameraPreset,
  StageView,
  WrightSceneController,
  createWrightScene,
} from './wrightFlyer/createWrightScene';
import { DimensionRow } from './wrightFlyer/specs';

const STAGE_LABELS: Record<StageView, string> = {
  1: 'Frame & wings',
  2: 'Engine, chains & props',
  3: 'Orville & Wilbur',
  4: 'Full 1903 scene',
};

const CAMERA_BUTTONS: { id: CameraPreset; label: string; hint: string }[] = [
  { id: 'front', label: 'Front', hint: 'Orthographic (+X)' },
  { id: 'side', label: 'Side', hint: 'Orthographic (+Z)' },
  { id: 'top', label: 'Top', hint: 'Orthographic (+Y)' },
  { id: 'photo1903', label: '1903 Photo', hint: 'Perspective view' },
];

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<WrightSceneController | null>(null);

  const [preset, setPreset] = useState<CameraPreset>('photo1903');
  const [stage, setStage] = useState<StageView>(4);
  const [showDims, setShowDims] = useState(false);
  const [rows, setRows] = useState<DimensionRow[]>([]);
  const [anim, setAnim] = useState<AnimationState>({
    playing: false,
    elapsed: 0,
    distance: 0,
    altitude: 0.6,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const controller = createWrightScene(
      canvas,
      (state) => setAnim(state),
      (p) => setPreset(p),
    );
    controllerRef.current = controller;
    setRows(controller.measureDimensions());

    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
  }, []);

  const handlePreset = (p: CameraPreset) => {
    controllerRef.current?.setCameraPreset(p);
  };

  const handleStage = (s: StageView) => {
    setStage(s);
    controllerRef.current?.setStageView(s);
    if (controllerRef.current) {
      setRows(controllerRef.current.measureDimensions());
    }
  };

  const handleToggleDims = () => {
    const next = !showDims;
    if (next && controllerRef.current) {
      setRows(controllerRef.current.measureDimensions());
    }
    setShowDims(next);
  };

  const handleTakeoff = () => {
    if (stage < 4) {
      setStage(4);
      controllerRef.current?.setStageView(4);
    }
    controllerRef.current?.toggleTakeoff();
  };

  const handleReset = () => {
    setStage(4);
    controllerRef.current?.setStageView(4);
    controllerRef.current?.resetScene();
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-stone-800 select-none">
      {/* Full-viewport Babylon.js WebGL Canvas */}
      <canvas
        ref={canvasRef}
        className="block h-full w-full outline-none touch-none"
        aria-label="Interactive 3D scene of the 1903 Wright Flyer at Kill Devil Hills"
      />

      {/* Top-Left Title & Unboxed Archival Metadata */}
      <header className="pointer-events-none fixed top-5 left-6 z-10 max-w-md">
        <h1
          className="text-2xl font-semibold tracking-tight text-stone-950/90 drop-shadow-[0_1px_8px_rgba(255,255,255,0.65)]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          1903 Wright Flyer
        </h1>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs font-medium text-stone-900/75 drop-shadow-[0_1px_6px_rgba(255,255,255,0.6)]">
          <span>Kill Devil Hills, NC</span>
          <span aria-hidden="true">·</span>
          <span>17 December 1903</span>
          <span aria-hidden="true">·</span>
          <span>10:35 a.m.</span>
        </p>
      </header>

      {/* Top-Right Dimensions Drawer Toggle */}
      <div className="fixed top-5 right-6 z-20 flex items-center gap-2">
        <button
          type="button"
          onClick={handleToggleDims}
          className={`flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium whitespace-nowrap backdrop-blur-md transition-colors cursor-pointer ${
            showDims
              ? 'border-amber-600/60 bg-stone-950/85 text-amber-200'
              : 'border-white/15 bg-stone-950/70 text-stone-100 hover:bg-stone-950/85'
          }`}
        >
          <Ruler className="h-3.5 w-3.5" />
          Dimensions
        </button>
      </div>

      {/* Measured vs Target Dimensions Drawer */}
      {showDims && (
        <aside className="fixed top-16 right-6 z-20 w-[23rem] max-h-[calc(100vh-8.5rem)] overflow-y-auto rounded-xl border border-white/12 bg-stone-950/85 p-4 text-stone-100 shadow-2xl backdrop-blur-md">
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <div>
              <h2 className="text-sm font-semibold text-stone-100">Measured vs target</h2>
              <p className="text-[11px] text-stone-400">
                Stage {stage}: {STAGE_LABELS[stage]} · 1 unit = 1 m
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowDims(false)}
              className="rounded-md p-1 text-stone-400 hover:bg-white/10 hover:text-stone-100 cursor-pointer"
              aria-label="Close dimensions panel"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-[11px]">
              <thead>
                <tr className="border-b border-white/10 text-stone-400">
                  <th className="py-1.5 pr-2 font-medium">Dimension</th>
                  <th className="py-1.5 px-1.5 font-medium text-right">Measured</th>
                  <th className="py-1.5 px-1.5 font-medium text-right">Target</th>
                  <th className="py-1.5 pl-1.5 font-medium text-right">Δ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 font-mono tabular-nums">
                {rows
                  .filter((r) => r.stage <= stage)
                  .map((r) => (
                    <tr key={r.part} className="text-stone-200">
                      <td className="py-1.5 pr-2 font-sans text-stone-300">{r.part}</td>
                      <td className="py-1.5 px-1.5 text-right">{r.measured}</td>
                      <td className="py-1.5 px-1.5 text-right text-stone-400">{r.target}</td>
                      <td
                        className={`py-1.5 pl-1.5 text-right ${
                          r.ok ? 'text-emerald-300/90' : 'text-amber-300'
                        }`}
                      >
                        {r.delta}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          <div className="mt-3 border-t border-white/10 pt-2.5 text-[11px] leading-relaxed text-stone-400">
            <p className="font-medium text-stone-300">Historical corrections vs reference image</p>
            <p className="mt-1">
              Single 18.3 m wooden monorail with metal top strip (not a two-rail track), no flag,
              two camp sheds ~30 m away, Flyer ~60 cm above sand, and Wilbur just releasing the right
              wingtip.
            </p>
          </div>
        </aside>
      )}

      {/* Live Take-off Readout (shown only during or after playback) */}
      {(anim.playing || anim.elapsed > 0) && (
        <div className="pointer-events-none fixed bottom-20 left-1/2 z-10 -translate-x-1/2 rounded-lg border border-white/12 bg-stone-950/75 px-4 py-1.5 text-xs text-stone-200 backdrop-blur-md">
          <span className="font-mono tabular-nums">
            {anim.elapsed.toFixed(1)} / 12.0 s
          </span>
          <span className="mx-2 text-stone-500" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {anim.distance.toFixed(1)} / 36.6 m
          </span>
          <span className="mx-2 text-stone-500" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {anim.altitude.toFixed(2)} m alt
          </span>
        </div>
      )}

      {/* Bottom Control Dock: Camera Presets · Take-off · Stage Selector */}
      <nav
        aria-label="Scene controls"
        className="fixed bottom-5 left-1/2 z-20 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-1 overflow-x-auto rounded-xl border border-white/12 bg-stone-950/78 p-1.5 text-stone-100 shadow-2xl backdrop-blur-md"
      >
        {/* Camera Views */}
        <div className="flex items-center gap-0.5">
          {CAMERA_BUTTONS.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => handlePreset(b.id)}
              title={b.hint}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                preset === b.id
                  ? 'bg-white/16 text-white'
                  : 'text-stone-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>

        <span className="mx-1 h-5 w-px bg-white/15 shrink-0" aria-hidden="true" />

        {/* Take-off Animation & Reset */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleTakeoff}
            className="flex items-center gap-1.5 rounded-lg bg-[#b8894c] px-3.5 py-1.5 text-xs font-semibold text-stone-950 whitespace-nowrap shrink-0 transition-colors hover:bg-[#c8995a] cursor-pointer"
          >
            {anim.playing ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                Pause
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                Take-off
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleReset}
            title="Reset to 1903 photo pose"
            aria-label="Reset scene"
            className="rounded-lg p-1.5 text-stone-300 hover:bg-white/10 hover:text-white shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        <span className="mx-1 h-5 w-px bg-white/15 shrink-0" aria-hidden="true" />

        {/* Stage Isolation Switcher */}
        <div className="flex items-center gap-0.5 pr-0.5" role="group" aria-label="Build stages">
          {([1, 2, 3, 4] as StageView[]).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => handleStage(s)}
              title={`Stage ${s}: ${STAGE_LABELS[s]}`}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                stage === s
                  ? 'bg-white/16 text-amber-200'
                  : 'text-stone-400 hover:bg-white/8 hover:text-stone-100'
              }`}
            >
              S{s}
            </button>
          ))}
        </div>
      </nav>

      {/* Subtle corner interaction hint */}
      <p className="pointer-events-none fixed right-6 bottom-6 z-10 hidden text-[11px] text-stone-900/55 lg:block">
        Drag to orbit · Scroll to zoom · Right-drag to pan
      </p>
    </div>
  );
}
