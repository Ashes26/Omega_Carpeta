'use client';

import { useEffect, useMemo, useState } from 'react';
import { YgoCard } from '@/types/database';

interface RarezaSelectorProps {
  card: YgoCard;
  value: string;
  onChange: (value: string) => void;
  preservarValorInicial?: boolean;
}

const OPCION_MANUAL = '__MANUAL__';

export function RarezaSelector({
  card,
  value,
  onChange,
  preservarValorInicial = false,
}: RarezaSelectorProps) {
  const [filtro, setFiltro] = useState('');
  const [modoManual, setModoManual] = useState(false);

  // Deduplica por set_code + rareza (ej: RA01-EN008 tiene múltiples rarezas con el mismo código)
  const opcionesOficiales = useMemo(() => {
    const sets = card.card_sets ?? [];
    const vistos = new Set<string>();
    const lista: { valor: string; etiqueta: string; textoBusqueda: string }[] = [];

    for (const s of sets) {
      const valor = `${s.set_code} (${s.set_rarity})`;
      if (vistos.has(valor)) continue;
      vistos.add(valor);
      lista.push({
        valor,
        etiqueta: `${s.set_code} — ${s.set_rarity} [${s.set_name}]`,
        textoBusqueda: `${s.set_code} ${s.set_rarity} ${s.set_name}`.toLowerCase(),
      });
    }
    return lista;
  }, [card]);

  // Al cambiar de carta: si estamos editando, conserva la rareza actual; si es nueva, elige la primera oficial
  useEffect(() => {
    setFiltro('');
    const valorActual = value.trim();

    if (preservarValorInicial && valorActual && valorActual !== 'Sin especificar') {
      const existeEnOficiales = opcionesOficiales.some((o) => o.valor === valorActual);
      setModoManual(!existeEnOficiales);
      return;
    }

    if (opcionesOficiales.length > 0) {
      setModoManual(false);
      onChange(opcionesOficiales[0].valor);
    } else {
      setModoManual(true);
      onChange('Sin especificar');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.id]);

  const opcionesFiltradas = useMemo(() => {
    const termino = filtro.trim().toLowerCase();
    if (!termino) return opcionesOficiales;
    return opcionesOficiales.filter((o) => o.textoBusqueda.includes(termino));
  }, [opcionesOficiales, filtro]);

  return (
    <div className="space-y-2">
      <label className="block text-xs text-zinc-400">
        Rareza / Set Code ({opcionesOficiales.length} oficiales)
      </label>

      {opcionesOficiales.length > 5 && !modoManual && (
        <input
          type="text"
          value={filtro}
          onChange={(e) => setFiltro(e.target.value)}
          placeholder="Filtrar set o rareza (ej: RA01, Secret, Common)..."
          className="w-full rounded-lg bg-zinc-800/70 border border-zinc-700 px-3 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-indigo-500"
        />
      )}

      {opcionesOficiales.length > 0 && (
        <select
          value={modoManual ? OPCION_MANUAL : value}
          onChange={(e) => {
            if (e.target.value === OPCION_MANUAL) {
              setModoManual(true);
              onChange('');
            } else {
              setModoManual(false);
              onChange(e.target.value);
            }
          }}
          className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-indigo-500"
        >
          {opcionesFiltradas.map((op) => (
            <option key={op.valor} value={op.valor}>
              {op.etiqueta}
            </option>
          ))}
          <option value={OPCION_MANUAL}>+ Otra / Escribir manualmente...</option>
        </select>
      )}

      {filtro.trim() !== '' && opcionesFiltradas.length === 0 && !modoManual && (
        <p className="text-[11px] text-amber-400">
          No hay un set oficial que coincida con &ldquo;{filtro}&rdquo;. Si es un set nuevo o en español (-SP), elige &ldquo;Otra / Escribir manualmente&rdquo;.
        </p>
      )}

      {modoManual && (
        <input
          type="text"
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Ej: RA01-SP008 (QCR) o Común"
          className="w-full rounded-lg bg-zinc-800 border border-amber-700/70 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-amber-500"
        />
      )}
    </div>
  );
}