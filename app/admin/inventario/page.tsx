'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Base, InventarioItem, Perfil, TipoPropiedad, YgoCard } from '@/types/database';
import { YgoCardSearch } from '@/components/YgoCardSearch';
import { RarezaSelector } from '@/components/RarezaSelector';

export default function AdminInventarioPage() {
  const { user, esAdmin, loading } = useAuth();
  const router = useRouter();

  const [perfiles, setPerfiles] = useState<Perfil[]>([]);
  const [bases, setBases] = useState<Base[]>([]);
  const [inventario, setInventario] = useState<InventarioItem[]>([]);
  const [filtro, setFiltro] = useState('');
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'err'; texto: string } | null>(null);

  // Estado formulario: Nueva Base
  const [mostrarFormBase, setMostrarFormBase] = useState(false);
  const [baseNombre, setBaseNombre] = useState('');
  const [baseDesc, setBaseDesc] = useState('');
  const [basePropiedad, setBasePropiedad] = useState<TipoPropiedad>('donada');
  const [baseDuenoId, setBaseDuenoId] = useState('');

  // Estado formulario: Agregar Carta
  const [cartaSeleccionada, setCartaSeleccionada] = useState<YgoCard | null>(null);
  const [rareza, setRareza] = useState('Común');
  const [cantidad, setCantidad] = useState(1);
  const [tipoPropiedad, setTipoPropiedad] = useState<TipoPropiedad>('donada');
  const [duenoId, setDuenoId] = useState('');
  const [baseId, setBaseId] = useState('');
  const [guardando, setGuardando] = useState(false);

  const cargarDatos = useCallback(async () => {
    const [resPerfiles, resBases, resInv] = await Promise.all([
      supabase.from('perfiles').select('*').order('nombre'),
      supabase.from('bases').select('*').eq('en_carpeta', true).order('nombre'),
      supabase
        .from('inventario_carpeta')
        .select('*, dueno:perfiles(nombre), base:bases(nombre)')
        .order('updated_at', { ascending: false }),
    ]);

    if (resPerfiles.data) setPerfiles(resPerfiles.data as Perfil[]);
    if (resBases.data) setBases(resBases.data as Base[]);
    if (resInv.data) setInventario(resInv.data as InventarioItem[]);
  }, []);

  useEffect(() => {
    if (!loading) {
      if (!user) router.replace('/login');
      else if (!esAdmin) router.replace('/');
      else cargarDatos();
    }
  }, [loading, user, esAdmin, router, cargarDatos]);

  const mostrarAviso = (tipo: 'ok' | 'err', texto: string) => {
    setMensaje({ tipo, texto });
    setTimeout(() => setMensaje(null), 4000);
  };

  const handleCrearBase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!baseNombre.trim()) return;
    if (basePropiedad === 'prestada_a_carpeta' && !baseDuenoId) {
      mostrarAviso('err', 'Selecciona de quién es la base prestada.');
      return;
    }

    const { error } = await supabase.from('bases').insert({
      nombre: baseNombre.trim(),
      descripcion: baseDesc.trim() || null,
      en_carpeta: true,
      tipo_propiedad: basePropiedad,
      dueno_id: basePropiedad === 'prestada_a_carpeta' ? baseDuenoId : null,
    });

    if (error) {
      mostrarAviso('err', error.message);
      return;
    }

    setBaseNombre('');
    setBaseDesc('');
    setBaseDuenoId('');
    setMostrarFormBase(false);
    mostrarAviso('ok', 'Base creada correctamente.');
    cargarDatos();
  };

  const handleAgregarCarta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cartaSeleccionada) return;
    if (tipoPropiedad === 'prestada_a_carpeta' && !duenoId) {
      mostrarAviso('err', 'Indica el dueño de la carta prestada a la carpeta.');
      return;
    }

    setGuardando(true);
    const { error } = await supabase.from('inventario_carpeta').insert({
      card_id: cartaSeleccionada.id,
      nombre: cartaSeleccionada.name,
      imagen_url: cartaSeleccionada.card_images[0]?.image_url_small ?? null,
      set_code_rareza: rareza.trim() || 'Sin especificar',
      stock_total: cantidad,
      stock_disponible: cantidad,
      tipo_propiedad: tipoPropiedad,
      dueno_id: tipoPropiedad === 'prestada_a_carpeta' ? duenoId : null,
      base_id: baseId || null,
    });
    setGuardando(false);

    if (error) {
      if (error.code === '23505') {
        mostrarAviso('err', 'Esa carta con la misma rareza, dueño y base ya existe. Usa el botón +1 en la lista de abajo.');
      } else {
        mostrarAviso('err', error.message);
      }
      return;
    }

    setCartaSeleccionada(null);
    setRareza('Común');
    setCantidad(1);
    mostrarAviso('ok', 'Carta agregada al inventario.');
    cargarDatos();
  };

  const ajustarStock = async (item: InventarioItem, delta: number) => {
    const nuevoTotal = item.stock_total + delta;
    const nuevoDisponible = item.stock_disponible + delta;

    if (nuevoTotal < 0 || nuevoDisponible < 0) {
      mostrarAviso('err', 'No puedes bajar el stock por debajo de las copias prestadas actualmente.');
      return;
    }

    const { error } = await supabase
      .from('inventario_carpeta')
      .update({
        stock_total: nuevoTotal,
        stock_disponible: nuevoDisponible,
        updated_at: new Date().toISOString(),
      })
      .eq('id', item.id);

    if (error) {
      mostrarAviso('err', error.message);
      return;
    }
    cargarDatos();
  };

  if (loading || !esAdmin) {
    return <div className="p-6 text-center text-sm text-zinc-400">Verificando permisos...</div>;
  }

  const inventarioFiltrado = inventario.filter(
    (item) =>
      item.nombre.toLowerCase().includes(filtro.toLowerCase()) ||
      (item.base?.nombre ?? '').toLowerCase().includes(filtro.toLowerCase()) ||
      item.set_code_rareza.toLowerCase().includes(filtro.toLowerCase())
  );

  return (
    <main className="max-w-4xl mx-auto p-4 space-y-6 pb-16">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold">Gestión de Carpeta</h1>
          <p className="text-xs text-zinc-400">Carga cartas sueltas o agrúpalas en bases</p>
        </div>
        <button
          onClick={() => setMostrarFormBase(!mostrarFormBase)}
          className="text-xs bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 px-3 py-2 rounded-lg transition"
        >
          {mostrarFormBase ? 'Cerrar' : '+ Nueva Base'}
        </button>
      </div>

      {mensaje && (
        <div
          className={`text-xs p-3 rounded-lg border ${
            mensaje.tipo === 'ok'
              ? 'bg-emerald-950/60 border-emerald-800 text-emerald-300'
              : 'bg-red-950/60 border-red-800 text-red-300'
          }`}
        >
          {mensaje.texto}
        </div>
      )}

      {/* FORMULARIO: CREAR BASE */}
      {mostrarFormBase && (
        <form
          onSubmit={handleCrearBase}
          className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-3"
        >
          <h2 className="text-sm font-semibold text-amber-400">Nueva Base en Carpeta</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={baseNombre}
              onChange={(e) => setBaseNombre(e.target.value)}
              placeholder="Nombre (Ej: Base Fiendsmith)"
              className="rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={baseDesc}
              onChange={(e) => setBaseDesc(e.target.value)}
              placeholder="Descripción opcional"
              className="rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
            />
            <select
              value={basePropiedad}
              onChange={(e) => setBasePropiedad(e.target.value as TipoPropiedad)}
              className="rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
            >
              <option value="donada">Donada (Es del equipo)</option>
              <option value="prestada_a_carpeta">Prestada por un jugador</option>
            </select>
            {basePropiedad === 'prestada_a_carpeta' && (
              <select
                required
                value={baseDuenoId}
                onChange={(e) => setBaseDuenoId(e.target.value)}
                className="rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
              >
                <option value="">Selecciona al dueño...</option>
                {perfiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </select>
            )}
          </div>
          <button
            type="submit"
            className="bg-amber-600 hover:bg-amber-500 text-white text-xs font-medium px-4 py-2 rounded-lg"
          >
            Guardar Base
          </button>
        </form>
      )}

      {/* FORMULARIO: AGREGAR CARTA */}
      <section className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-4">
        <h2 className="text-sm font-semibold">Agregar Carta a la Carpeta</h2>

        <YgoCardSearch
          onSelect={(card) => {
            setCartaSeleccionada(card);
            const primerSet = card.card_sets?.[0];
            if (primerSet) {
              setRareza(`${primerSet.set_code} (${primerSet.set_rarity})`);
            } else {
              setRareza('Sin especificar');
            }
          }}
        />

        {cartaSeleccionada && (
          <form onSubmit={handleAgregarCarta} className="space-y-4 pt-2 border-t border-zinc-800">
            <div className="flex items-center gap-3">
              <img
                src={cartaSeleccionada.card_images[0]?.image_url_small}
                alt={cartaSeleccionada.name}
                className="w-12 h-17 rounded object-cover"
              />
              <div>
                <p className="font-semibold text-sm">{cartaSeleccionada.name}</p>
                <p className="text-xs text-zinc-400">ID: {cartaSeleccionada.id}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                <RarezaSelector
                    card={cartaSeleccionada}
                    value={rareza}
                    onChange={setRareza}
                />
                </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Cantidad</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={cantidad}
                  onChange={(e) => setCantidad(Number(e.target.value))}
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Propiedad</label>
                <select
                  value={tipoPropiedad}
                  onChange={(e) => setTipoPropiedad(e.target.value as TipoPropiedad)}
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
                >
                  <option value="donada">Donada (del equipo)</option>
                  <option value="prestada_a_carpeta">Prestada a la carpeta</option>
                </select>
              </div>

              {tipoPropiedad === 'prestada_a_carpeta' && (
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Dueño de la carta</label>
                  <select
                    required
                    value={duenoId}
                    onChange={(e) => setDuenoId(e.target.value)}
                    className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
                  >
                    <option value="">Selecciona jugador...</option>
                    {perfiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="block text-xs text-zinc-400 mb-1">
                  ¿Pertenece a una Base? (Opcional)
                </label>
                <select
                  value={baseId}
                  onChange={(e) => setBaseId(e.target.value)}
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
                >
                  <option value="">Carta suelta (sin base)</option>
                  {bases.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.nombre}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={guardando}
                className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium px-4 py-2 rounded-lg"
              >
                {guardando ? 'Guardando...' : 'Agregar a la carpeta'}
              </button>
              <button
                type="button"
                onClick={() => setCartaSeleccionada(null)}
                className="bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm px-4 py-2 rounded-lg"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}
      </section>

      {/* LISTA ACTUAL DEL INVENTARIO */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">
            Inventario actual ({inventarioFiltrado.length})
          </h2>
          <input
            type="text"
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
            placeholder="Filtrar por carta, rareza o base..."
            className="rounded-lg bg-zinc-900 border border-zinc-800 px-3 py-1.5 text-xs w-full sm:w-64"
          />
        </div>

        {inventarioFiltrado.length === 0 ? (
          <p className="text-xs text-zinc-500 bg-zinc-900 border border-zinc-800 rounded-xl p-6 text-center">
            Aún no hay cartas cargadas que coincidan con el filtro.
          </p>
        ) : (
          <div className="space-y-2">
            {inventarioFiltrado.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 bg-zinc-900 border border-zinc-800 rounded-xl p-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {item.imagen_url && (
                    <img
                      src={item.imagen_url}
                      alt={item.nombre}
                      className="w-10 h-14 object-cover rounded shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{item.nombre}</p>
                    <p className="text-xs text-zinc-400 truncate">{item.set_code_rareza}</p>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {item.base?.nombre && (
                        <span className="text-[10px] bg-indigo-950 text-indigo-300 border border-indigo-800 px-1.5 py-0.5 rounded">
                          Base: {item.base.nombre}
                        </span>
                      )}
                      {item.tipo_propiedad === 'prestada_a_carpeta' && (
                        <span className="text-[10px] bg-amber-950 text-amber-300 border border-amber-800 px-1.5 py-0.5 rounded">
                          Dueño: {item.dueno?.nombre ?? 'Jugador'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right mr-1">
                    <p className="text-xs font-semibold">
                      {item.stock_disponible} / {item.stock_total}
                    </p>
                    <p className="text-[10px] text-zinc-500">disp / total</p>
                  </div>
                  <button
                    onClick={() => ajustarStock(item, -1)}
                    className="w-7 h-7 rounded bg-zinc-800 hover:bg-zinc-700 text-sm font-bold"
                  >
                    -
                  </button>
                  <button
                    onClick={() => ajustarStock(item, 1)}
                    className="w-7 h-7 rounded bg-zinc-800 hover:bg-zinc-700 text-sm font-bold"
                  >
                    +
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}