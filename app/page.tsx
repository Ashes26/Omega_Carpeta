'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Base, InventarioItem } from '@/types/database';
import { subirEvidencia } from '@/lib/uploadEvidencia';

export default function CatalogoPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [tab, setTab] = useState<'cartas' | 'bases'>('cartas');
  const [inventario, setInventario] = useState<InventarioItem[]>([]);
  const [bases, setBases] = useState<Base[]>([]);
  const [busqueda, setBusqueda] = useState('');
  const [soloDisponibles, setSoloDisponibles] = useState(true);
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'err'; texto: string } | null>(null);

  // Modal: pedir carta suelta
  const [cartaModal, setCartaModal] = useState<InventarioItem | null>(null);
  const [cantidadPedir, setCantidadPedir] = useState(1);
  const [notaModal, setNotaModal] = useState('');
  const [fotoFile, setFotoFile] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Modal: pedir base (completa o parcial)
  const [baseModal, setBaseModal] = useState<Base | null>(null);
  const [seleccionBase, setSeleccionBase] = useState<Record<string, number>>({});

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

  const abrirModalCarta = (item: InventarioItem) => {
    setCartaModal(item);
    setCantidadPedir(1);
    setNotaModal('');
    setFotoFile(null);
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
    setNotaModal('');
    setFotoFile(null);
    setBaseModal(base);
  };

  const confirmarPrestamoCarta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cartaModal || !user) return;
    setEnviando(true);

    try {
      let fotoUrl: string | null = null;
      if (fotoFile) {
        fotoUrl = await subirEvidencia(fotoFile, user.id);
      }

      const { error } = await supabase.from('prestamos').insert({
        tipo: 'carpeta_a_jugador',
        receptor_id: user.id,
        creado_por: user.id,
        inventario_id: cartaModal.id,
        base_id: cartaModal.base_id,
        card_id: cartaModal.card_id,
        card_nombre: cartaModal.nombre,
        card_imagen_url: cartaModal.imagen_url,
        rareza: cartaModal.set_code_rareza,
        cantidad: cantidadPedir,
        estado: 'activo_sin_auditar',
        foto_url: fotoUrl,
        notas: notaModal.trim() || null,
      });

      if (error) throw error;

      setCartaModal(null);
      mostrarAviso('ok', `Registrado: ${cantidadPedir}x ${cartaModal.nombre}. Queda pendiente de auditoría.`);
      cargarCatalogo();
    } catch (err: unknown) {
      mostrarAviso('err', err instanceof Error ? err.message : 'Error al registrar préstamo.');
    } finally {
      setEnviando(false);
    }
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

      const loteId = crypto.randomUUID();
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

      setBaseModal(null);
      mostrarAviso(
        'ok',
        `Registradas ${cartasElegidas.length} cartas de ${baseModal.nombre}. Pendiente de auditoría.`
      );
      cargarCatalogo();
    } catch (err: unknown) {
      mostrarAviso('err', err instanceof Error ? err.message : 'Error al pedir la base.');
    } finally {
      setEnviando(false);
    }
  };

  const cartasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return inventario.filter((item) => {
      if (soloDisponibles && item.stock_disponible <= 0) return false;
      if (!q) return true;
      return (
        item.nombre.toLowerCase().includes(q) ||
        item.set_code_rareza.toLowerCase().includes(q) ||
        (item.base?.nombre ?? '').toLowerCase().includes(q)
      );
    });
  }, [inventario, busqueda, soloDisponibles]);

  if (loading || !user) {
    return <div className="p-8 text-center text-sm text-zinc-400">Cargando carpeta...</div>;
  }

  return (
    <main className="max-w-4xl mx-auto p-4 space-y-4 pb-20">
      {/* Pestañas */}
      <div className="flex gap-2 bg-zinc-900 p-1 rounded-xl border border-zinc-800">
        <button
          onClick={() => setTab('cartas')}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg transition ${
            tab === 'cartas' ? 'bg-indigo-600 text-white' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          Cartas ({inventario.length})
        </button>
        <button
          onClick={() => setTab('bases')}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg transition ${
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
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar carta, rareza o base..."
              className="flex-1 rounded-lg bg-zinc-900 border border-zinc-800 px-3 py-2 text-sm focus:outline-none focus:border-indigo-500"
            />
            <label className="flex items-center gap-2 text-xs text-zinc-400 px-2">
              <input
                type="checkbox"
                checked={soloDisponibles}
                onChange={(e) => setSoloDisponibles(e.target.checked)}
                className="rounded bg-zinc-800 border-zinc-700"
              />
              Solo disponibles
            </label>
          </div>

          {cartasFiltradas.length === 0 ? (
            <p className="text-xs text-zinc-500 text-center py-10 bg-zinc-900 rounded-xl border border-zinc-800">
              No hay cartas que coincidan con tu búsqueda.
            </p>
          ) : (
            <div className="space-y-2">
              {cartasFiltradas.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 bg-zinc-900 border border-zinc-800 rounded-xl p-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {item.imagen_url && (
                      <img
                        src={item.imagen_url}
                        alt={item.nombre}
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
                        {item.tipo_propiedad === 'prestada_a_carpeta' && (
                          <span className="text-[10px] bg-amber-950 text-amber-300 border border-amber-800 px-1.5 py-0.5 rounded">
                            De: {item.dueno?.nombre ?? 'Jugador'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    disabled={item.stock_disponible <= 0}
                    onClick={() => abrirModalCarta(item)}
                    className="shrink-0 bg-indigo-600 hover:bg-indigo-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white text-xs font-medium px-3.5 py-2 rounded-lg transition"
                  >
                    {item.stock_disponible > 0 ? 'Pedir' : 'Agotada'}
                  </button>
                </div>
              ))}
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
                    disabled={disponibles === 0}
                    onClick={() => abrirModalBase(base)}
                    className="shrink-0 bg-indigo-600 hover:bg-indigo-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white text-xs font-medium px-3.5 py-2 rounded-lg"
                  >
                    Elegir cartas
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* MODAL: PEDIR CARTA SUELTA */}
      {cartaModal && (
        <div className="fixed inset-0 z-40 bg-black/75 flex items-end sm:items-center justify-center p-4">
          <form
            onSubmit={confirmarPrestamoCarta}
            className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center gap-3">
              {cartaModal.imagen_url && (
                <img
                  src={cartaModal.imagen_url}
                  alt={cartaModal.nombre}
                  className="w-12 h-17 rounded object-cover"
                />
              )}
              <div>
                <h3 className="font-bold text-sm">{cartaModal.nombre}</h3>
                <p className="text-xs text-zinc-400">{cartaModal.set_code_rareza}</p>
              </div>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                Cantidad (máx. {cartaModal.stock_disponible})
              </label>
              <input
                type="number"
                min={1}
                max={cartaModal.stock_disponible}
                value={cantidadPedir}
                onChange={(e) => setCantidadPedir(Number(e.target.value))}
                className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Foto de evidencia (opcional)</label>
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

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={enviando}
                className="flex-1 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium py-2.5 rounded-lg"
              >
                {enviando ? 'Registrando...' : 'Confirmar préstamo'}
              </button>
              <button
                type="button"
                onClick={() => setCartaModal(null)}
                className="px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm rounded-lg"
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
            onSubmit={confirmarPrestamoBase}
            className="w-full max-w-lg max-h-[85vh] flex flex-col bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4"
          >
            <div>
              <h3 className="font-bold text-sm">Pedir cartas de: {baseModal.nombre}</h3>
              <p className="text-xs text-zinc-400">
                Desmarca las cartas que ya tienes o ajusta la cantidad
              </p>
            </div>

            <div className="overflow-y-auto space-y-2 pr-1 flex-1">
              {inventario
                .filter((i) => i.base_id === baseModal.id && i.stock_disponible > 0)
                .map((item) => {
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
                          className="rounded"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-medium truncate">{item.nombre}</p>
                          <p className="text-[10px] text-zinc-400 truncate">
                            {item.set_code_rareza} (disp: {item.stock_disponible})
                          </p>
                        </div>
                      </label>

                      {cantActual > 0 && (
                        <input
                          type="number"
                          min={1}
                          max={item.stock_disponible}
                          value={cantActual}
                          onChange={(e) =>
                            setSeleccionBase((prev) => ({
                              ...prev,
                              [item.id]: Math.min(
                                item.stock_disponible,
                                Math.max(1, Number(e.target.value))
                              ),
                            }))
                          }
                          className="w-14 rounded bg-zinc-900 border border-zinc-700 px-2 py-1 text-xs text-center"
                        />
                      )}
                    </div>
                  );
                })}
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
                className="flex-1 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium py-2.5 rounded-lg"
              >
                {enviando ? 'Registrando...' : 'Confirmar selección'}
              </button>
              <button
                type="button"
                onClick={() => setBaseModal(null)}
                className="px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm rounded-lg"
              >
                Cancelar
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}