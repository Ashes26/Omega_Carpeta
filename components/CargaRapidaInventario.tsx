'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Base, InventarioItem, Perfil, YgoCard } from '@/types/database';
import { YgoCardSearch } from '@/components/YgoCardSearch';
import { RarezaSelector } from '@/components/RarezaSelector';
import { CantidadInput } from '@/components/CantidadInput';
import {
  CardMetadata,
  consultarPuntosGenesys,
  evaluarEstadoCarpeta,
  extraerMetadatosYgo,
} from '@/lib/ygoMetadata';

const MAX_POR_LOTE = 10;

type TipoPropiedad = InventarioItem['tipo_propiedad'];

interface ItemCola {
  uid: string;
  card_id: number;
  nombre: string;
  imagen_url: string | null;
  set_code_rareza: string;
  cantidad: number;
  tipo_propiedad: TipoPropiedad;
  dueno_id: string | null;
  dueno_nombre: string | null;
  base_id: string | null;
  base_nombre: string | null;
  meta: CardMetadata;
}

interface Props {
  bases: Base[];
  perfiles: Perfil[];
  onGuardado: () => void | Promise<void>;
}

export function CargaRapidaInventario({ bases, perfiles, onGuardado }: Props) {
  const [carta, setCarta] = useState<YgoCard | null>(null);
  const [genesysPts, setGenesysPts] = useState<number | null>(null);
  const [cargandoGenesys, setCargandoGenesys] = useState(false);
  const [rareza, setRareza] = useState('Sin especificar');
  const [cantidad, setCantidad] = useState(1);

  const [tipoPropiedad, setTipoPropiedad] = useState<TipoPropiedad>('donada');
  const [duenoId, setDuenoId] = useState('');
  const [baseId, setBaseId] = useState('');

  const [cola, setCola] = useState<ItemCola[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'err'; texto: string } | null>(null);
  const [resetKey, setResetKey] = useState(0);

  const limpiarCartaActual = () => {
    setCarta(null);
    setGenesysPts(null);
    setRareza('Sin especificar');
    setCantidad(1);
    setTipoPropiedad('donada');
    setDuenoId('');
    setBaseId('');
    setResetKey((k) => k + 1);
  };

  const agregarACola = () => {
    setAviso(null);
    if (!carta) {
      setAviso({ tipo: 'err', texto: 'Primero busca y selecciona una carta.' });
      return;
    }
    if (tipoPropiedad === 'prestada_a_carpeta' && !duenoId) {
      setAviso({ tipo: 'err', texto: 'Selecciona el dueño de la carta prestada.' });
      return;
    }

    const cantidadValida = Math.max(1, cantidad);
    const rarezaLimpia = rareza.trim() || 'Sin especificar';
    const duenoSel =
      tipoPropiedad === 'prestada_a_carpeta'
        ? perfiles.find((p) => p.id === duenoId) ?? null
        : null;
    const baseSel = bases.find((b) => b.id === baseId) ?? null;

    const idxExistente = cola.findIndex(
      (item) =>
        item.card_id === carta.id &&
        item.set_code_rareza === rarezaLimpia &&
        item.tipo_propiedad === tipoPropiedad &&
        item.dueno_id === (duenoSel?.id ?? null) &&
        item.base_id === (baseSel?.id ?? null)
    );

    if (idxExistente >= 0) {
      setCola((prev) => {
        const copia = [...prev];
        copia[idxExistente] = {
          ...copia[idxExistente],
          cantidad: copia[idxExistente].cantidad + cantidadValida,
        };
        return copia;
      });
    } else {
      if (cola.length >= MAX_POR_LOTE) {
        setAviso({
          tipo: 'err',
          texto: `Máximo ${MAX_POR_LOTE} referencias por lote. Guarda este lote primero para seguir cargando.`,
        });
        return;
      }

      setCola((prev) => [
        ...prev,
        {
          uid: crypto.randomUUID(),
          card_id: carta.id,
          nombre: carta.name,
          imagen_url: carta.card_images[0]?.image_url_small ?? null,
          set_code_rareza: rarezaLimpia,
          cantidad: cantidadValida,
          tipo_propiedad: tipoPropiedad,
          dueno_id: duenoSel?.id ?? null,
          dueno_nombre: duenoSel?.nombre ?? null,
          base_id: baseSel?.id ?? null,
          base_nombre: baseSel?.nombre ?? null,
          meta: extraerMetadatosYgo(carta, genesysPts),
        },
      ]);
    }

    const nombreAgregado = carta.name;
    limpiarCartaActual();
    setAviso({
      tipo: 'ok',
      texto: `Añadida a la cola: ${cantidadValida}x ${nombreAgregado} (${rarezaLimpia}).`,
    });
  };

  const cambiarCantidadEnCola = (uid: string, delta: number) => {
    setCola((prev) =>
      prev.map((item) =>
        item.uid === uid
          ? { ...item, cantidad: Math.max(1, item.cantidad + delta) }
          : item
      )
    );
  };

  const quitarDeCola = (uid: string) => {
    setCola((prev) => prev.filter((item) => item.uid !== uid));
  };

  const guardarLote = async () => {
    if (cola.length === 0) return;
    setGuardando(true);
    setAviso(null);

    try {
      const filas = cola.map((item) => ({
        card_id: item.card_id,
        nombre: item.nombre,
        imagen_url: item.imagen_url,
        set_code_rareza: item.set_code_rareza,
        stock_total: item.cantidad,
        stock_disponible: item.cantidad,
        tipo_propiedad: item.tipo_propiedad,
        dueno_id: item.dueno_id,
        base_id: item.base_id,
        ...item.meta,
      }));

      const { error } = await supabase.from('inventario_carpeta').insert(filas);
      if (error) throw error;

      const totalGuardadas = cola.length;
      setCola([]);
      limpiarCartaActual();

      setAviso({
        tipo: 'ok',
        texto: `Se guardaron ${totalGuardadas} referencias en el inventario correctamente.`,
      });
      await onGuardado();
    } catch (err: unknown) {
      const supaErr = err as { code?: string; message?: string };
      let texto = 'Error al guardar el lote en inventario.';

      if (supaErr?.code === '23505') {
        texto =
          'Una de las cartas del lote ya existe en el inventario con esa misma rareza, dueño y base. Quítala de la cola y usa el botón "+" en la lista de abajo.';
      } else if (supaErr?.message) {
        texto = supaErr.message;
      }

      setAviso({ tipo: 'err', texto });
    } finally {
      setGuardando(false);
    }
  };

  return (
    <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold">Carga rápida al inventario</h2>
          <p className="text-xs text-zinc-400">
            Agrega hasta {MAX_POR_LOTE} referencias por lote antes de guardar
          </p>
        </div>
        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-zinc-800 text-indigo-300 shrink-0">
          Cola: {cola.length}/{MAX_POR_LOTE}
        </span>
      </div>

      {aviso && (
        <div
          className={`text-xs p-2.5 rounded-lg border ${
            aviso.tipo === 'ok'
              ? 'bg-emerald-950/60 border-emerald-800 text-emerald-300'
              : 'bg-red-950/60 border-red-800 text-red-300'
          }`}
        >
          {aviso.texto}
        </div>
      )}

      {/* Buscador */}
      <div>
        <label className="block text-xs text-zinc-400 mb-1">1. Buscar carta (YGOProDeck)</label>
        <YgoCardSearch
          key={resetKey}
          onSelect={async (c) => {
            setCarta(c);
            setRareza('Sin especificar');
            setCantidad(1);
            setTipoPropiedad('donada');
            setDuenoId('');
            setBaseId('');
            setAviso(null);
            setGenesysPts(null);
            setCargandoGenesys(true);
            const pts = await consultarPuntosGenesys(c);
            setGenesysPts(pts);
            setCargandoGenesys(false);
          }}
        />
      </div>

      {/* Configuración de rareza/cantidad/dueño de la carta activa */}
      {carta && (
        <div className="space-y-3 bg-zinc-800/40 border border-zinc-800 rounded-xl p-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={carta.card_images[0]?.image_url_small}
                alt={carta.name}
                className="w-10 h-14 rounded object-cover shrink-0"
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">{carta.name}</p>
                <p className="text-[11px] text-zinc-400">
                  Configura rareza, cantidad y propiedad antes de añadir a la cola
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={limpiarCartaActual}
              className="text-xs text-zinc-400 hover:text-zinc-200 shrink-0 cursor-pointer"
            >
              Limpiar
            </button>
          </div>

          {/* Estado Banlist TCG + Genesys */}
          {(() => {
            const banTcg = carta.banlist_info?.ban_tcg ?? null;
            const estado = cargandoGenesys
              ? 'ok'
              : evaluarEstadoCarpeta(banTcg, genesysPts);

            return (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {banTcg === 'Forbidden' && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-red-950 text-red-300 border border-red-800">
                      TCG: Baneada (0)
                    </span>
                  )}
                  {banTcg === 'Limited' && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-orange-950 text-orange-300 border border-orange-800">
                      TCG: Limitada (1)
                    </span>
                  )}
                  {banTcg === 'Semi-Limited' && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-800">
                      TCG: Semi (2)
                    </span>
                  )}
                  {cargandoGenesys ? (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-zinc-800 text-zinc-400">
                      Consultando Genesys...
                    </span>
                  ) : genesysPts === null ? (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-zinc-800 text-zinc-400 border border-zinc-700">
                      Genesys: Ilegal
                    </span>
                  ) : (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-sky-950 text-sky-300 border border-sky-800">
                      Genesys: {genesysPts} pts
                    </span>
                  )}
                </div>

                {estado === 'sacar' && (
                  <div className="text-xs p-2.5 rounded-lg bg-red-950/70 border border-red-800 text-red-200">
                    <strong>Atención:</strong> Esta carta está <strong>baneada en TCG</strong>{' '}
                    {genesysPts === null
                      ? 'y es ilegal en Genesys.'
                      : `y cuesta ${genesysPts} pts en Genesys.`}{' '}
                    ¿Seguro que quieres subirla a la carpeta?
                  </div>
                )}

                {estado === 'solo_genesys' && (
                  <div className="text-xs p-2.5 rounded-lg bg-amber-950/60 border border-amber-800 text-amber-200">
                    Baneada en TCG, pero jugable en <strong>Genesys ({genesysPts} pts)</strong>.
                  </div>
                )}
              </div>
            );
          })()}

          <RarezaSelector card={carta} value={rareza} onChange={setRareza} />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Cantidad</label>
              <CantidadInput value={cantidad} onChange={setCantidad} />
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Propiedad</label>
              <select
                value={tipoPropiedad}
                onChange={(e) => {
                  const val = e.target.value as TipoPropiedad;
                  setTipoPropiedad(val);
                  if (val === 'donada') setDuenoId('');
                }}
                className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
              >
                <option value="donada">De la carpeta / Donada</option>
                <option value="prestada_a_carpeta">Prestada por jugador</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Base (opcional)</label>
              <select
                value={baseId}
                onChange={(e) => setBaseId(e.target.value)}
                className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
              >
                <option value="">Carta suelta</option>
                {bases.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {tipoPropiedad === 'prestada_a_carpeta' && (
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Dueño de la carta</label>
              <select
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

          <button
            type="button"
            onClick={agregarACola}
            disabled={cola.length >= MAX_POR_LOTE}
            className="w-full bg-zinc-700 hover:bg-zinc-600 disabled:opacity-40 text-zinc-100 text-xs font-semibold py-2.5 rounded-lg transition cursor-pointer"
          >
            + Añadir a la cola ({cola.length}/{MAX_POR_LOTE})
          </button>
        </div>
      )}

      {/* Cola acumulada */}
      {cola.length > 0 && (
        <div className="space-y-2 border-t border-zinc-800 pt-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-indigo-300">
              Listas para guardar ({cola.length})
            </p>
            <button
              type="button"
              onClick={() => setCola([])}
              className="text-[11px] text-zinc-400 hover:text-red-400 cursor-pointer"
            >
              Vaciar cola
            </button>
          </div>

          <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
            {cola.map((item) => (
              <div
                key={item.uid}
                className="flex items-center justify-between gap-2 bg-zinc-800/60 border border-zinc-700/70 rounded-lg p-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {item.imagen_url && (
                    <img
                      src={item.imagen_url}
                      alt={item.nombre}
                      className="w-7 h-10 object-cover rounded shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-medium truncate">
                      {item.cantidad}x {item.nombre}
                    </p>
                    <p className="text-[10px] text-zinc-400 truncate">
                      {item.set_code_rareza}
                      {item.base_nombre ? ` · ${item.base_nombre}` : ''}
                      {item.dueno_nombre ? ` · De: ${item.dueno_nombre}` : ' · Carpeta'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => cambiarCantidadEnCola(item.uid, -1)}
                    aria-label="Restar copia"
                    className="w-6 h-6 rounded bg-zinc-700 hover:bg-zinc-600 text-xs font-bold text-zinc-200 cursor-pointer"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    onClick={() => cambiarCantidadEnCola(item.uid, 1)}
                    aria-label="Sumar copia"
                    className="w-6 h-6 rounded bg-zinc-700 hover:bg-zinc-600 text-xs font-bold text-zinc-200 cursor-pointer"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    onClick={() => quitarDeCola(item.uid)}
                    className="text-xs text-red-400 hover:text-red-300 px-1.5 py-1 cursor-pointer"
                  >
                    Quitar
                  </button>
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            disabled={guardando}
            onClick={guardarLote}
            className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium py-2.5 rounded-lg transition cursor-pointer"
          >
            {guardando
              ? 'Guardando lote...'
              : `Guardar ${cola.length} ${cola.length === 1 ? 'referencia' : 'referencias'} en inventario`}
          </button>
        </div>
      )}
    </section>
  );
}