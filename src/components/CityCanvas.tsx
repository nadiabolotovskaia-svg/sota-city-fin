import React, { useEffect, useRef } from 'react';
import {
  CATEGORY_ACCENTS,
  CITY_CONFIG,
  Category,
  ChannelProfile,
} from '../config/cityConfig';
import {
  CameraState,
  EDGE_TO_DIR,
  OwnerCluster,
  SpiralGridData,
  coordKey,
  pixelToAxial,
} from '../utils/hexGrid';

const MAX_ZOOM = 3.5;
const INITIAL_ZOOM = 0.85;

export interface HoveredCellInfo {
  profile: ChannelProfile;
  x: number;
  y: number;
}

interface CityCanvasProps {
  grid: SpiralGridData;
  unlockedCount: number;
  cellToProfile: Map<number, ChannelProfile>;
  clusters: OwnerCluster[];
  activeCategory: Category | 'Все';
  selectedCellId: number | null;
  multiSelectMode: boolean;
  multiSelectedIds: Set<number>;
  recenterNonce: number;
  focusTarget?: { cellId: number; nonce: number } | null;
  hidePendingPhotos?: boolean;
  adminDeleteMode?: boolean;
  selectedForDeletionIds?: Set<number>;
  ariaLabel?: string;
  onSelectCell: (cellId: number) => void;
  onHoverProfile?: (info: HoveredCellInfo | null) => void;
}

