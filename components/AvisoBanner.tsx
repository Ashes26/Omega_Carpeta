'use client';

import { useEffect, useRef } from 'react';

export interface AvisoData {
  tipo: 'ok' | 'err';
  texto: string;
}

interface AvisoBannerProps {
  aviso: AvisoData | null;
  onClose: () => void;
  duracionMs?: number;
}

export function AvisoBanner({ aviso, onClose, duracionMs }: AvisoBannerProps) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!aviso) return;
    // Los errores duran un poco más (7s) para dar tiempo a leerlos; los OK duran 4.5s
    const tiempo = duracionMs ?? (aviso.tipo === 'err' ? 7000 : 4500);
    const timer = setTimeout(() => {
      onCloseRef.current();
    }, tiempo);

    return () => clearTimeout(timer);
  }, [aviso, duracionMs]);

  if (!aviso) return null;

  return (
    <div
      role="alert"
      className={`flex items-start justify-between gap-3 text-xs p-3 rounded-lg border ${
        aviso.tipo === 'ok'
          ? 'bg-emerald-950/60 border-emerald-800 text-emerald-300'
          : 'bg-red-950/60 border-red-800 text-red-300'
      }`}
    >
      <span className="leading-relaxed">{aviso.texto}</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="Cerrar aviso"
        className="shrink-0 opacity-70 hover:opacity-100 font-bold leading-none px-1 cursor-pointer"
      >
        ✕
      </button>
    </div>
  );
}