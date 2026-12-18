'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Lottie from 'lottie-react';

const lottieCache = new Map();

async function inflateRawBytes(bytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Tu navegador no soporta descompresión .lottie; usa el enlace .json');
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const ab = await new Response(stream).arrayBuffer();
  return new Uint8Array(ab);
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

  const readEntryText = async (entry) => {
    const lh = entry.localHeaderOffset;
    if (view.getUint32(lh, true) !== 0x04034b50) {
      throw new Error('Cabecera ZIP inválida en archivo .lottie');
    }
    const nameLen = view.getUint16(lh + 26, true);
    const extraLen = view.getUint16(lh + 28, true);
    const dataStart = lh + 30 + nameLen + extraLen;
    const raw = bytes.subarray(dataStart, dataStart + entry.compressedSize);

    if (entry.method === 0) {
      return decoder.decode(raw);
    }
    if (entry.method === 8) {
      const inflated = await inflateRawBytes(raw);
      return decoder.decode(inflated);
    }
    throw new Error(`Método de compresión ZIP no soportado (${entry.method})`);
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
            return JSON.parse(await readEntryText(entries.get(pathKey)));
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
        return parsed;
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

export function LottiePlayer({
  lottieUrl = '',
  lottieJson = '',
  size = 40,
  loop = true,
  speed = 1,
  className = '',
  onStatusChange,
}) {
  const [animationData, setAnimationData] = useState(null);
  const [error, setError] = useState('');
  const lottieRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    setError('');

    const trimmedJson = typeof lottieJson === 'string' ? lottieJson.trim() : '';
    if (trimmedJson) {
      try {
        const parsed = JSON.parse(trimmedJson);
        if (!parsed || typeof parsed !== 'object' || !parsed.v) {
          throw new Error('JSON no tiene formato Lottie válido');
        }
        setAnimationData(parsed);
        onStatusChange?.({ loading: false, error: '' });
      } catch (e) {
        setAnimationData(null);
        const msg = e.message || 'JSON de Lottie inválido';
        setError(msg);
        onStatusChange?.({ loading: false, error: msg });
      }
      return;
    }

    const url = typeof lottieUrl === 'string' ? lottieUrl.trim() : '';
    if (!url) {
      setAnimationData(null);
      onStatusChange?.({ loading: false, error: '' });
      return;
    }

    if (lottieCache.has(url)) {
      setAnimationData(lottieCache.get(url));
      onStatusChange?.({ loading: false, error: '' });
      return;
    }

    onStatusChange?.({ loading: true, error: '' });

    fetch(url)
      .then(async (res) => {
        if (!res.ok) throw new Error(`Error HTTP ${res.status}`);
        const buffer = await res.arrayBuffer();
        const header = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength));
        const isZip = header.length >= 2 && header[0] === 0x50 && header[1] === 0x4b;

        if (isZip || url.toLowerCase().split('?')[0].endsWith('.lottie')) {
          return extractLottieJsonFromZip(buffer);
        }

        const text = new TextDecoder('utf-8').decode(buffer);
        return JSON.parse(text);
      })
      .then((json) => {
        if (cancelled) return;
        if (!json || typeof json !== 'object') {
          throw new Error('La URL no devolvió una animación Lottie válida');
        }
        lottieCache.set(url, json);
        setAnimationData(json);
        onStatusChange?.({ loading: false, error: '' });
      })
      .catch((err) => {
        if (cancelled) return;
        setAnimationData(null);
        const msg = err.message || 'No se pudo cargar la animación LottieFiles';
        setError(msg);
        onStatusChange?.({ loading: false, error: msg });
      });

    return () => {
      cancelled = true;
    };
  }, [lottieUrl, lottieJson]);

  useEffect(() => {
    if (lottieRef.current && typeof lottieRef.current.setSpeed === 'function') {
      lottieRef.current.setSpeed(Number(speed) || 1);
    }
  }, [speed, animationData]);

  if (error || !animationData) return null;

  return (
    <div
      className={`inline-flex items-center justify-center shrink-0 overflow-hidden ${className}`}
      style={{ width: size, height: size }}
    >
      <Lottie
        lottieRef={lottieRef}
        animationData={animationData}
        loop={loop !== false}
        autoplay
        style={{ width: '100%', height: '100%' }}
      />
    </div>
  );
}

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
      <div
        className={`pointer-events-none absolute inset-0 overflow-hidden flex items-center justify-around opacity-35 ${className}`}
        aria-hidden="true"
      >
        {activeItems.map((anim) => (
          <LottiePlayer
            key={anim.id}
            lottieUrl={anim.lottieUrl}
            lottieJson={anim.lottieJson}
            size={Math.min(120, Math.max(32, Number(anim.size) || 56))}
            loop={anim.loop !== false}
            speed={Number(anim.speed) || 1}
          />
        ))}
      </div>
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
