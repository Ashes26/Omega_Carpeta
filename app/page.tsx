'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Base, InventarioItem } from '@/types/database';
import { subirEvidencia } from '@/lib/uploadEvidencia';
import { FiltrosCatalogoModal } from '@/components/FiltrosCatalogoModal';
import { CantidadInput } from '@/components/CantidadInput';
import {
  contarFiltrosActivos,
  FILTROS_INICIALES,
  filtrarInventario,
  FiltrosCatalogo,
} from '@/lib/ygoMetadata';

export default function CatalogoPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [tab, setTab] = useState<'cartas' | 'bases'>('cartas');
  const [inventario, setInventario] = useState<InventarioItem[]>([]);
  const [bases, setBases] = useState<Base[]>([]);
  const [busqueda, setBusqueda] = useState('');
  const [soloDisponibles, setSoloDisponibles] = useState(true);
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'err'; texto: string } | null>(null);

  // Carrito de cartas sueltas: { [inventario_id]: cantidad }
  const [carrito, setCarrito] = useState<Record<string, number>>({});
  const [mostrarModalCarrito, setMostrarModalCarrito] = useState(false);

  // Campos compartidos para confirmar préstamo (carrito o base)
  const [notaModal, setNotaModal] = useState('');
  const [fotoFile, setFotoFile] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Modal: pedir base (completa o parcial)
  const [baseModal, setBaseModal] = useState<Base | null>(null);
  const [seleccionBase, setSeleccionBase] = useState<Record<string, number>>({});
  const [busquedaModalBase, setBusquedaModalBase] = useState('');

  const [filtros, setFiltros] = useState<FiltrosCatalogo>(FILTROS_INICIALES);
  const [mostrarFiltros, setMostrarFiltros] = useState(false);

  const cargarCatalogo = useCallback(async () => {
    const [resInv, resBases] = await Promise.all([
      supabase
        .from('inventario_carpeta')
        .select('*, dueno:perfiles(nombre), base:bases(nombre)')
        .order('nombre'),
      supabase.from('bases').select('*').eq('en_carpeta', true).order('nombre'),
    ]);

    if (resInv.data) setInventario(resInv.data as InventarioItem[]);
    if (resBases.data) setBases(resBases.data as Base[]);
  }, []);

  useEffect(() => {
    if (!loading) {
      if (!user) router.replace('/login');
      else cargarCatalogo();
    }
  }, [loading, user, router, cargarCatalogo]);

  const mostrarAviso = (tipo: 'ok' | 'err', texto: string) => {
    setAviso({ tipo, texto });
    setTimeout(() => setAviso(null), 4500);
  };

  const etiquetaOrigen = (item: InventarioItem) =>
    item.tipo_propiedad === 'prestada_a_carpeta'
      ? `De: ${item.dueno?.nombre ?? 'Jugador'}`
      : 'Carpeta';

  // Manejo del carrito
  const cambiarCantidadCarrito = (item: InventarioItem, nuevaCant: number) => {
    setCarrito((prev) => {
      const siguiente = { ...prev };
      if (nuevaCant <= 0) {
        delete siguiente[item.id];
      } else {
        siguiente[item.id] = Math.min(item.stock_disponible, nuevaCant);
      }
      return siguiente;
    });
  };

  const itemsCarrito = useMemo(() => {
    return inventario
      .filter((item) => (carrito[item.id] ?? 0) > 0)
      .map((item) => ({
        item,
        cantidad: Math.min(carrito[item.id], item.stock_disponible),
      }))
      .filter((entry) => entry.cantidad > 0);
  }, [inventario, carrito]);

  const totalCopiasCarrito = useMemo(
    () => itemsCarrito.reduce((acc, entry) => acc + entry.cantidad, 0),
    [itemsCarrito]
  );

  const abrirModalCarrito = () => {
    setNotaModal('');
    setFotoFile(null);
    setMostrarModalCarrito(true);
  };

  const confirmarPrestamoCarrito = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || itemsCarrito.length === 0) return;
    setEnviando(true);

    try {
      let fotoUrl: string | null = null;
      if (fotoFile) {
        fotoUrl = await subirEvidencia(fotoFile, user.id);
      }

      const loteId = itemsCarrito.length > 1 ? crypto.randomUUID() : null;

      const filas = itemsCarrito.map(({ item, cantidad }) => ({
        tipo: 'carpeta_a_jugador',
        receptor_id: user.id,
        creado_por: user.id,
        inventario_id: item.id,
        base_id: item.base_id,
        lote_id: loteId,
        card_id: item.card_id,
        card_nombre: item.nombre,
        card_imagen_url: item.imagen_url,
        rareza: item.set_code_rareza,
        cantidad,
        estado: 'activo_sin_auditar',
        foto_url: fotoUrl,
        notas: notaModal.trim() || null,
      }));

      const { error } = await supabase.from('prestamos').insert(filas);
      if (error) throw error;

      setCarrito({});
      setNotaModal('');
      setFotoFile(null);
      setMostrarModalCarrito(false);
      mostrarAviso(
        'ok',
        itemsCarrito.length === 1
          ? `Registrado: ${itemsCarrito[0].cantidad}x ${itemsCarrito[0].item.nombre}. Pendiente de auditoría.`
          : `Registrado lote de ${itemsCarrito.length} cartas (${totalCopiasCarrito} copias). Pendiente de auditoría.`
      );
      cargarCatalogo();
    } catch (err: unknown) {
      mostrarAviso('err', err instanceof Error ? err.message : 'Error al registrar el préstamo.');
    } finally {
      setEnviando(false);
    }
  };

  const abrirModalBase = (base: Base) => {
    const cartasDeBase = inventario.filter(
      (i) => i.base_id === base.id && i.stock_disponible > 0
    );
    const inicial: Record<string, number> = {};
    for (const c of cartasDeBase) {
      inicial[c.id] = c.stock_disponible;
    }
    setSeleccionBase(inicial);
    setBusquedaModalBase('');
    setNotaModal('');
    setFotoFile(null);
    setBaseModal(base);
  };

  const cerrarModalBase = () => {
    setBaseModal(null);
    setBusquedaModalBase('');
    setNotaModal('');
    setFotoFile(null);
  };

  const confirmarPrestamoBase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!baseModal || !user) return;

    const cartasElegidas = inventario.filter(
      (i) => i.base_id === baseModal.id && (seleccionBase[i.id] ?? 0) > 0
    );

    if (cartasElegidas.length === 0) {
      mostrarAviso('err', 'Selecciona al menos una carta de la base.');
      return;
    }

    setEnviando(true);
    try {
      let fotoUrl: string | null = null;
      if (fotoFile) {
        fotoUrl = await subirEvidencia(fotoFile, user.id);
      }

      const loteId = cartasElegidas.length > 1 ? crypto.randomUUID() : null;
      const filas = cartasElegidas.map((item) => ({
        tipo: 'carpeta_a_jugador',
        receptor_id: user.id,
        creado_por: user.id,
        inventario_id: item.id,
        base_id: baseModal.id,
        lote_id: loteId,
        card_id: item.card_id,
        card_nombre: item.nombre,
        card_imagen_url: item.imagen_url,
        rareza: item.set_code_rareza,
        cantidad: seleccionBase[item.id],
        estado: 'activo_sin_auditar',
        foto_url: fotoUrl,
        notas: notaModal.trim() || `Lote de ${baseModal.nombre}`,
      }));

      const { error } = await supabase.from('prestamos').insert(filas);
      if (error) throw error;

      const nombreBase = baseModal.nombre;
      setSeleccionBase({});
      cerrarModalBase();
      mostrarAviso(
        'ok',
        `Registradas ${cartasElegidas.length} cartas de ${nombreBase}. Pendiente de auditoría.`
      );
      cargarCatalogo();
    } catch (err: unknown) {
      mostrarAviso('err', err instanceof Error ? err.message : 'Error al pedir la base.');
    } finally {
      setEnviando(false);
    }
  };

  const racesDisponibles = useMemo(() => {
    const set = new Set<string>();
    for (const item of inventario) {
      if (item.card_type === 'Monster' && item.race) set.add(item.race);
    }
    return Array.from(set).sort();
  }, [inventario]);

  const filtrosActivos = useMemo(() => contarFiltrosActivos(filtros), [filtros]);

  const cartasFiltradas = useMemo(
    () => filtrarInventario(inventario, busqueda, soloDisponibles, filtros),
    [inventario, busqueda, soloDisponibles, filtros]
  );

  const cartasDisponiblesModalBase = useMemo(() => {
    if (!baseModal) return [];
    return inventario.filter(
      (i) => i.base_id === baseModal.id && i.stock_disponible > 0
    );
  }, [inventario, baseModal]);

  const cartasFiltradasModalBase = useMemo(() => {
    const q = busquedaModalBase.trim().toLowerCase();
    if (!q) return cartasDisponiblesModalBase;
    return cartasDisponiblesModalBase.filter(
      (i) =>
        i.nombre.toLowerCase().includes(q) ||
        i.set_code_rareza.toLowerCase().includes(q)
    );
  }, [cartasDisponiblesModalBase, busquedaModalBase]);

  if (loading || !user) {
    return <div className="p-8 text-center text-sm text-zinc-400">Cargando carpeta...</div>;
  }

  return (
    <main className="max-w-4xl mx-auto p-4 space-y-4 pb-28">
      {/* Pestañas */}
      <div className="flex gap-2 bg-zinc-900 p-1 rounded-xl border border-zinc-800">
        <button
          type="button"
          onClick={() => setTab('cartas')}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg transition cursor-pointer ${
            tab === 'cartas' ? 'bg-indigo-600 text-white' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          Cartas ({inventario.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('bases')}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg transition cursor-pointer ${
            tab === 'bases' ? 'bg-indigo-600 text-white' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          Bases ({bases.length})
        </button>
      </div>

      {aviso && (
        <div
          className={`text-xs p-3 rounded-lg border ${
            aviso.tipo === 'ok'
              ? 'bg-emerald-950/60 border-emerald-800 text-emerald-300'
              : 'bg-red-950/60 border-red-800 text-red-300'
          }`}
        >
          {aviso.texto}
        </div>
      )}

      {/* VISTA: CARTAS */}
      {tab === 'cartas' && (
        <>
          <div className="space-y-2">
            <div className="flex gap-2">
              <input
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder={
                  filtros.buscarEnTexto
                    ? 'Buscar por nombre, efecto, rareza o base...'
                    : 'Buscar carta, rareza o base...'
                }
                className="flex-1 rounded-lg bg-zinc-900 border border-zinc-800 px-3 py-2 text-sm focus:outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={() => setMostrarFiltros(true)}
                className={`shrink-0 px-3 py-2 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  filtrosActivos > 0
                    ? 'bg-indigo-600 border-indigo-500 text-white'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-200 hover:bg-zinc-800'
                }`}
              >
                Filtros{filtrosActivos > 0 ? ` (${filtrosActivos})` : ''}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <label className="flex items-center gap-2 text-xs text-zinc-400">
                <input
                  type="checkbox"
                  checked={soloDisponibles}
                  onChange={(e) => setSoloDisponibles(e.target.checked)}
                  className="rounded bg-zinc-800 border-zinc-700"
                />
                Solo disponibles
              </label>

              {filtrosActivos > 0 && (
                <button
                  type="button"
                  onClick={() => setFiltros(FILTROS_INICIALES)}
                  className="text-[11px] text-indigo-400 hover:text-indigo-300 cursor-pointer"
                >
                  Limpiar filtros ({cartasFiltradas.length} resultados)
                </button>
              )}
            </div>
          </div>

          {cartasFiltradas.length === 0 ? (
            <p className="text-xs text-zinc-500 text-center py-10 bg-zinc-900 rounded-xl border border-zinc-800">
              No hay cartas que coincidan con tu búsqueda.
            </p>
          ) : (
            <div className="space-y-2">
              {cartasFiltradas.map((item) => {
                const enCarrito = carrito[item.id] ?? 0;

                return (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between gap-3 bg-zinc-900 border rounded-xl p-3 transition ${
                      enCarrito > 0 ? 'border-indigo-600/80 bg-indigo-950/20' : 'border-zinc-800'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {item.imagen_url && (
                        <img
                          src={item.imagen_url}
                          alt={item.nombre}
                          loading="lazy"
                          className="w-11 h-16 object-cover rounded shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{item.nombre}</p>
                        <p className="text-xs text-zinc-400 truncate">{item.set_code_rareza}</p>
                        <div className="flex flex-wrap gap-1.5 mt-1">
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                              item.stock_disponible > 0
                                ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                                : 'bg-zinc-800 text-zinc-500'
                            }`}
                          >
                            Disp: {item.stock_disponible}/{item.stock_total}
                          </span>
                          {item.base?.nombre && (
                            <span className="text-[10px] bg-indigo-950 text-indigo-300 border border-indigo-800 px-1.5 py-0.5 rounded">
                              {item.base.nombre}
                            </span>
                          )}
                          {item.tipo_propiedad === 'prestada_a_carpeta' ? (
                            <span className="text-[10px] bg-amber-950 text-amber-300 border border-amber-800 px-1.5 py-0.5 rounded">
                              De: {item.dueno?.nombre ?? 'Jugador'}
                            </span>
                          ) : (
                            <span className="text-[10px] bg-zinc-800 text-zinc-300 border border-zinc-700 px-1.5 py-0.5 rounded">
                              Carpeta
                            </span>
                          )}
                          {item.banlist_tcg === 'Forbidden' && (
                            <span className="text-[10px] bg-red-950 text-red-300 border border-red-800 px-1.5 py-0.5 rounded font-semibold">
                              TCG: 0
                            </span>
                          )}
                          {item.banlist_tcg === 'Limited' && (
                            <span className="text-[10px] bg-orange-950 text-orange-300 border border-orange-800 px-1.5 py-0.5 rounded font-semibold">
                              TCG: 1
                            </span>
                          )}
                          {item.banlist_tcg === 'Semi-Limited' && (
                            <span className="text-[10px] bg-amber-950 text-amber-300 border border-amber-800 px-1.5 py-0.5 rounded font-semibold">
                              TCG: 2
                            </span>
                          )}
                          {item.genesys_points !== null &&
                            item.genesys_points !== undefined &&
                            item.genesys_points > 0 && (
                              <span className="text-[10px] bg-sky-950 text-sky-300 border border-sky-800 px-1.5 py-0.5 rounded font-semibold">
                                Genesys: {item.genesys_points} pts
                              </span>
                            )}
                        </div>
                      </div>
                    </div>

                    {item.stock_disponible <= 0 ? (
                      <span className="shrink-0 bg-zinc-800 text-zinc-500 text-xs font-medium px-3 py-2 rounded-lg">
                        Agotada
                      </span>
                    ) : enCarrito === 0 ? (
                      <button
                        type="button"
                        onClick={() => cambiarCantidadCarrito(item, 1)}
                        className="shrink-0 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium px-3 py-2 rounded-lg transition cursor-pointer"
                      >
                        + Añadir
                      </button>
                    ) : (
                      <div className="shrink-0 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => cambiarCantidadCarrito(item, enCarrito - 1)}
                          className="w-7 h-7 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-sm font-bold cursor-pointer"
                        >
                          −
                        </button>
                        <span className="w-6 text-center text-xs font-bold text-indigo-300">
                          {enCarrito}
                        </span>
                        <button
                          type="button"
                          disabled={enCarrito >= item.stock_disponible}
                          onClick={() => cambiarCantidadCarrito(item, enCarrito + 1)}
                          className="w-7 h-7 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:bg-zinc-800 disabled:text-zinc-600 text-white text-sm font-bold cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* VISTA: BASES */}
      {tab === 'bases' && (
        <div className="space-y-3">
          {bases.length === 0 ? (
            <p className="text-xs text-zinc-500 text-center py-10 bg-zinc-900 rounded-xl border border-zinc-800">
              Aún no hay bases registradas en la carpeta.
            </p>
          ) : (
            bases.map((base) => {
              const cartas = inventario.filter((i) => i.base_id === base.id);
              const disponibles = cartas.filter((i) => i.stock_disponible > 0).length;
              return (
                <div
                  key={base.id}
                  className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 flex items-center justify-between gap-3"
                >
                  <div>
                    <h3 className="text-sm font-bold">{base.nombre}</h3>
                    {base.descripcion && (
                      <p className="text-xs text-zinc-400 mt-0.5">{base.descripcion}</p>
                    )}
                    <p className="text-xs text-zinc-400 mt-1">
                      {disponibles} de {cartas.length} referencias con stock disponible
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={disponibles === 0}
                    onClick={() => abrirModalBase(base)}
                    className="shrink-0 bg-indigo-600 hover:bg-indigo-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white text-xs font-medium px-3.5 py-2 rounded-lg cursor-pointer"
                  >
                    Elegir cartas
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* BARRA FLOTANTE DEL CARRITO */}
      {tab === 'cartas' && itemsCarrito.length > 0 && (
        <div className="fixed bottom-4 left-4 right-4 z-30 max-w-4xl mx-auto">
          <div className="bg-zinc-900/95 backdrop-blur border border-indigo-500/70 shadow-2xl rounded-2xl p-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-zinc-100">
                {itemsCarrito.length} {itemsCarrito.length === 1 ? 'carta' : 'cartas'} ({totalCopiasCarrito}{' '}
                {totalCopiasCarrito === 1 ? 'copia' : 'copias'})
              </p>
              <button
                type="button"
                onClick={() => setCarrito({})}
                className="text-[11px] text-zinc-400 hover:text-red-400 cursor-pointer"
              >
                Vaciar selección
              </button>
            </div>
            <button
              type="button"
              onClick={abrirModalCarrito}
              className="shrink-0 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition cursor-pointer"
            >
              Revisar y pedir →
            </button>
          </div>
        </div>
      )}

      {/* MODAL: CONFIRMAR CARRITO DE CARTAS */}
      {mostrarModalCarrito && (
        <div className="fixed inset-0 z-40 bg-black/75 flex items-end sm:items-center justify-center p-4">
          <form
            autoComplete="off"
            onSubmit={confirmarPrestamoCarrito}
            className="w-full max-w-lg max-h-[85vh] flex flex-col bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4"
          >
            <div>
              <h3 className="font-bold text-sm">
                Confirmar préstamo ({itemsCarrito.length}{' '}
                {itemsCarrito.length === 1 ? 'carta' : 'cartas'})
              </h3>
              <p className="text-xs text-zinc-400">
                Todas quedarán agrupadas en un mismo lote con una sola foto
              </p>
            </div>

            <div className="overflow-y-auto space-y-2 pr-1 flex-1">
              {itemsCarrito.map(({ item, cantidad }) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 bg-zinc-800/60 rounded-lg p-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.imagen_url && (
                      <img
                        src={item.imagen_url}
                        alt={item.nombre}
                        loading="lazy"
                        className="w-8 h-12 object-cover rounded shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{item.nombre}</p>
                      <p className="text-[10px] text-zinc-400 truncate">
                        {item.set_code_rareza} · {etiquetaOrigen(item)}
                        {item.base?.nombre ? ` · ${item.base.nombre}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => cambiarCantidadCarrito(item, cantidad - 1)}
                      className="w-6 h-6 rounded bg-zinc-900 hover:bg-zinc-700 text-xs font-bold cursor-pointer"
                    >
                      −
                    </button>
                    <span className="w-5 text-center text-xs font-semibold">{cantidad}</span>
                    <button
                      type="button"
                      disabled={cantidad >= item.stock_disponible}
                      onClick={() => cambiarCantidadCarrito(item, cantidad + 1)}
                      className="w-6 h-6 rounded bg-zinc-900 hover:bg-zinc-700 disabled:opacity-40 text-xs font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2.5 border-t border-zinc-800 pt-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Foto de evidencia (opcional)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => setFotoFile(e.target.files?.[0] ?? null)}
                  className="w-full text-xs text-zinc-400 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-zinc-800 file:text-zinc-200"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Nota (opcional)</label>
                <input
                  type="text"
                  value={notaModal}
                  onChange={(e) => setNotaModal(e.target.value)}
                  placeholder="Ej: Para el local de hoy"
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={enviando || itemsCarrito.length === 0}
                className="flex-1 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium py-2.5 rounded-lg cursor-pointer"
              >
                {enviando ? 'Registrando...' : 'Confirmar préstamo'}
              </button>
              <button
                type="button"
                onClick={() => setMostrarModalCarrito(false)}
                className="px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: PEDIR BASE (COMPLETA O PARCIAL) */}
      {baseModal && (
        <div className="fixed inset-0 z-40 bg-black/75 flex items-end sm:items-center justify-center p-4">
          <form
            autoComplete="off"
            onSubmit={confirmarPrestamoBase}
            className="w-full max-w-lg max-h-[85vh] flex flex-col bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4"
          >
            <div>
              <h3 className="font-bold text-sm">Pedir cartas de: {baseModal.nombre}</h3>
              <p className="text-xs text-zinc-400">
                Desmarca las cartas que ya tienes o ajusta la cantidad
              </p>
            </div>

            {cartasDisponiblesModalBase.length > 6 && (
              <div className="relative">
                <input
                  type="text"
                  value={busquedaModalBase}
                  onChange={(e) => setBusquedaModalBase(e.target.value)}
                  placeholder="Filtrar carta por nombre o rareza..."
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-1.5 pr-7 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-indigo-500"
                />
                {busquedaModalBase && (
                  <button
                    type="button"
                    onClick={() => setBusquedaModalBase('')}
                    aria-label="Limpiar filtro"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 text-xs cursor-pointer"
                  >
                    ✕
                  </button>
                )}
              </div>
            )}

            <div className="overflow-y-auto space-y-2 pr-1 flex-1">
              {cartasFiltradasModalBase.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-6">
                  Ninguna carta coincide con &ldquo;{busquedaModalBase}&rdquo;.
                </p>
              ) : (
                cartasFiltradasModalBase.map((item) => {
                  const cantActual = seleccionBase[item.id] ?? 0;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 bg-zinc-800/60 rounded-lg p-2.5"
                    >
                      <label className="flex items-center gap-2.5 min-w-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cantActual > 0}
                          onChange={(e) =>
                            setSeleccionBase((prev) => ({
                              ...prev,
                              [item.id]: e.target.checked ? item.stock_disponible : 0,
                            }))
                          }
                          className="rounded shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-medium truncate">{item.nombre}</p>
                          <p className="text-[10px] text-zinc-400 truncate">
                            {item.set_code_rareza} · {etiquetaOrigen(item)} (disp: {item.stock_disponible})
                          </p>
                        </div>
                      </label>

                      {cantActual > 0 && (
                        <div className="w-28 shrink-0">
                          <CantidadInput
                            value={cantActual}
                            min={1}
                            max={item.stock_disponible}
                            onChange={(val) =>
                              setSeleccionBase((prev) => ({
                                ...prev,
                                [item.id]: val,
                              }))
                            }
                          />
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="space-y-2 border-t border-zinc-800 pt-3">
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => setFotoFile(e.target.files?.[0] ?? null)}
                className="w-full text-xs text-zinc-400 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-zinc-800 file:text-zinc-200"
              />
              <input
                type="text"
                value={notaModal}
                onChange={(e) => setNotaModal(e.target.value)}
                placeholder="Nota opcional..."
                className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-xs"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={enviando}
                className="flex-1 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium py-2.5 rounded-lg cursor-pointer"
              >
                {enviando ? 'Registrando...' : 'Confirmar selección'}
              </button>
              <button
                type="button"
                onClick={cerrarModalBase}
                className="px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </form>
        </div>
      )}

      <FiltrosCatalogoModal
        abierto={mostrarFiltros}
        filtros={filtros}
        racesDisponibles={racesDisponibles}
        totalResultados={cartasFiltradas.length}
        onChange={setFiltros}
        onCerrar={() => setMostrarFiltros(false)}
      />
    </main>
  );
}