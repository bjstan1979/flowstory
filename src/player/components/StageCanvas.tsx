import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ActSpec, TourStepSpec } from '../../schema/explainer';
import { StationArt } from './StationArt';
import { Route, Workflow, Plus, Minus } from 'lucide-react';
import { MetaphorIcon } from '../icons';
import {
  diagramLabelWidth,
  computeActLayout,
  type PositionedEdge,
  type PositionedStation,
} from '../layout';
import { PALETTE } from '../theme';
import { useLang, useUI } from '../../shared/i18n';

interface StageCanvasProps {
  scene: boolean;
  setScene: (value: boolean) => void;
  act: ActSpec;
  currentStep: TourStepSpec;
  stepProgress: number;
  xrayMode: boolean;
  resetSignal: number;
  onSelectStation: (stationId: string) => void;
}

interface CameraState {
  tx: number;
  ty: number;
  scale: number;
}

function computeCameraTarget(
  viewportW: number,
  viewportH: number,
  layoutWidth: number,
  layoutHeight: number,
  stationMap: Record<string, PositionedStation>,
  edgeMap: Record<string, PositionedEdge>,
  step: TourStepSpec,
  scene: boolean,
): CameraState {
  const safeW = Math.max(viewportW, 1);
  const safeH = Math.max(viewportH, 1);
  const fitScale = Math.min(
    (safeW - 22) / layoutWidth,
    (safeH - 24) / layoutHeight,
    // Let a projector or a large monitor use its extra room.
    Math.max(scene ? 1.32 : 1.05, Math.min(safeW / 1150, safeH / 640)),
  );

  const centerBox = (boxX: number, boxY: number, boxW: number, boxH: number, maxScale: number) => {
    const scale = Math.max(0.1, Math.min(maxScale, (safeW - 24) / boxW, (safeH - 24) / boxH));
    const cx = boxX + boxW / 2;
    const cy = boxY + boxH / 2;
    return {
      scale,
      tx: safeW / 2 - cx * scale,
      ty: safeH / 2 - cy * scale,
    };
  };

  const { focus } = step;

  if (focus.type === 'station' && focus.stationId && stationMap[focus.stationId]) {
    const st = stationMap[focus.stationId];
    return centerBox(st.x - 100, st.y - 70, st.width + 200, st.height + 140, scene ? 1.6 : 1.18);
  }

  if (focus.type === 'zoom_station' && focus.stationId && stationMap[focus.stationId]) {
    const st = stationMap[focus.stationId];
    // Shift slightly left so the zoom principle drawer on the right never covers it
    const scale = Math.max(
      0.65,
      Math.min(1.22, (safeW - 140) / (st.width + 260), (safeH - 120) / (st.height + 160)),
    );
    const offsetForDrawer = safeW > 860 ? -150 : 0;
    return {
      scale,
      tx: safeW / 2 + offsetForDrawer - st.cx * scale,
      ty: safeH / 2 - st.cy * scale,
    };
  }

  if (focus.type === 'edge' && focus.edgeId && edgeMap[focus.edgeId]) {
    const pe = edgeMap[focus.edgeId];
    const fromSt = stationMap[pe.edge.from];
    const toSt = stationMap[pe.edge.to];
    if (fromSt && toSt) {
      const padding = scene && safeW < 680 ? 8 : 60;
      const minX = Math.min(fromSt.x, toSt.x) - padding;
      const minY = Math.min(fromSt.y, toSt.y) - padding;
      const maxX = Math.max(fromSt.x + fromSt.width, toSt.x + toSt.width) + padding;
      const maxY = Math.max(fromSt.y + fromSt.height, toSt.y + toSt.height) + padding;
      return centerBox(minX, minY, maxX - minX, maxY - minY, scene ? 1.42 : 1.08);
    }
  }

  // overview
  const scale = Math.max(0.04, fitScale);
  return {
    scale,
    tx: (safeW - layoutWidth * scale) / 2,
    ty: (safeH - layoutHeight * scale) / 2,
  };
}