export const CityCanvas: React.FC<CityCanvasProps> = ({
  grid,
  unlockedCount,
  cellToProfile,
  clusters,
  activeCategory,
  selectedCellId,
  multiSelectMode,
  multiSelectedIds,
  recenterNonce,
  focusTarget,
  hidePendingPhotos = true,
  adminDeleteMode = false,
  selectedForDeletionIds,
  ariaLabel = 'Интерактивная карта города Сота Сити',
  onSelectCell,
  onHoverProfile,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraRef = useRef<CameraState>({ x: 0, y: 0, scale: INITIAL_ZOOM });
  const targetCameraRef = useRef<CameraState | null>(null);
  const velocityRef = useRef<{ vx: number; vy: number }>({ vx: 0, vy: 0 });
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const scheduleDrawRef = useRef<() => void>(() => {});
  const emptySetRef = useRef<Set<number>>(new Set());

  const propsRef = useRef({
    grid,
    unlockedCount,
    cellToProfile,
    clusters,
    activeCategory,
    selectedCellId,
    multiSelectMode,
    multiSelectedIds,
    hidePendingPhotos,
    adminDeleteMode,
    selectedForDeletionIds: selectedForDeletionIds ?? emptySetRef.current,
    onSelectCell,
    onHoverProfile,
  });
  propsRef.current = {
    grid,
    unlockedCount,
    cellToProfile,
    clusters,
    activeCategory,
    selectedCellId,
    multiSelectMode,
    multiSelectedIds,
    hidePendingPhotos,
    adminDeleteMode,
    selectedForDeletionIds: selectedForDeletionIds ?? emptySetRef.current,
    onSelectCell,
    onHoverProfile,
  };

  useEffect(() => {
    scheduleDrawRef.current();
  }, [
    unlockedCount,
    cellToProfile,
    clusters,
    activeCategory,
    selectedCellId,
    multiSelectMode,
    multiSelectedIds,
    hidePendingPhotos,
    adminDeleteMode,
    selectedForDeletionIds,
  ]);

  // Smooth recenter to Founder cell #0 at INITIAL_ZOOM
  useEffect(() => {
    if (recenterNonce > 0) {
      targetCameraRef.current = { x: 0, y: 0, scale: INITIAL_ZOOM };
      velocityRef.current = { vx: 0, vy: 0 };
      scheduleDrawRef.current();
    }
  }, [recenterNonce]);

  // Smooth fly to a specific cell (search result or "Моя сота")
  useEffect(() => {
    if (!focusTarget) return;
    const cell = propsRef.current.grid.cells[focusTarget.cellId];
    if (!cell) return;

    const cluster = propsRef.current.clusters.find((cl) =>
      cl.cells.some((c) => c.id === focusTarget.cellId)
    );
    const targetX = cluster ? cluster.centerX : cell.x;
    const targetY = cluster ? cluster.centerY : cell.y;

    targetCameraRef.current = {
      x: targetX,
      y: targetY,
      scale: Math.min(MAX_ZOOM, Math.max(cameraRef.current.scale, 1.2)),
    };
    velocityRef.current = { vx: 0, vy: 0 };
    scheduleDrawRef.current();
  }, [focusTarget]);

  // Preload images when profiles update
  useEffect(() => {
    const cache = imageCacheRef.current;
    for (const cluster of clusters) {
      const rawSrc = cluster.profile.clusterPhotoUrl || cluster.profile.avatarUrl;
      const src = rawSrc ? rawSrc.trim() : '';
      if (src && !cache.has(src)) {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
          scheduleDrawRef.current();
        };
        img.src = src;
        cache.set(src, img);
      }
    }
  }, [clusters]);

  // Main render + gesture loop (camera state lives strictly in refs)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) return;
    const ctx: CanvasRenderingContext2D = context;

    let rafId = 0;
    let frameScheduled = false;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let minZoom = 0.05;

    // Reusable buffer for visible cell IDs (zero GC allocation per frame)
    const visibleBuffer: number[] = [];

    const drawPrecomputedHex = (v: Float32Array) => {
      ctx.moveTo(v[0], v[1]);
      ctx.lineTo(v[2], v[3]);
      ctx.lineTo(v[4], v[5]);
      ctx.lineTo(v[6], v[7]);
      ctx.lineTo(v[8], v[9]);
      ctx.lineTo(v[10], v[11]);
      ctx.closePath();
    };

    let scheduleDraw = () => {};

    const drawFrame = () => {
      frameScheduled = false;
      const cam = cameraRef.current;
      let needsAnotherFrame = false;

      if (targetCameraRef.current) {
        const t = targetCameraRef.current;
        cam.x += (t.x - cam.x) * 0.18;
        cam.y += (t.y - cam.y) * 0.18;
        cam.scale += (t.scale - cam.scale) * 0.18;
        if (
          Math.abs(t.x - cam.x) < 0.4 &&
          Math.abs(t.y - cam.y) < 0.4 &&
          Math.abs(t.scale - cam.scale) < 0.005
        ) {
          cam.x = t.x;
          cam.y = t.y;
          cam.scale = t.scale;
          targetCameraRef.current = null;
        } else {
          needsAnotherFrame = true;
        }
      }

      const vel = velocityRef.current;
      if (Math.abs(vel.vx) > 0.08 || Math.abs(vel.vy) > 0.08) {
        cam.x += vel.vx;
        cam.y += vel.vy;
        vel.vx *= 0.91;
        vel.vy *= 0.91;
        needsAnotherFrame = true;
      } else {
        vel.vx = 0;
        vel.vy = 0;
      }

      if (width > 0 && height > 0) {
        const {
          grid: g,
          unlockedCount: unlocked,
          cellToProfile: profileMap,
          clusters: clusterList,
          activeCategory: cat,
          selectedCellId: selId,
          multiSelectMode: isMulti,
          multiSelectedIds: multiSet,
          hidePendingPhotos: hidePending,
          adminDeleteMode: isAdminDelete,
          selectedForDeletionIds: deleteSet,
        } = propsRef.current;

        // Exact visible world bounding box (strict frustum culling)
        const halfW = width / (2 * cam.scale);
        const halfH = height / (2 * cam.scale);
        const pad = CITY_CONFIG.HEX_RADIUS * 1.4;
        const minX = cam.x - halfW - pad;
        const maxX = cam.x + halfW + pad;
        const minY = cam.y - halfH - pad;
        const maxY = cam.y + halfH + pad;

        const drawFogCells = cam.scale >= 0.35;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#090B10';
        ctx.fillRect(0, 0, width, height);

        ctx.save();
        ctx.translate(width / 2, height / 2);
        ctx.scale(cam.scale, cam.scale);
        ctx.translate(-cam.x, -cam.y);

        // LOD < 0.35: draw clean circular dark-slate city boundary instead of 10,000 individual fogged cells
        if (!drawFogCells) {
          ctx.beginPath();
          ctx.arc(0, 0, g.cityBoundRadius, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.5)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
          ctx.lineWidth = 2 / cam.scale;
          ctx.stroke();
        }

        // Ambient core glow around cell #0 (only if center is in frustum)
        if (maxX >= -450 && minX <= 450 && maxY >= -450 && minY <= 450) {
          const glowGrad = ctx.createRadialGradient(0, 0, 10, 0, 0, 420);
          glowGrad.addColorStop(0, 'rgba(245, 166, 35, 0.09)');
          glowGrad.addColorStop(0.5, 'rgba(34, 211, 238, 0.04)');
          glowGrad.addColorStop(1, 'rgba(9, 11, 16, 0)');
          ctx.fillStyle = glowGrad;
          ctx.fillRect(-450, -450, 900, 900);
        }

        if (drawFogCells) {
          // Query visible buckets within frustum
          visibleBuffer.length = 0;
          const minBx = Math.floor(minX / g.bucketSize);
          const maxBx = Math.floor(maxX / g.bucketSize);
          const minBy = Math.floor(minY / g.bucketSize);
          const maxBy = Math.floor(maxY / g.bucketSize);

          for (let bx = minBx; bx <= maxBx; bx++) {
            for (let by = minBy; by <= maxBy; by++) {
              const list = g.buckets.get(`${bx},${by}`);
              if (!list) continue;
              for (let i = 0; i < list.length; i++) {
                const id = list[i];
                const cell = g.cells[id];
                if (cell.x >= minX && cell.x <= maxX && cell.y >= minY && cell.y <= maxY) {
                  visibleBuffer.push(id);
                }
              }
            }
          }

          const freeStart = CITY_CONFIG.FREE_UNLOCK_START_ID;
          const freeEnd = Math.min(g.cells.length, freeStart + unlocked);

          // 1. Batch ALL visible fogged cells (only outer cells beyond freeEnd)
          ctx.beginPath();
          for (let i = 0; i < visibleBuffer.length; i++) {
            const id = visibleBuffer[i];
            if (id < freeEnd || profileMap.has(id) || (isMulti && multiSet.has(id))) continue;
            drawPrecomputedHex(g.cells[id].verts);
          }
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
          ctx.lineWidth = 1;
          ctx.stroke();

          // 1b. Batch visible free inner core VIP cells (#1..#126) with subtle warm golden-amber border
          ctx.beginPath();
          for (let i = 0; i < visibleBuffer.length; i++) {
            const id = visibleBuffer[i];
            const cell = g.cells[id];
            if (!cell.isCoreVIP || profileMap.has(id) || (isMulti && multiSet.has(id))) continue;
            drawPrecomputedHex(cell.verts);
          }
          ctx.fillStyle = 'rgba(245, 158, 11, 0.09)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.52)';
          ctx.lineWidth = 1.25;
          ctx.stroke();

          // 2. Batch unlocked free outer cells (#127 .. #127 + unlocked - 1) in bright cyan
          ctx.beginPath();
          for (let i = 0; i < visibleBuffer.length; i++) {
            const id = visibleBuffer[i];
            if (id < freeStart || id >= freeEnd || profileMap.has(id) || (isMulti && multiSet.has(id))) continue;
            drawPrecomputedHex(g.cells[id].verts);
          }
          ctx.fillStyle = 'rgba(34, 211, 238, 0.14)';
          ctx.fill();
          ctx.strokeStyle = '#22D3EE';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        } else {
          // Far zoom LOD (< 0.35): draw Core VIP cells (#1..#126) and unlocked outer cells (#127+)
          const freeStart = CITY_CONFIG.FREE_UNLOCK_START_ID;
          const freeEnd = Math.min(g.cells.length, freeStart + unlocked);
          const coreEnd = Math.min(g.cells.length - 1, CITY_CONFIG.CORE_VIP_MAX_ID);

          ctx.beginPath();
          for (let id = 1; id <= coreEnd; id++) {
            if (profileMap.has(id) || (isMulti && multiSet.has(id))) continue;
            const c = g.cells[id];
            if (c.x >= minX && c.x <= maxX && c.y >= minY && c.y <= maxY) {
              drawPrecomputedHex(c.verts);
            }
          }
          ctx.fillStyle = 'rgba(245, 158, 11, 0.12)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.52)';
          ctx.lineWidth = 1.25;
          ctx.stroke();

          ctx.beginPath();
          for (let id = freeStart; id < freeEnd; id++) {
            if (profileMap.has(id) || (isMulti && multiSet.has(id))) continue;
            const c = g.cells[id];
            if (c.x >= minX && c.x <= maxX && c.y >= minY && c.y <= maxY) {
              drawPrecomputedHex(c.verts);
            }
          }
          ctx.fillStyle = 'rgba(34, 211, 238, 0.2)';
          ctx.fill();
          ctx.strokeStyle = '#22D3EE';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

        // 3. Batch multi-selected free cells
        if (multiSet.size > 0) {
          ctx.beginPath();
          multiSet.forEach((id) => {
            const c = g.cells[id];
            if (c && c.x >= minX && c.x <= maxX && c.y >= minY && c.y <= maxY) {
              drawPrecomputedHex(c.verts);
            }
          });
          ctx.fillStyle = 'rgba(245, 166, 35, 0.25)';
          ctx.fill();
          ctx.strokeStyle = '#FBBF24';
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }

        // 4. Occupied single cells and seamless multi-cell clusters (strict frustum culling)
        // Draw regular clusters first, then Founder cell #0 so its golden halo sits cleanly on top
        const imgCache = imageCacheRef.current;

        const renderCluster = (cluster: OwnerCluster) => {
          if (
            cluster.maxX < minX ||
            cluster.minX > maxX ||
            cluster.maxY < minY ||
            cluster.minY > maxY
          ) {
            return;
          }

          const { profile } = cluster;
          const isFounder = Boolean(profile.isFounder);
          const isMatch = cat === 'Все' || profile.category === cat;
          const isCluster = cluster.cells.length > 1;
          const accent = isFounder ? '#F59E0B' : CATEGORY_ACCENTS[profile.category] || '#F5A623';

          ctx.save();
          if (!isMatch) {
            ctx.globalAlpha = 0.2;
          }

          ctx.beginPath();
          for (let ci = 0; ci < cluster.cells.length; ci++) {
            drawPrecomputedHex(cluster.clusterCellVerts[ci]);
          }

          ctx.fillStyle = '#151B29';
          ctx.fill();

          ctx.save();
          ctx.clip();

          const src = profile.clusterPhotoUrl || profile.avatarUrl;
          const img = src ? imgCache.get(src) : undefined;
          const shouldHidePhoto = Boolean(
            hidePending && profile.moderationStatus === 'pending' && src
          );

          const boxW = cluster.maxX - cluster.minX;
          const boxH = cluster.maxY - cluster.minY;

          if (shouldHidePhoto) {
            ctx.fillStyle = '#182032';
            ctx.fillRect(cluster.minX, cluster.minY, boxW, boxH);
            // Minimal clock vector icon (no text) while pending moderation
            ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
            ctx.beginPath();
            ctx.arc(cluster.centerX, cluster.centerY, 12, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = 'rgba(252, 211, 77, 0.8)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(cluster.centerX, cluster.centerY, 7, 0, Math.PI * 2);
            ctx.moveTo(cluster.centerX, cluster.centerY - 3.5);
            ctx.lineTo(cluster.centerX, cluster.centerY);
            ctx.lineTo(cluster.centerX + 3, cluster.centerY + 1.5);
            ctx.stroke();
          } else if (img && img.complete && img.naturalWidth > 0) {
            const imgAspect = img.naturalWidth / img.naturalHeight;
            const boxAspect = boxW / boxH;

            let drawW = boxW;
            let drawH = boxH;
            let drawX = cluster.minX;
            let drawY = cluster.minY;

            if (imgAspect > boxAspect) {
              drawW = boxH * imgAspect;
              drawX = cluster.minX - (drawW - boxW) / 2;
            } else {
              drawH = boxW / imgAspect;
              drawY = cluster.minY - (drawH - boxH) / 2;
            }

            ctx.drawImage(img, drawX, drawY, drawW, drawH);
          } else {
            // Sleek category-tinted fill + minimal emblem when no image was uploaded
            ctx.fillStyle = '#161D2C';
            ctx.fillRect(cluster.minX, cluster.minY, boxW, boxH);
            ctx.fillStyle = accent;
            ctx.globalAlpha = isMatch ? 0.16 : 0.08;
            ctx.fillRect(cluster.minX, cluster.minY, boxW, boxH);
            ctx.globalAlpha = isMatch ? 0.85 : 0.25;
            ctx.fillStyle = accent;
            ctx.beginPath();
            ctx.arc(cluster.centerX, cluster.centerY - 2, 5.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(cluster.centerX, cluster.centerY + 12, 9, Math.PI, 0);
            ctx.fill();
          }

          ctx.restore(); // remove clip

          // Outer perimeter stroke only (keeps multi-cell cluster interiors seamless)
          ctx.beginPath();
          if (isCluster) {
            for (let ci = 0; ci < cluster.cells.length; ci++) {
              const c = cluster.cells[ci];
              const cv = cluster.clusterCellVerts[ci];
              for (let edge = 0; edge < 6; edge++) {
                const [dq, dr] = EDGE_TO_DIR[edge];
                if (!cluster.coordSet.has(coordKey(c.q + dq, c.r + dr))) {
                  const nextEdge = (edge + 1) % 6;
                  ctx.moveTo(cv[edge * 2], cv[edge * 2 + 1]);
                  ctx.lineTo(cv[nextEdge * 2], cv[nextEdge * 2 + 1]);
                }
              }
            }
          } else {
            drawPrecomputedHex(cluster.cells[0].verts);
          }

          const isSelectedCluster = cluster.cells.some((c) => c.id === selId);

          if (isFounder) {
            // Prestigious double-layered golden border visible at any zoom level
            ctx.strokeStyle = 'rgba(245, 158, 11, 0.26)';
            ctx.lineWidth = Math.max(9, 6 / cam.scale);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
            ctx.lineWidth = Math.max(5.5, 3.6 / cam.scale);
            ctx.stroke();

            ctx.strokeStyle = isSelectedCluster ? '#FFFFFF' : '#F59E0B';
            ctx.lineWidth = Math.max(2.8, 2.2 / cam.scale);
            ctx.stroke();
          } else {
            ctx.strokeStyle = isSelectedCluster ? '#FFFFFF' : accent;
            ctx.lineWidth =
              isSelectedCluster
                ? 2.6
                : isMatch && cat !== 'Все'
                ? 2.4
                : 1.5;
            ctx.stroke();
          }

          ctx.restore();
        };

        let founderCluster: OwnerCluster | null = null;
        for (let idx = 0; idx < clusterList.length; idx++) {
          const cluster = clusterList[idx];
          if (cluster.profile.isFounder) {
            founderCluster = cluster;
            continue;
          }
          renderCluster(cluster);
        }
        if (founderCluster) {
          renderCluster(founderCluster);
        }

        // 5. Active single-cell highlight ring (for free selected cell)
        if (selId !== null && !profileMap.has(selId)) {
          const c = g.cells[selId];
          if (c && c.x >= minX && c.x <= maxX && c.y >= minY && c.y <= maxY) {
            ctx.beginPath();
            drawPrecomputedHex(c.verts);
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 2.4;
            ctx.stroke();
          }
        }

        // 6. Admin delete / moderation selection (bright pulsing red outline)
        if (isAdminDelete && deleteSet.size > 0) {
          const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.007);
          ctx.beginPath();
          let anyVisible = false;
          deleteSet.forEach((id) => {
            const c = g.cells[id];
            if (c && c.x >= minX && c.x <= maxX && c.y >= minY && c.y <= maxY) {
              drawPrecomputedHex(c.verts);
              anyVisible = true;
            }
          });
          if (anyVisible) {
            ctx.fillStyle = `rgba(244, 63, 94, ${(0.16 + pulse * 0.16).toFixed(3)})`;
            ctx.fill();
            ctx.strokeStyle = `rgba(244, 63, 94, ${(0.28 + pulse * 0.34).toFixed(3)})`;
            ctx.lineWidth = 5.5 + pulse * 3;
            ctx.stroke();
            ctx.strokeStyle = pulse > 0.5 ? '#FB7185' : '#F43F5E';
            ctx.lineWidth = 2.5 + pulse * 0.9;
            ctx.stroke();
          }
          needsAnotherFrame = true;
        }

        ctx.restore();
      }

      if (needsAnotherFrame) {
        scheduleDraw();
      }
    };

    scheduleDraw = () => {
      if (!frameScheduled) {
        frameScheduled = true;
        rafId = requestAnimationFrame(drawFrame);
      }
    };
    scheduleDrawRef.current = scheduleDraw;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      if (width > 0 && height > 0) {
        const cityRadius = propsRef.current.grid.cityBoundRadius;
        const fitZoom = Math.min(width, height) / (cityRadius * 2.3);
        minZoom = Math.min(0.15, fitZoom);
        if (cameraRef.current.scale < minZoom) {
          cameraRef.current.scale = minZoom;
        }
      }
      scheduleDraw();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // Pointer & touch interaction (pan + pinch-to-zoom + tap)
    const pointers = new Map<number, { x: number; y: number }>();
    let downPos: { x: number; y: number } | null = null;
    let didDrag = false;
    let lastPan: { x: number; y: number } | null = null;
    let lastPinchDist = 0;
    let lastPinchCenter: { x: number; y: number } | null = null;

    const getPinchInfo = () => {
      const pts = Array.from(pointers.values());
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      return {
        dist: Math.hypot(dx, dy),
        cx: (pts[0].x + pts[1].x) / 2,
        cy: (pts[0].y + pts[1].y) / 2,
      };
    };

    const clampScale = (s: number) => Math.max(minZoom, Math.min(MAX_ZOOM, s));

    const getHoveredOccupant = (clientX: number, clientY: number): ChannelProfile | null => {
      const rect = canvas.getBoundingClientRect();
      const cam = cameraRef.current;
      const sx = clientX - rect.left - rect.width / 2;
      const sy = clientY - rect.top - rect.height / 2;
      const wx = cam.x + sx / cam.scale;
      const wy = cam.y + sy / cam.scale;
      const { q, r } = pixelToAxial(wx, wy, CITY_CONFIG.HEX_RADIUS);
      const hitId = propsRef.current.grid.coordToId.get(coordKey(q, r));
      if (hitId === undefined) return null;
      return propsRef.current.cellToProfile.get(hitId) ?? null;
    };

    const onPointerDown = (e: PointerEvent) => {
      propsRef.current.onHoverProfile?.(null);
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors on synthetic pointers
      }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      targetCameraRef.current = null;
      velocityRef.current = { vx: 0, vy: 0 };

      if (pointers.size === 1) {
        downPos = { x: e.clientX, y: e.clientY };
        lastPan = { x: e.clientX, y: e.clientY };
        didDrag = false;
      } else if (pointers.size === 2) {
        didDrag = true;
        const info = getPinchInfo();
        lastPinchDist = info.dist;
        lastPinchCenter = { x: info.cx, y: info.cy };
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) {
        if (e.pointerType === 'mouse' && pointers.size === 0) {
          const occupant = getHoveredOccupant(e.clientX, e.clientY);
          canvas.style.cursor = occupant ? 'pointer' : 'grab';
          propsRef.current.onHoverProfile?.(
            occupant ? { profile: occupant, x: e.clientX, y: e.clientY } : null
          );
        }
        return;
      }

      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const cam = cameraRef.current;

      if (pointers.size === 1 && lastPan) {
        const dx = e.clientX - lastPan.x;
        const dy = e.clientY - lastPan.y;
        if (downPos && Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 7) {
          didDrag = true;
          canvas.style.cursor = 'grabbing';
          propsRef.current.onHoverProfile?.(null);
        }
        cam.x -= dx / cam.scale;
        cam.y -= dy / cam.scale;
        velocityRef.current = {
          vx: -(dx / cam.scale) * 0.7,
          vy: -(dy / cam.scale) * 0.7,
        };
        lastPan = { x: e.clientX, y: e.clientY };
        scheduleDraw();
      } else if (pointers.size === 2 && lastPinchCenter) {
        const info = getPinchInfo();
        if (lastPinchDist > 0) {
          const rect = canvas.getBoundingClientRect();
          const sx = info.cx - rect.left - rect.width / 2;
          const sy = info.cy - rect.top - rect.height / 2;

          const worldBeforeX = cam.x + sx / cam.scale;
          const worldBeforeY = cam.y + sy / cam.scale;

          const factor = info.dist / lastPinchDist;
          cam.scale = clampScale(cam.scale * factor);

          cam.x = worldBeforeX - sx / cam.scale;
          cam.y = worldBeforeY - sy / cam.scale;
        }
        const panDx = info.cx - lastPinchCenter.x;
        const panDy = info.cy - lastPinchCenter.y;
        cam.x -= panDx / cam.scale;
        cam.y -= panDy / cam.scale;

        lastPinchDist = info.dist;
        lastPinchCenter = { x: info.cx, y: info.cy };
        scheduleDraw();
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size === 1) {
        const rem = Array.from(pointers.values())[0];
        lastPan = { x: rem.x, y: rem.y };
        lastPinchCenter = null;
      } else if (pointers.size === 0) {
        if (!didDrag && downPos) {
          const rect = canvas.getBoundingClientRect();
          const cam = cameraRef.current;
          const sx = e.clientX - rect.left - rect.width / 2;
          const sy = e.clientY - rect.top - rect.height / 2;
          const wx = cam.x + sx / cam.scale;
          const wy = cam.y + sy / cam.scale;
          const { q, r } = pixelToAxial(wx, wy, CITY_CONFIG.HEX_RADIUS);
          const hitId = propsRef.current.grid.coordToId.get(coordKey(q, r));
          if (hitId !== undefined) {
            velocityRef.current = { vx: 0, vy: 0 };
            propsRef.current.onSelectCell(hitId);
          }
        }
        if (e.pointerType === 'mouse') {
          const occupant = getHoveredOccupant(e.clientX, e.clientY);
          canvas.style.cursor = occupant ? 'pointer' : 'grab';
        } else {
          canvas.style.cursor = 'grab';
        }
        downPos = null;
        lastPan = null;
        lastPinchCenter = null;
      }
    };

    const onPointerLeave = () => {
      canvas.style.cursor = 'grab';
      propsRef.current.onHoverProfile?.(null);
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      propsRef.current.onHoverProfile?.(null);
      targetCameraRef.current = null;
      const cam = cameraRef.current;
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left - rect.width / 2;
      const sy = e.clientY - rect.top - rect.height / 2;
      const worldBeforeX = cam.x + sx / cam.scale;
      const worldBeforeY = cam.y + sy / cam.scale;

      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      cam.scale = clampScale(cam.scale * factor);
      cam.x = worldBeforeX - sx / cam.scale;
      cam.y = worldBeforeY - sy / cam.scale;
      scheduleDraw();
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('wheel', onWheel);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-full block touch-none cursor-grab active:cursor-grabbing"
      aria-label={ariaLabel}
    />
  );
};
