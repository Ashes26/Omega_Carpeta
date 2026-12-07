'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { EstadoPrestamo, Prestamo } from '@/types/database';

const ETIQUETA_ESTADO: Record<EstadoPrestamo, { texto: string; clase: string }> = {
  activo_sin_auditar: { texto: 'Sin auditar', clase: 'bg-amber-950 text-amber-300 border-amber-800' },
  activo_auditado: { texto: 'Activo (Auditado)', clase: 'bg-indigo-950 text-indigo-300 border-indigo-800' },
  devolucion_pendiente: { texto: 'Devolución por confirmar', clase: 'bg-sky-950 text-sky-300 border-sky-800' },
  devuelto: { texto: 'Devuelto', clase: 'bg-emerald-950 text-emerald-300 border-emerald-800' },
  rechazado: { texto: 'Rechazado', clase: 'bg-red-950 text-red-300 border-red-800' },
};

export default function MisPrestamosPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [prestamos, setPrestamos] = useState<Prestamo[]>([]);
  const [verCerrados, setVerCerrados] = useState(false);
  const [procesandoId, setProcesandoId] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase
      .from('prestamos')
      .select('*, prestador:perfiles!prestador_id(nombre), receptor:perfiles!receptor_id(nombre), base:bases(nombre)')
      .or(`receptor_id.eq.${user.id},prestador_id.eq.${user.id}`)
      .order('fecha_creacion', { ascending: false });

    if (data) setPrestamos(data as Prestamo[]);
  }, [user]);

  useEffect(() => {
    if (!loading) {
      if (!user) router.replace('/login');
      else cargar();
    }
  }, [loading, user, router, cargar]);

  const cambiarEstado = async (p: Prestamo, nuevoEstado: 'devolucion_pendiente' | 'devuelto') => {
    setProcesandoId(p.id);
    const { error } = await supabase
      .from('prestamos')
      .update({
        estado: nuevoEstado,
        ...(nuevoEstado === 'devuelto' ? { fecha_devolucion: new Date().toISOString() } : {}),
      })
      .eq('id', p.id);

    setProcesandoId(null);
    if (!error) cargar();
  };

  if (loading || !user) return null;

  const lista = prestamos.filter((p) =>
    verCerrados ? true : !['devuelto', 'rechazado'].includes(p.estado)
  );

  return (
    <main className="max-w-4xl mx-auto p-4 space-y-4 pb-20">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold">Mis Préstamos</h1>
          <p className="text-xs text-zinc-400">Cartas que tienes en tu poder o prestaste</p>
        </div>
        <label className="flex items-center gap-2 text-xs text-zinc-400">
          <input
            type="checkbox"
            checked={verCerrados}
            onChange={(e) => setVerCerrados(e.target.checked)}
            className="rounded"
          />
          Ver historial
        </label>
      </div>

      {lista.length === 0 ? (
        <p className="text-xs text-zinc-500 text-center py-10 bg-zinc-900 rounded-xl border border-zinc-800">
          No tienes préstamos activos en este momento.
        </p>
      ) : (
        <div className="space-y-2.5">
          {lista.map((p) => {
            const badge = ETIQUETA_ESTADO[p.estado];
            const estaActivo =
              p.estado === 'activo_sin_auditar' || p.estado === 'activo_auditado';
            const puedeCerrarDirecto =
              ((p.tipo === 'entre_jugadores' || p.tipo === 'a_externo') &&
                p.prestador_id === user.id) ||
              (p.tipo === 'externo_a_jugador' && p.receptor_id === user.id);

            const descripcionMovimiento =
              p.tipo === 'carpeta_a_jugador'
                ? 'Carpeta → Tú'
                : p.tipo === 'entre_jugadores'
                ? `${p.prestador?.nombre ?? 'Jugador'} → ${p.receptor?.nombre ?? 'Jugador'}`
                : p.tipo === 'a_externo'
                ? `Tú → ${p.nombre_externo} (Externo)`
                : `${p.nombre_externo} (Externo) → Tú`;

            return (
              <div
                key={p.id}
                className="bg-zinc-900 border border-zinc-800 rounded-xl p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {p.card_imagen_url && (
                      <img
                        src={p.card_imagen_url}
                        alt={p.card_nombre ?? 'Carta'}
                        className="w-10 h-14 object-cover rounded shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">
                        {p.cantidad}x {p.card_nombre ?? p.base?.nombre ?? 'Base'}
                      </p>
                      <p className="text-xs text-zinc-400 truncate">
                        {p.rareza} · {descripcionMovimiento}
                      </p>
                      {p.notas && (
                        <p className="text-[11px] text-zinc-500 mt-0.5 truncate">{p.notas}</p>
                      )}
                    </div>
                  </div>

                  <span
                    className={`shrink-0 text-[10px] font-medium px-2 py-0.5 rounded border ${badge.clase}`}
                  >
                    {badge.texto}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-zinc-800/80">
                  {p.foto_url ? (
                    <a
                      href={p.foto_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-indigo-400 hover:underline"
                    >
                      Ver foto
                    </a>
                  ) : (
                    <span className="text-[11px] text-zinc-600">
                      {new Date(p.fecha_creacion).toLocaleDateString()}
                    </span>
                  )}

                  {estaActivo && (
                    <div className="flex gap-2">
                      {p.tipo === 'carpeta_a_jugador' ? (
                        p.receptor_id === user.id && (
                          <button
                            disabled={procesandoId === p.id}
                            onClick={() => cambiarEstado(p, 'devolucion_pendiente')}
                            className="text-xs bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white px-3 py-1.5 rounded-lg font-medium"
                          >
                            Ya la devolví a la carpeta
                          </button>
                        )
                      ) : puedeCerrarDirecto ? (
                        <button
                          disabled={procesandoId === p.id}
                          onClick={() => cambiarEstado(p, 'devuelto')}
                          className="text-xs bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white px-3 py-1.5 rounded-lg font-medium"
                        >
                          Marcar como devuelto
                        </button>
                      ) : (
                        <button
                          disabled={procesandoId === p.id}
                          onClick={() => cambiarEstado(p, 'devolucion_pendiente')}
                          className="text-xs bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white px-3 py-1.5 rounded-lg font-medium"
                        >
                          Avisar devolución
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}