export const StageCanvas: React.FC<StageCanvasProps> = ({
  act,
  currentStep,
  stepProgress,
  xrayMode,
  resetSignal,
  onSelectStation,
  scene,
  setScene,
}) => {
  const lang = useLang();
  const t = useUI();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pathRefs = useRef<Record<string, SVGPathElement | null>>({});

  const [viewport, setViewport] = useState({ width: 1080, height: 600 });
  const [manualOffset, setManualOffset] = useState<{ dx: number; dy: number; scaleMul: number }>({
    dx: 0,
    dy: 0,
    scaleMul: 1,
  });
  const [isDragging, setIsDragging] = useState(false);
  const dragOrigin = useRef<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const [packetPos, setPacketPos] = useState<{ x: number; y: number } | null>(null);

  const vertical = viewport.width < 680 && viewport.height > viewport.width;
  const mode = !scene ? (vertical ? 'vertical' : 'diagram') : vertical ? 'portrait' : 'scene';
  const layout = useMemo(() => computeActLayout(act, mode, lang), [act, mode, lang]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      setViewport({ width: el.clientWidth, height: el.clientHeight });
    };
    updateSize();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateSize);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  // Reset manual camera adjustment whenever step, act, or explicit reset changes
  useEffect(() => {
    setManualOffset({ dx: 0, dy: 0, scaleMul: 1 });
  }, [act.id, currentStep.id, resetSignal, mode]);

  const baseCamera = useMemo(
    () =>
      computeCameraTarget(
        viewport.width,
        Math.max(1, viewport.height - 60),
        layout.width,
        layout.height,
        layout.stationMap,
        layout.edgeMap,
        currentStep,
        scene,
      ),
    [viewport.width, viewport.height, layout, currentStep, scene],
  );

  const shot = scene ? currentStep.scene : undefined;
  const entry = shot === 'pack_html';
  const single = shot && !entry && shot !== 'open_html';
  const reduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const arrange = scene && shot === 'arrange' && !reduced && stepProgress > 0 && stepProgress < 0.65;
  const routing = scene && shot === 'routes' && stepProgress > 0 && stepProgress < 0.99;
  const branch = stepProgress < 0.4 ? 'normal' : stepProgress < 0.71 ? 'fallback' : 'async';
  const route = routing ? act.edges.find((e) => e.kind === branch) : undefined;
  const stationId =
    currentStep.focus.stationId ?? layout.edgeMap[currentStep.focus.edgeId ?? '']?.edge.to;
  const target = stationId && layout.stationMap[stationId];
  let camera = baseCamera;
  if (shot && target) {
    const fit = computeCameraTarget(
      viewport.width,
      Math.max(1, viewport.height - 60),
      layout.width,
      layout.height,
      layout.stationMap,
      layout.edgeMap,
      { ...currentStep, focus: { type: 'overview' } },
      scene,
    );
    const t = single
      ? Math.min(1, stepProgress / 0.14, (1 - stepProgress) / 0.11)
      : Math.min(1, (entry ? stepProgress : 1 - stepProgress) / 0.2);
    const blend = reduced ? 0 : t * t * (3 - 2 * t);
    const close = Math.min(viewport.width / 210, viewport.height / 235, 2.5);
    camera = {
      scale: fit.scale + (close - fit.scale) * blend,
      tx: fit.tx + (viewport.width / 2 - target.cx * close - fit.tx) * blend,
      ty: fit.ty + ((viewport.height - 60) / 2 - target.cy * close - fit.ty) * blend,
    };
  }
  const activeScale = camera.scale * manualOffset.scaleMul;
  const activeTx =
    viewport.width / 2 + (camera.tx - viewport.width / 2) * manualOffset.scaleMul + manualOffset.dx;
  const activeTy =
    viewport.height / 2 +
    20 +
    (camera.ty - (viewport.height - 60) / 2) * manualOffset.scaleMul +
    manualOffset.dy;

  const activeEdgeId = !shot && currentStep.focus.type === 'edge' ? currentStep.focus.edgeId : undefined;
  const activeStationId =
    !shot && (currentStep.focus.type === 'station' || currentStep.focus.type === 'zoom_station')
      ? currentStep.focus.stationId
      : undefined;

  // Calculate glowing data packet coordinates along active edge path
  useEffect(() => {
    if (!activeEdgeId) {
      setPacketPos(null);
      return;
    }
    const pathEl = pathRefs.current[activeEdgeId];
    if (!pathEl) {
      setPacketPos(null);
      return;
    }
    try {
      const total = pathEl.getTotalLength();
      if (total > 0) {
        const clamped = Math.max(0.03, Math.min(0.97, stepProgress));
        const inset = scene ? Math.min(total * 0.32, mode === 'portrait' ? 52 : 78) : 0;
        const pt = pathEl.getPointAtLength(inset + clamped * (total - 2 * inset));
        setPacketPos({ x: pt.x, y: pt.y });
      }
    } catch {
      setPacketPos(null);
    }
  }, [activeEdgeId, stepProgress, layout, mode, scene]);

  const activeEdge = activeEdgeId ? layout.edgeMap[activeEdgeId]?.edge : undefined;
  const packetLabel = currentStep.packetText ?? activeEdge?.packetLabel ?? activeEdge?.label;
  const hasFallbackEdge = !scene && act.edges.some((e) => e.kind === 'fallback');
  const hasAsyncEdge = !scene && act.edges.some((e) => e.kind === 'async');

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) {
      return;
    }
    setIsDragging(true);
    dragOrigin.current = {
      x: e.clientX,
      y: e.clientY,
      dx: manualOffset.dx,
      dy: manualOffset.dy,
    };
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // ignore if pointer capture is unavailable
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragOrigin.current) return;
    const origin = dragOrigin.current;
    setManualOffset((prev) => ({
      ...prev,
      dx: origin.dx + (e.clientX - origin.x),
      dy: origin.dy + (e.clientY - origin.y),
    }));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDragging) {
      setIsDragging(false);
      dragOrigin.current = null;
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // ignore if not captured
      }
    }
  };

  const zoom = (factor: number) => {
    setManualOffset((prev) => ({
      ...prev,
      scaleMul: Math.max(0.45, Math.min(2.5 / baseCamera.scale, prev.scaleMul * factor)),
    }));
  };

  return (
    <div
      ref={containerRef}
      data-compact={!scene && activeScale < 0.69 && !xrayMode}
      className={`fs-stage fs-${scene ? mode : 'diagram'} ${isDragging ? 'is-dragging' : ''}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onLostPointerCapture={handlePointerUp}
      onWheel={(e) => zoom(e.deltaY > 0 ? 0.92 : 1.08)}
    >
      {mode === 'portrait' && activeEdgeId && packetLabel && (
        <div className="fs-packet-pill" style={{ left: '50%', top: 94 }}>
          {packetLabel}
        </div>
      )}
      {route && <div className="route-hint">{route.label}</div>}
      <div className="fs-act-banner">
        <span className="fs-act-banner-sub">{act.subtitle}</span>
        <div className="fs-view-tools">
          <button aria-pressed={scene} onClick={() => setScene(true)}>
            <Route size={16} />
            {t.sceneView}
          </button>
          <button aria-pressed={!scene} onClick={() => setScene(false)}>
            <Workflow size={16} />
            {t.flowchartView}
          </button>
          <button aria-label={lang==='en'?'Zoom out':'缩小'} onClick={() => zoom(0.8)}>
            <Minus size={16} />
          </button>
          <button aria-label={lang==='en'?'Zoom in':'放大'} onClick={() => zoom(1.25)}>
            <Plus size={16} />
          </button>
        </div>
      </div>

      <div
        className={`fs-world ${isDragging || shot ? 'no-transition' : ''}`}
        style={{
          width: layout.width,
          height: layout.height,
          transform: `translate3d(${activeTx}px, ${activeTy}px, 0) scale(${activeScale})`,
        }}
      >
        {/* Swimlane background bands */}
        {layout.lanes.map((item) => {
          const pal = PALETTE[item.lane.color];
          return (
            <div
              key={item.lane.id}
              className="fs-lane"
              style={{
                left: item.x,
                top: item.y,
                width: item.width,
                height: item.height,
                backgroundColor: pal.laneBg,
                borderColor: pal.border,
              }}
            >
              <span
                className="fs-lane-label"
                style={{ color: pal.badgeText, backgroundColor: pal.badgeBg }}
              >
                {item.lane.label}
              </span>
            </div>
          );
        })}

        {/* SVG edges + moving glowing packet */}
        <svg
          className="fs-edges-svg"
          style={{ opacity: arrange ? Math.min(1, Math.max(0, (stepProgress - 0.36) * 4)) : 1 }}
          width={layout.width}
          height={layout.height}
          viewBox={`0 0 ${layout.width} ${layout.height}`}
        >
          <defs>
            <marker
              id="fs-arrow-normal"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#64748B" />
            </marker>
            <marker
              id="fs-arrow-fallback"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#D97706" />
            </marker>
            <marker
              id="fs-arrow-async"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#0284C7" />
            </marker>
            <marker
              id="fs-arrow-active"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="8"
              markerHeight="8"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#E85D04" />
            </marker>
            <filter id="fs-packet-glow" x="-40%" y="-40%" width="180%" height="180%">
              <feDropShadow dx="0" dy="3" stdDeviation="4" floodColor="#E85D04" floodOpacity="0.45" />
            </filter>
          </defs>

          {layout.edges.map((pe) => {
            const isActive = pe.edge.id === activeEdgeId || (routing && pe.edge.kind === branch);
            const isFallback = pe.edge.kind === 'fallback';
            const isAsync = pe.edge.kind === 'async';
            if (scene) {
              const start = pe.points[0];
              const end = pe.points[pe.points.length - 1];
              const angle = (Math.atan2(end.y - start.y, end.x - start.x) * 180) / Math.PI;
              const color = isActive ? '#ec6526' : isFallback ? '#be8428' : '#7992b6';
              return (
                <g key={pe.edge.id}>
                  <path d={pe.pathD} stroke="white" strokeWidth="15" fill="none" />
                  <path
                    ref={(el) => {
                      pathRefs.current[pe.edge.id] = el;
                    }}
                    d={pe.pathD}
                    stroke={color}
                    strokeWidth="8"
                    fill="none"
                    strokeOpacity={isActive ? 1 : 0.65}
                  />
                  <path
                    d={pe.pathD}
                    stroke="white"
                    strokeWidth="2.5"
                    strokeDashoffset={isActive && routing && !reduced ? -320 * stepProgress : undefined}
                    strokeDasharray={isAsync || isFallback ? '3 9' : '9 7'}
                    fill="none"
                  />
                  <path
                    d="M-4 -6 3 0 -4 6"
                    stroke={color}
                    strokeWidth="4"
                    fill="none"
                    transform={`translate(${pe.labelX} ${pe.labelY}) rotate(${angle})`}
                  />
                </g>
              );
            }
            const strokeColor = isActive
              ? '#E85D04'
              : isFallback
                ? '#D97706'
                : isAsync
                  ? '#0284C7'
                  : '#64748B';
            const markerId = isActive
              ? 'url(#fs-arrow-active)'
              : isFallback
                ? 'url(#fs-arrow-fallback)'
                : isAsync
                  ? 'url(#fs-arrow-async)'
                  : 'url(#fs-arrow-normal)';
            return (
              <g key={pe.edge.id} className={isActive ? 'fs-edge-active' : 'fs-edge-idle'}>
                {isActive && (
                  <path
                    d={pe.pathD}
                    fill="none"
                    stroke="rgba(232, 93, 4, 0.22)"
                    strokeWidth={11}
                    strokeLinecap="round"
                  />
                )}
                <path
                  ref={(node) => {
                    pathRefs.current[pe.edge.id] = node;
                  }}
                  d={pe.pathD}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={isActive ? 3.6 : isFallback || isAsync ? 2.3 : 2.6}
                  strokeDasharray={isActive ? '10 6' : isFallback ? '7 5' : isAsync ? '3 5' : undefined}
                  strokeLinecap="round"
                  markerEnd={markerId}
                />
              </g>
            );
          })}

          {!scene && activeEdgeId && packetPos && (
            <g transform={`translate(${packetPos.x}, ${packetPos.y})`} filter="url(#fs-packet-glow)">
              <circle r="11" fill="#E85D04" stroke="#FFFDF9" strokeWidth="3" />
              <circle r="4" fill="#FFFDF9" />
            </g>
          )}
        </svg>

        {/* Edge labels */}
        {(!scene || xrayMode) &&
          layout.edges.map((pe) => {
            const isActive = pe.edge.id === activeEdgeId;
            return (
              <div
                key={`${pe.edge.id}-label`}
                className={`fs-edge-label ${isActive ? 'is-active' : ''}`}
                title={[pe.edge.label, xrayMode && pe.edge.sourceRefs?.[0]?.file]
                  .filter(Boolean)
                  .join(' · ')}
                data-kind={pe.edge.kind}
                style={{
                  maxWidth: scene ? undefined : diagramLabelWidth(pe.edge.label),
                  left: pe.labelX,
                  top: pe.labelY,
                }}
              >
                <span>{pe.edge.label}</span>
                {xrayMode && pe.edge.sourceRefs && pe.edge.sourceRefs.length > 0 && (
                  <code className="fs-xray-inline">
                    {pe.edge.sourceRefs[0].file}
                    {pe.edge.sourceRefs[0].symbol ? `#${pe.edge.sourceRefs[0].symbol}` : ''}
                  </code>
                )}
              </div>
            );
          })}

        {scene && activeEdgeId && packetPos && (
          <div className="fs-delivery" style={{ left: packetPos.x, top: packetPos.y }} />
        )}
        {/* Moving packet text badge */}
        {mode !== 'portrait' && activeEdgeId && packetPos && packetLabel && (
          <div
            className="fs-packet-pill"
            style={{
              left: packetPos.x,
              top: packetPos.y - 28,
            }}
          >
            {packetLabel}
          </div>
        )}

        {/* Station cards */}
        {layout.stations.map((ps, index) => {
          const { station } = ps;
          const pal = PALETTE[station.color];
          const isActive = station.id === activeStationId;
          const isDimmed =
            !shot &&
            currentStep.focus.type !== 'overview' &&
            !isActive &&
            (!activeEdge || (activeEdge.from !== station.id && activeEdge.to !== station.id));

          // Fan a stack of stations out to the actual Dagre coordinates.
          const t = arrange
            ? Math.min(1, Math.max(0, (stepProgress - (index / layout.stations.length) * 0.26) / 0.31))
            : 1;
          const offset = (1 - t) ** 3;
          const spread = (index - (layout.stations.length - 1) / 2) * 14;
          if (scene)
            return (
              <button
                key={station.id}
                type="button"
                className={`fs-stop ${isActive ? 'is-active' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                style={{
                  left: ps.x + offset * (layout.width / 2 - ps.cx + spread),
                  top: ps.y + offset * (layout.height / 2 - ps.cy + spread * 0.4),
                  transform: arrange
                    ? `rotate(${offset * spread * 0.4}deg) scale(${1 - offset * 0.25})`
                    : undefined,
                  width: ps.width,
                  height: ps.height,
                  color: pal.badgeText,
                }}
                title={station.summary}
                onClick={() => onSelectStation(station.id)}
              >
                <StationArt station={station} />
                <strong>
                  <small style={{ background: pal.badgeText }}>
                    {String(index + 1).padStart(2, '0')}
                  </small>
                  {station.metaphorTitle}
                </strong>
                <span>{(isActive && currentStep.highlightNote) || station.roleBadge}</span>
                {xrayMode && station.sourceRefs?.[0] && <code>{station.sourceRefs[0].file}</code>}
              </button>
            );

          const meta = ps.diagramMeta;
          const kind = meta?.kind ?? 'process';
          const orderNum = String(meta?.order ?? index + 1).padStart(2, '0');

          return (
            <button
              key={station.id}
              type="button"
              className={`fs-station-card fs-diag-node fs-diag-${kind} ${isActive ? 'is-active' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
              title={station.metaphorTitle + ' · ' + station.summary}
              data-node-kind={kind}
              style={
                {
                  left: ps.x,
                  top: ps.y,
                  width: ps.width,
                  height: ps.height,
                  borderColor: isActive ? pal.accent : pal.border,
                  '--node-accent': pal.accent,
                  '--node-tint': pal.tint,
                  '--node-border': pal.border,
                  '--node-badge-bg': pal.badgeBg,
                  '--node-badge-text': pal.badgeText,
                } as React.CSSProperties
              }
              onClick={() => onSelectStation(station.id)}
            >
              {kind === 'decision' && (
                <svg
                  className="fs-diag-shape-svg"
                  viewBox="0 0 258 126"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    className="fs-diag-shape-body"
                    d="M 28 3 L 230 3 Q 238 3 243 10 L 253 26 Q 256 32 256 38 L 256 88 Q 256 94 253 100 L 243 116 Q 238 123 230 123 L 28 123 Q 20 123 15 116 L 5 100 Q 2 94 2 88 L 2 38 Q 2 32 5 26 L 15 10 Q 20 3 28 3 Z"
                  />
                </svg>
              )}
              {kind === 'storage' && (
                <svg
                  className="fs-diag-shape-svg"
                  viewBox="0 0 248 132"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    className="fs-diag-shape-body"
                    d="M 2 15 L 2 115 C 2 124 57 130 124 130 C 191 130 246 124 246 115 L 246 15 Z"
                  />
                  <ellipse className="fs-diag-storage-lid" cx="124" cy="15" rx="122" ry="12" />
                  <path
                    className="fs-diag-storage-rim"
                    d="M 2 24 C 2 32 57 38 124 38 C 191 38 246 32 246 24"
                  />
                </svg>
              )}

              <div className="fs-diag-content">
                <div className="fs-diag-meta">
                  <span className="fs-diag-order" style={{ backgroundColor: pal.badgeText }}>
                    {orderNum}
                  </span>
                  <span
                    className="fs-role-badge"
                    style={{ backgroundColor: pal.badgeBg, color: pal.badgeText }}
                  >
                    {station.roleBadge}
                  </span>
                  {meta?.tag && <span className="fs-diag-kind-tag">{meta.tag}</span>}
                </div>

                <div className="fs-diag-title-row">
                  <span className="fs-station-icon" style={{ backgroundColor: pal.tint }}>
                    <MetaphorIcon name={station.icon} accent={pal.accent} tint={pal.tint} size={20} />
                  </span>
                  <h3 className="fs-station-name">{station.metaphorTitle}</h3>
                </div>

                <p className="fs-station-summary">{station.summary}</p>

                {xrayMode && station.sourceRefs && station.sourceRefs.length > 0 && (
                  <div className="fs-xray-chip-row">
                    {station.sourceRefs.slice(0, 2).map((ref, idx) => (
                      <code key={idx} className="fs-xray-chip">
                        {ref.file}
                        {ref.symbol ? ` · ${ref.symbol}` : ''}
                      </code>
                    ))}
                  </div>
                )}
              </div>

              {isActive && currentStep.highlightNote && (
                <div className="fs-callout-pill" style={{ backgroundColor: pal.accent }}>
                  {currentStep.highlightNote}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {!scene && (
        <aside className="fs-diag-legend" aria-label={t.legendAria}>
          <span className="fs-diag-legend-item">
            <i className="fs-legend-line is-normal" />
            {act.relation === 'dependency' ? t.legendDepends : t.legendMain}
          </span>
          {hasFallbackEdge && (
            <span className="fs-diag-legend-item">
              <i className="fs-legend-line is-fallback" />
              {t.legendFallback}
            </span>
          )}
          {hasAsyncEdge && (
            <span className="fs-diag-legend-item">
              <i className="fs-legend-line is-async" />
              {t.legendAsync}
            </span>
          )}
          <span className="fs-diag-legend-tip">{t.legendTip}</span>
        </aside>
      )}
    </div>
  );
};
