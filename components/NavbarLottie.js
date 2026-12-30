'use client';

import { useState, useEffect, useRef, useCallback, memo } from 'react';
import Link from 'next/link';
import lottie from 'lottie-web';

const lottieCache = new Map();

async function inflateRawBytes(bytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Tu navegador no soporta descompresión .lottie; usa el enlace .json');
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const ab = await new Response(stream).arrayBuffer();
  return new Uint8Array(ab);
}

function bytesToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function guessMimeType(filename) {
  const lower = String(filename || '').toLowerCase();
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.gif')) return 'image/gif';
  return 'image/png';
}

async function extractLottieJsonFromZip(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);
  const decoder = new TextDecoder('utf-8');

  // Locate End of Central Directory (EOCD) signature 0x06054b50
  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Archivo .lottie inválido (no se encontró directorio ZIP)');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);

  const entries = new Map();
  let ptr = cdOffset;
  for (let i = 0; i < totalEntries; i++) {
    if (ptr + 46 > bytes.length || view.getUint32(ptr, true) !== 0x02014b50) break;
    const method = view.getUint16(ptr + 10, true);
    const compressedSize = view.getUint32(ptr + 20, true);
    const fileNameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);
    const fileName = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + fileNameLen));

    entries.set(fileName, { method, compressedSize, localHeaderOffset });
    ptr += 46 + fileNameLen + extraLen + commentLen;
  }

  const readEntryBytes = async (entry) => {
    const lh = entry.localHeaderOffset;
    if (view.getUint32(lh, true) !== 0x04034b50) {
      throw new Error('Cabecera ZIP inválida en archivo .lottie');
    }
    const nameLen = view.getUint16(lh + 26, true);
    const extraLen = view.getUint16(lh + 28, true);
    const dataStart = lh + 30 + nameLen + extraLen;
    const raw = bytes.subarray(dataStart, dataStart + entry.compressedSize);

    if (entry.method === 0) {
      return raw;
    }
    if (entry.method === 8) {
      return inflateRawBytes(raw);
    }
    throw new Error(`Método de compresión ZIP no soportado (${entry.method})`);
  };

  const readEntryText = async (entry) => decoder.decode(await readEntryBytes(entry));

  const inlineZipImages = async (animJson) => {
    if (!animJson || !Array.isArray(animJson.assets)) return animJson;
    const entryKeys = Array.from(entries.keys());
    for (const asset of animJson.assets) {
      if (!asset || !asset.p || String(asset.p).startsWith('data:')) continue;
      const pClean = String(asset.p).replace(/^\.?\//, '');
      const uClean = String(asset.u || '').replace(/^\.?\//, '');
      const candidates = [
        `${uClean}${pClean}`,
        `images/${pClean}`,
        `i/${pClean}`,
        pClean,
      ];
      let matchedKey = candidates.find((c) => entries.has(c));
      if (!matchedKey) {
        const baseName = pClean.split('/').pop();
        matchedKey = entryKeys.find((k) => k.endsWith('/' + baseName) || k === baseName);
      }
      if (matchedKey) {
        const imgBytes = await readEntryBytes(entries.get(matchedKey));
        const mime = guessMimeType(matchedKey);
        asset.u = '';
        asset.p = `data:${mime};base64,${bytesToBase64(imgBytes)}`;
        asset.e = 1;
      }
    }
    return animJson;
  };

  // Try manifest.json first (dotLottie v1 & v2)
  const manifestEntry = entries.get('manifest.json');
  if (manifestEntry) {
    try {
      const manifest = JSON.parse(await readEntryText(manifestEntry));
      const firstAnim = Array.isArray(manifest?.animations) ? manifest.animations[0] : null;
      const animId = typeof firstAnim === 'string' ? firstAnim : firstAnim?.id;
      if (animId) {
        const candidates = [
          `animations/${animId}.json`,
          `a/${animId}.json`,
          `${animId}.json`,
          animId,
        ];
        for (const pathKey of candidates) {
          if (entries.has(pathKey)) {
            const parsed = JSON.parse(await readEntryText(entries.get(pathKey)));
            return inlineZipImages(parsed);
          }
        }
      }
    } catch {
      // Fallback to scanning animation JSON entries below
    }
  }

  // Fallback: find first animation JSON inside animations/ or a/ or root
  const jsonPaths = Array.from(entries.keys()).filter(
    (name) => name.toLowerCase().endsWith('.json') && name.toLowerCase() !== 'manifest.json'
  );
  jsonPaths.sort((a, b) => {
    const score = (n) => (n.startsWith('animations/') || n.startsWith('a/') ? 0 : 1);
    return score(a) - score(b);
  });

  for (const p of jsonPaths) {
    try {
      const parsed = JSON.parse(await readEntryText(entries.get(p)));
      if (parsed && typeof parsed === 'object' && (parsed.layers || parsed.v)) {
        return inlineZipImages(parsed);
      }
    } catch {
      // continue searching
    }
  }

  throw new Error('No se encontró ninguna animación JSON válida dentro del archivo .lottie');
}

export function getTodayDateStr(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToDateStr(dateStr, daysToAdd) {
  if (!dateStr) return '';
  const parts = String(dateStr).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '';
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  dt.setDate(dt.getDate() + Number(daysToAdd || 0));
  return getTodayDateStr(dt);
}

export function diffDaysBetween(fromStr, toStr) {
  if (!fromStr || !toStr) return null;
  const a = fromStr.split('-').map(Number);
  const b = toStr.split('-').map(Number);
  if (a.length !== 3 || b.length !== 3) return null;
  const d1 = new Date(a[0], a[1] - 1, a[2]);
  const d2 = new Date(b[0], b[1] - 1, b[2]);
  return Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
}

export function getEffectiveEndDate(anim) {
  if (!anim) return null;
  const mode = anim.scheduleMode || 'duration';
  if (mode === 'always') return null;
  if (mode === 'duration') {
    const start = anim.startDate || getTodayDateStr();
    const days = Math.max(1, Number(anim.durationDays) || 1);
    return addDaysToDateStr(start, days - 1);
  }
  return anim.endDate || null;
}

export function getAnimationScheduleStatus(anim, now = new Date()) {
  if (!anim || !anim.active) {
    return { isActiveNow: false, status: 'paused', daysRemaining: null, endDate: getEffectiveEndDate(anim) };
  }

  const today = getTodayDateStr(now);
  const mode = anim.scheduleMode || 'duration';
  const startDate = anim.startDate || '';
  const endDate = getEffectiveEndDate(anim);

  if (mode !== 'always') {
    if (startDate && today < startDate) {
      const daysUntil = diffDaysBetween(today, startDate);
      return { isActiveNow: false, status: 'scheduled', daysRemaining: daysUntil, endDate };
    }
    if (endDate && today > endDate) {
      return { isActiveNow: false, status: 'expired', daysRemaining: 0, endDate };
    }
  }

  if (Array.isArray(anim.daysOfWeek) && anim.daysOfWeek.length > 0 && anim.daysOfWeek.length < 7) {
    if (!anim.daysOfWeek.includes(now.getDay())) {
      const remaining = endDate ? Math.max(0, (diffDaysBetween(today, endDate) ?? 0) + 1) : null;
      return { isActiveNow: false, status: 'weekday_off', daysRemaining: remaining, endDate };
    }
  }

  const daysRemaining = endDate ? Math.max(1, (diffDaysBetween(today, endDate) ?? 0) + 1) : null;
  return { isActiveNow: true, status: 'active', daysRemaining, endDate };
}

export const LottiePlayer = memo(function LottiePlayer({
  lottieUrl = '',
  lottieJson = '',
  size = 40,
  loop = true,
  speed = 1,
  className = '',
  onStatusChange,
}) {
  const canvasRef = useRef(null);
  const animRef = useRef(null);
  const [rawJson, setRawJson] = useState(null);
  const [error, setError] = useState('');
  const onStatusRef = useRef(onStatusChange);
  onStatusRef.current = onStatusChange;

  const numericSize = Math.max(16, Number(size) || 40);

  useEffect(() => {
    let cancelled = false;
    setError('');
    if (!lottieUrl?.trim() && !lottieJson?.trim()) {
      setRawJson(null);
      onStatusRef.current?.({ loading: false, error: '', loaded: false });
      return;
    }
    onStatusRef.current?.({ loading: true, error: '', loaded: false });
    loadLottieAnimationData(lottieUrl, lottieJson)
      .then((json) => {
        if (cancelled) return;
        setRawJson(json);
        onStatusRef.current?.({
          loading: false,
          error: '',
          loaded: Boolean(json),
          meta: json ? { w: json.w, h: json.h, layers: json.layers?.length || 0 } : null,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setRawJson(null);
        const msg = err.message || 'No se pudo cargar la animación LottieFiles';
        setError(msg);
        onStatusRef.current?.({ loading: false, error: msg, loaded: false });
      });
    return () => {
      cancelled = true;
    };
  }, [lottieUrl, lottieJson]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !rawJson) return;

    const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    const px = Math.round(numericSize * dpr);
    canvas.width = px;
    canvas.height = px;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const anim = lottie.loadAnimation({
      renderer: 'canvas',
      loop: loop !== false,
      autoplay: true,
      animationData: JSON.parse(JSON.stringify(rawJson)),
      rendererSettings: {
        context: ctx,
        clearCanvas: true,
        preserveAspectRatio: 'xMidYMid meet',
        progressiveLoad: true,
      },
    });

    anim.setSubframe(true);
    anim.setSpeed(Number(speed) || 1);
    animRef.current = anim;

    return () => {
      anim.destroy();
      animRef.current = null;
    };
  }, [rawJson, numericSize, loop]);

  useEffect(() => {
    if (animRef.current) {
      animRef.current.setSpeed(Number(speed) || 1);
    }
  }, [speed]);

  if (error || !rawJson) return null;

  return (
    <div
      className={`inline-flex items-center justify-center shrink-0 overflow-hidden ${className}`}
      style={{ width: numericSize, height: numericSize, transform: 'translateZ(0)' }}
    >
      <canvas ref={canvasRef} style={{ width: numericSize, height: numericSize, display: 'block' }} />
    </div>
  );
});

export async function loadLottieAnimationData(lottieUrl, lottieJson) {
  const trimmedJson = typeof lottieJson === 'string' ? lottieJson.trim() : '';
  if (trimmedJson) {
    const parsed = JSON.parse(trimmedJson);
    if (!parsed || typeof parsed !== 'object' || (!parsed.v && !parsed.layers)) {
      throw new Error('JSON no tiene formato Lottie válido');
    }
    return parsed;
  }

  const url = typeof lottieUrl === 'string' ? lottieUrl.trim() : '';
  if (!url) return null;

  if (lottieCache.has(url)) {
    return JSON.parse(JSON.stringify(lottieCache.get(url)));
  }

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Error HTTP ${res.status}`);
  const buffer = await res.arrayBuffer();
  const header = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength));
  const isZip = header.length >= 2 && header[0] === 0x50 && header[1] === 0x4b;

  const json =
    isZip || url.toLowerCase().split('?')[0].endsWith('.lottie')
      ? await extractLottieJsonFromZip(buffer)
      : JSON.parse(new TextDecoder('utf-8').decode(buffer));

  if (!json || typeof json !== 'object') {
    throw new Error('La URL no devolvió una animación Lottie válida');
  }
  lottieCache.set(url, JSON.parse(JSON.stringify(json)));
  return json;
}

export const NavbarBackgroundLottie = memo(function NavbarBackgroundLottie({
  lottieUrl = '',
  lottieJson = '',
  size = 64,
  loop = true,
  speed = 1,
  onStatusChange,
}) {
  const containerRef = useRef(null);
  const destCanvasRef = useRef(null);
  const srcCanvasRef = useRef(null);
  const animRef = useRef(null);
  const [containerSize, setContainerSize] = useState({ width: 0, height: 58 });
  const [rawJson, setRawJson] = useState(null);

  const onStatusRef = useRef(onStatusChange);
  onStatusRef.current = onStatusChange;

  const tileHeight = Math.min(220, Math.max(24, Number(size) || 64));
  const aspect = rawJson?.w && rawJson?.h ? rawJson.w / rawJson.h : 1;
  const tileWidth = Math.max(24, Math.round(tileHeight * aspect));

  const dimsRef = useRef({ cw: 0, ch: 58, tw: tileWidth, th: tileHeight });
  dimsRef.current = { cw: containerSize.width, ch: containerSize.height, tw: tileWidth, th: tileHeight };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      setContainerSize((prev) => {
        const w = el.clientWidth || 0;
        const h = el.clientHeight || 58;
        return prev.width === w && prev.height === h ? prev : { width: w, height: h };
      });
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

  useEffect(() => {
    let cancelled = false;
    if (!lottieUrl?.trim() && !lottieJson?.trim()) {
      setRawJson(null);
      onStatusRef.current?.({ loading: false, error: '', loaded: false });
      return;
    }
    onStatusRef.current?.({ loading: true, error: '', loaded: false });
    loadLottieAnimationData(lottieUrl, lottieJson)
      .then((json) => {
        if (cancelled) return;
        setRawJson(json);
        onStatusRef.current?.({
          loading: false,
          error: '',
          loaded: Boolean(json),
          meta: json ? { w: json.w, h: json.h, layers: json.layers?.length || 0 } : null,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setRawJson(null);
        onStatusRef.current?.({
          loading: false,
          error: err.message || 'No se pudo cargar la animación LottieFiles',
          loaded: false,
        });
      });
    return () => {
      cancelled = true;
    };
  }, [lottieUrl, lottieJson]);

  // Blit the single small offscreen Lottie canvas horizontally across the visible navbar canvas
  const blitTiledFrame = useCallback(() => {
    const dest = destCanvasRef.current;
    const src = srcCanvasRef.current;
    if (!dest || !src || src.width === 0 || src.height === 0) return;

    const { cw, ch, tw, th } = dimsRef.current;
    if (cw <= 0 || ch <= 0 || tw <= 0 || th <= 0) return;

    const dpr = Math.min(1.5, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    const targetW = Math.round(cw * dpr);
    const targetH = Math.round(ch * dpr);
    if (dest.width !== targetW || dest.height !== targetH) {
      dest.width = targetW;
      dest.height = targetH;
    }

    const ctx = dest.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    const yOffset = (ch - th) / 2;
    const count = Math.ceil(cw / tw) + 1;
    const totalW = count * tw;
    const startX = (cw - totalW) / 2;

    for (let i = 0; i < count; i++) {
      ctx.drawImage(src, startX + i * tw, yOffset, tw, th);
    }
  }, []);

  // Single exact-sized offscreen canvas engine (renders at tileWidth x tileHeight, never 4K!)
  useEffect(() => {
    if (!rawJson) return;

    const dpr = Math.min(1.5, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    const offscreen = document.createElement('canvas');
    offscreen.width = Math.max(24, Math.round(tileWidth * dpr));
    offscreen.height = Math.max(24, Math.round(tileHeight * dpr));
    srcCanvasRef.current = offscreen;

    const ctx = offscreen.getContext('2d');
    if (!ctx) return;

    const anim = lottie.loadAnimation({
      renderer: 'canvas',
      loop: loop !== false,
      autoplay: true,
      animationData: JSON.parse(JSON.stringify(rawJson)),
      rendererSettings: {
        context: ctx,
        clearCanvas: true,
        preserveAspectRatio: 'xMidYMid meet',
        progressiveLoad: true,
      },
    });

    anim.setSubframe(true);
    anim.setSpeed(Number(speed) || 1);
    anim.addEventListener('drawnFrame', blitTiledFrame);
    animRef.current = anim;

    return () => {
      anim.removeEventListener('drawnFrame', blitTiledFrame);
      anim.destroy();
      animRef.current = null;
      srcCanvasRef.current = null;
    };
  }, [rawJson, tileWidth, tileHeight, loop, blitTiledFrame]);

  useEffect(() => {
    if (animRef.current) {
      animRef.current.setSpeed(Number(speed) || 1);
    }
  }, [speed]);

  useEffect(() => {
    blitTiledFrame();
  }, [containerSize, tileWidth, tileHeight, blitTiledFrame]);

  return (
    <div
      ref={containerRef}
      className="pointer-events-none absolute inset-0 rounded-[inherit] overflow-hidden opacity-70"
      style={{ transform: 'translateZ(0)', willChange: 'transform' }}
      aria-hidden="true"
    >
      <canvas ref={destCanvasRef} className="w-full h-full block" />
    </div>
  );
});

export function NavbarLottieSlot({ animations = [], position = 'logo', className = '' }) {
  const activeItems = animations.filter(
    (a) =>
      a &&
      (a.position || 'logo') === position &&
      (a.lottieUrl?.trim() || a.lottieJson?.trim()) &&
      getAnimationScheduleStatus(a).isActiveNow
  );

  if (activeItems.length === 0) return null;

  if (position === 'background') {
    return (
      <>
        {activeItems.map((anim) => (
          <NavbarBackgroundLottie
            key={anim.id}
            lottieUrl={anim.lottieUrl}
            lottieJson={anim.lottieJson}
            size={Math.min(220, Math.max(24, Number(anim.size) || 64))}
            loop={anim.loop !== false}
            speed={Number(anim.speed) || 1}
          />
        ))}
      </>
    );
  }

  return (
    <div className={`inline-flex items-center gap-1.5 shrink-0 ${className}`}>
      {activeItems.map((anim) => {
        const size = Math.min(72, Math.max(20, Number(anim.size) || 36));
        const player = (
          <LottiePlayer
            lottieUrl={anim.lottieUrl}
            lottieJson={anim.lottieJson}
            size={size}
            loop={anim.loop !== false}
            speed={Number(anim.speed) || 1}
          />
        );

        if (anim.linkUrl && anim.linkUrl.trim()) {
          const href = anim.linkUrl.trim();
          const isExternal = href.startsWith('http://') || href.startsWith('https://');
          if (isExternal) {
            return (
              <a
                key={anim.id}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                title={anim.tooltip || anim.nombre || ''}
                className="inline-flex items-center hover:scale-110 transition-transform"
              >
                {player}
              </a>
            );
          }
          return (
            <Link
              key={anim.id}
              href={href}
              title={anim.tooltip || anim.nombre || ''}
              className="inline-flex items-center hover:scale-110 transition-transform"
            >
              {player}
            </Link>
          );
        }

        return (
          <span
            key={anim.id}
            title={anim.tooltip || anim.nombre || ''}
            className="inline-flex items-center"
          >
            {player}
          </span>
        );
      })}
    </div>
  );
}
