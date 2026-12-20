'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { EstadoPrestamo, Prestamo } from '@/types/database';

const ETIQUETA_ESTADO: Record<EstadoPrestamo, { texto: string; clase: string }> = {
  activo_sin_auditar: {
    texto: 'Sin auditar',
    clase: 'bg-amber-950/80 text-amber-300 border-amber-800/80',
  },
  activo_auditado: {
    texto: 'Auditado',
    clase: 'bg-indigo-950/80 text-indigo-300 border-indigo-800/80',
  },
  devolucion_pendiente: {
    texto: 'Por confirmar',
    clase: 'bg-sky-950/80 text-sky-300 border-sky-800/80',
  },
  devuelto: {
    texto: 'Devuelto',
    clase: 'bg-emerald-950/80 text-emerald-300 border-emerald-800/80',
  },
  rechazado: {
    texto: 'Rechazado',
    clase: 'bg-red-950/80 text-red-300 border-red-800/80',
  },
};

type TabPrestamos = 'recibidos' | 'prestados';

export default function MisPrestamosPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [prestamos, setPrestamos] = useState<Prestamo[]>([]);
  const [tab, setTab] = useState<TabPrestamos>('recibidos');
  const [verCerrados, setVerCerrados] = useState(false);
  const [procesandoId, setProcesandoId] = useState<string | null>(null);
  const [expandidos, setExpandidos] = useState<Record<string, boolean>>({});
  const [busquedaBase, setBusquedaBase] = useState<Record<string, string>>({});

  const toggleExpandido = (id: string) => {
    const estaAbierto = !!expandidos[id];
    setExpandidos((prev) => ({ ...prev, [id]: !estaAbierto }));
    if (estaAbierto) {
      setBusquedaBase((prev) => {
        const copia = { ...prev };
        delete copia[id];
        return copia;
      });
    }
  };

  const cargar = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase
      .from('prestamos')
      .select(
        '*, prestador:perfiles!prestador_id(nombre), receptor:perfiles!receptor_id(nombre), base:bases(nombre)'
      )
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

  const cambiarEstado = async (
    p: Prestamo,
    nuevoEstado: 'devolucion_pendiente' | 'devuelto'
  ) => {
    setProcesandoId(p.id);
    const { error } = await supabase
      .from('prestamos')
      .update({
        estado: nuevoEstado,
        ...(nuevoEstado === 'devuelto'
          ? { fecha_devolucion: new Date().toISOString() }
          : {}),
      })
      .eq('id', p.id);

    setProcesandoId(null);
    if (!error) cargar();
  };

  if (loading || !user) return null;

  const filtrados = prestamos.filter((p) =>
    verCerrados ? true : !['devuelto', 'rechazado'].includes(p.estado)
  );

  const recibidos = filtrados.filter((p) => p.receptor_id === user.id);
  const prestados = filtrados.filter(
    (p) => p.prestador_id === user.id && p.receptor_id !== user.id
  );

  const listaActual = tab === 'recibidos' ? recibidos : prestados;

  const obtenerContraparte = (p: Prestamo, esRecibido: boolean) => {
    if (esRecibido) {
      if (p.tipo === 'carpeta_a_jugador') return 'Carpeta del equipo';
      if (p.tipo === 'externo_a_jugador') return `${p.nombre_externo} (Externo)`;
      return p.prestador?.nombre ?? 'Jugador';
    }
    if (p.tipo === 'a_externo') return `${p.nombre_externo} (Externo)`;
    return p.receptor?.nombre ?? 'Jugador';
  };

  return (
    <main className="max-w-4xl mx-auto p-4 space-y-4 pb-20">
      {/* Cabecera */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-white">Mis Préstamos</h1>
          <p className="text-xs text-zinc-400">
            Controla qué cartas debes devolver y cuáles te deben
          </p>
        </div>

        <button
          type="button"
          onClick={() => setVerCerrados((prev) => !prev)}
          className={`shrink-0 text-xs font-medium px-3 py-1.5 rounded-lg border transition cursor-pointer ${
            verCerrados
              ? 'bg-zinc-800 text-white border-zinc-600'
              : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200'
          }`}
        >
          {verCerrados ? 'Ocultar historial' : 'Ver historial'}
        </button>
      </div>

      {/* Selector de pestañas */}
      <div className="grid grid-cols-2 gap-1.5 bg-zinc-900 p-1 rounded-xl border border-zinc-800">
        <button
          type="button"
          onClick={() => setTab('recibidos')}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs sm:text-sm font-medium transition cursor-pointer ${
            tab === 'recibidos'
              ? 'bg-indigo-600 text-white shadow'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <span>Pedí prestadas</span>
          <span
            className={`text-[11px] px-1.5 py-0.5 rounded-full font-semibold ${
              tab === 'recibidos'
                ? 'bg-indigo-500/80 text-white'
                : 'bg-zinc-800 text-zinc-300'
            }`}
          >
            {recibidos.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTab('prestados')}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs sm:text-sm font-medium transition cursor-pointer ${
            tab === 'prestados'
              ? 'bg-teal-600 text-white shadow'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <span>Presté</span>
          <span
            className={`text-[11px] px-1.5 py-0.5 rounded-full font-semibold ${
              tab === 'prestados'
                ? 'bg-teal-500/80 text-white'
                : 'bg-zinc-800 text-zinc-300'
            }`}
          >
            {prestados.length}
          </span>
        </button>
      </div>

      {/* Lista de tarjetas */}
      {listaActual.length === 0 ? (
        <div className="text-center py-12 px-4 bg-zinc-900/70 rounded-xl border border-zinc-800">
          <p className="text-sm text-zinc-400">
            {tab === 'recibidos'
              ? verCerrados
                ? 'No tienes registros de cartas que hayas pedido prestadas.'
                : 'No tienes cartas prestadas por devolver.'
              : verCerrados
              ? 'No tienes registros de cartas que hayas prestado.'
              : 'No tienes cartas prestadas a otros en este momento.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {listaActual.map((p) => {
            const esRecibido = tab === 'recibidos';
            const badge = ETIQUETA_ESTADO[p.estado];
            const estaActivo =
              p.estado === 'activo_sin_auditar' ||
              p.estado === 'activo_auditado';
            const puedeCerrarDirecto =
              ((p.tipo === 'entre_jugadores' || p.tipo === 'a_externo') &&
                p.prestador_id === user.id) ||
              (p.tipo === 'externo_a_jugador' && p.receptor_id === user.id);
            const puedeConfirmarDevolucion =
              p.tipo === 'entre_jugadores' &&
              p.prestador_id === user.id &&
              p.estado === 'devolucion_pendiente';

            const contraparte = obtenerContraparte(p, esRecibido);
            const detalle = Array.isArray(p.detalle_cartas) ? p.detalle_cartas : [];
            const totalCopias = detalle.reduce((acc, c) => acc + c.cantidad, 0);
            const textoFiltro = busquedaBase[p.id] ?? '';
            const filtroNormalizado = textoFiltro.trim().toLowerCase();
            const cartasFiltradas = filtroNormalizado
              ? detalle.filter(
                  (c) =>
                    c.card_nombre.toLowerCase().includes(filtroNormalizado) ||
                    c.rareza.toLowerCase().includes(filtroNormalizado)
                )
              : detalle;

            return (
              <div
                key={p.id}
                className={`bg-zinc-900 border border-zinc-800 border-l-4 ${
                  esRecibido ? 'border-l-indigo-500' : 'border-l-teal-500'
                } rounded-xl p-3.5 space-y-3`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    {p.card_imagen_url && (
                      <img
                        src={p.card_imagen_url}
                        alt={p.card_nombre ?? 'Carta'}
                        className="w-11 h-16 object-cover rounded shrink-0 border border-zinc-800"
                      />
                    )}
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-semibold text-zinc-100 leading-tight">
                        {p.cantidad}x {p.card_nombre ?? p.base?.nombre ?? 'Base'}
                      </p>

                      <p className="text-xs text-zinc-300">
                        <span className="text-zinc-500">
                          {esRecibido ? 'De: ' : 'A: '}
                        </span>
                        <span className="font-medium">{contraparte}</span>
                      </p>

                      {p.rareza && (
                        <p className="text-[11px] text-zinc-400 truncate">
                          {p.rareza}
                        </p>
                      )}

                      {p.notas && (
                        <p className="text-[11px] text-zinc-500 truncate">
                          Nota: {p.notas}
                        </p>
                      )}
                    </div>
                  </div>

                  <span
                    className={`shrink-0 text-[10px] font-medium px-2 py-0.5 rounded border ${badge.clase}`}
                  >
                    {badge.texto}
                  </span>
                </div>

                {/* Desglose opcional de cartas incluidas en una base */}
                {detalle.length > 0 && (
                  <div className="pt-1 space-y-2">
                    <button
                      type="button"
                      onClick={() => toggleExpandido(p.id)}
                      className="text-xs text-indigo-400 hover:text-indigo-300 font-medium cursor-pointer"
                    >
                      {expandidos[p.id]
                        ? `Ocultar cartas (${totalCopias})`
                        : `Ver cartas incluidas (${totalCopias})`}
                    </button>

                    {expandidos[p.id] && (
                      <div className="bg-zinc-950/60 border border-zinc-800 rounded-lg p-2.5 space-y-2">
                        {detalle.length > 6 && (
                          <div className="relative">
                            <input
                              type="text"
                              value={textoFiltro}
                              onChange={(e) =>
                                setBusquedaBase((prev) => ({
                                  ...prev,
                                  [p.id]: e.target.value,
                                }))
                              }
                              placeholder="Filtrar por nombre o rareza..."
                              className="w-full rounded-md bg-zinc-900 border border-zinc-700 px-2.5 py-1.5 pr-7 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-indigo-500"
                            />
                            {textoFiltro && (
                              <button
                                type="button"
                                onClick={() =>
                                  setBusquedaBase((prev) => ({
                                    ...prev,
                                    [p.id]: '',
                                  }))
                                }
                                aria-label="Limpiar filtro"
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 text-xs cursor-pointer"
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        )}

                        {cartasFiltradas.length === 0 ? (
                          <p className="text-[11px] text-zinc-500 text-center py-3">
                            Ninguna carta coincide con &ldquo;{textoFiltro}&rdquo;.
                          </p>
                        ) : (
                          <div className="max-h-72 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 pr-1">
                            {cartasFiltradas.map((c, idx) => (
                              <div
                                key={`${p.id}-${c.card_id}-${idx}`}
                                className="flex items-center gap-2.5 text-xs bg-zinc-900/60 rounded-md p-1.5 border border-zinc-800/70"
                              >
                                {c.card_imagen_url && (
                                  <img
                                    src={c.card_imagen_url}
                                    alt={c.card_nombre}
                                    loading="lazy"
                                    className="w-6 h-9 object-cover rounded shrink-0"
                                  />
                                )}
                                <div className="min-w-0">
                                  <p className="text-zinc-200 font-medium truncate">
                                    {c.cantidad}x {c.card_nombre}
                                  </p>
                                  <p className="text-[10px] text-zinc-400 truncate">
                                    {c.rareza}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Pie de tarjeta: fecha/foto y botones de acción */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800/80">
                  <div className="flex items-center gap-3 text-[11px] text-zinc-500">
                    <span>
                      {new Date(p.fecha_creacion).toLocaleDateString()}
                    </span>
                    {p.foto_url && (
                      <a
                        href={p.foto_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-indigo-400 hover:underline font-medium"
                      >
                        Ver foto
                      </a>
                    )}
                  </div>

                  {estaActivo && (
                    <div className="flex gap-2">
                      {p.tipo === 'carpeta_a_jugador' ? (
                        p.receptor_id === user.id && (
                          <button
                            disabled={procesandoId === p.id}
                            onClick={() =>
                              cambiarEstado(p, 'devolucion_pendiente')
                            }
                            className="text-xs bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white px-3 py-1.5 rounded-lg font-medium transition cursor-pointer"
                          >
                            Ya la devolví a la carpeta
                          </button>
                        )
                      ) : puedeCerrarDirecto ? (
                        <button
                          disabled={procesandoId === p.id}
                          onClick={() => cambiarEstado(p, 'devuelto')}
                          className="text-xs bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white px-3 py-1.5 rounded-lg font-medium transition cursor-pointer"
                        >
                          Marcar como devuelto
                        </button>
                      ) : (
                        <button
                          disabled={procesandoId === p.id}
                          onClick={() =>
                            cambiarEstado(p, 'devolucion_pendiente')
                          }
                          className="text-xs bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white px-3 py-1.5 rounded-lg font-medium transition cursor-pointer"
                        >
                          Avisar devolución
                        </button>
                      )}
                    </div>
                  )}

                  {puedeConfirmarDevolucion && (
                    <button
                      disabled={procesandoId === p.id}
                      onClick={() => cambiarEstado(p, 'devuelto')}
                      className="text-xs bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white px-3 py-1.5 rounded-lg font-medium transition cursor-pointer"
                    >
                      Confirmar recibido
                    </button>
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