'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { InventarioItem, Perfil, TipoPrestamo, YgoCard } from '@/types/database';
import { YgoCardSearch } from '@/components/YgoCardSearch';
import { RarezaSelector } from '@/components/RarezaSelector';
import { subirEvidencia } from '@/lib/uploadEvidencia';

interface CartaLoteAdmin {
  uid: string;
  inventario_id: string | null;
  base_id: string | null;
  base_nombre?: string | null;
  origen?: string;
  card_id: number;
  card_nombre: string;
  card_imagen_url: string | null;
  rareza: string;
  cantidad: number;
}

function obtenerFechaHoyLocal() {
  const hoy = new Date();
  const yyyy = hoy.getFullYear();
  const mm = String(hoy.getMonth() + 1).padStart(2, '0');
  const dd = String(hoy.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function etiquetaOrigen(item: InventarioItem) {
  return item.tipo_propiedad === 'prestada_a_carpeta'
    ? `De: ${item.dueno?.nombre ?? 'Jugador'}`
    : 'Carpeta';
}

export default function AdminRegistrarPrestamoPage() {
  const { user, esAdmin, loading } = useAuth();
  const router = useRouter();

  const [perfiles, setPerfiles] = useState<Perfil[]>([]);
  const [inventario, setInventario] = useState<InventarioItem[]>([]);

  // Campos generales del préstamo
  const [tipo, setTipo] = useState<TipoPrestamo>('carpeta_a_jugador');
  const [prestadorId, setPrestadorId] = useState('');
  const [receptorId, setReceptorId] = useState('');
  const [nombreExterno, setNombreExterno] = useState('');

  // Selección actual desde inventario (carpeta_a_jugador)
  const [filtroInv, setFiltroInv] = useState('');
  const [inventarioId, setInventarioId] = useState('');

  // Selección actual libre (entre_jugadores / externos)
  const [cartaLibre, setCartaLibre] = useState<YgoCard | null>(null);
  const [rarezaLibre, setRarezaLibre] = useState('Sin especificar');

  const [cantidad, setCantidad] = useState(1);
  const [listaCartas, setListaCartas] = useState<CartaLoteAdmin[]>([]);

  const [fechaOriginal, setFechaOriginal] = useState('');
  const [notas, setNotas] = useState('');
  const [fotoFile, setFotoFile] = useState<File | null>(null);

  // Claves para forzar el reseteo limpio de <form>, <input type="file"> y <YgoCardSearch>
  const [formKey, setFormKey] = useState(0);
  const [searchKey, setSearchKey] = useState(0);

  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'err'; texto: string } | null>(null);

  // Inicializar fecha local en cliente (compatible con Cache Components de Next.js 16)
  useEffect(() => {
    setFechaOriginal(obtenerFechaHoyLocal());
  }, []);

  const cargarDatos = useCallback(async () => {
    const [resPerfiles, resInv] = await Promise.all([
      supabase.from('perfiles').select('*').order('nombre'),
      supabase
        .from('inventario_carpeta')
        .select('*, dueno:perfiles(nombre), base:bases(nombre)')
        .gt('stock_disponible', 0)
        .order('nombre'),
    ]);

    if (resPerfiles.data) setPerfiles(resPerfiles.data as Perfil[]);
    if (resInv.data) setInventario(resInv.data as InventarioItem[]);
  }, []);

  useEffect(() => {
    if (!loading) {
      if (!user) router.replace('/login');
      else if (!esAdmin) router.replace('/');
      else cargarDatos();
    }
  }, [loading, user, esAdmin, router, cargarDatos]);

  const resetearFormulario = () => {
    setPrestadorId('');
    setReceptorId('');
    setNombreExterno('');
    setFiltroInv('');
    setInventarioId('');
    setCartaLibre(null);
    setRarezaLibre('Sin especificar');
    setCantidad(1);
    setListaCartas([]);
    setFechaOriginal(obtenerFechaHoyLocal());
    setNotas('');
    setFotoFile(null);
    setSearchKey((k) => k + 1);
    setFormKey((k) => k + 1);
  };

  const inventarioFiltrado = useMemo(() => {
    const q = filtroInv.trim().toLowerCase();
    if (!q) return inventario;
    return inventario.filter(
      (i) =>
        i.nombre.toLowerCase().includes(q) ||
        i.set_code_rareza.toLowerCase().includes(q) ||
        (i.base?.nombre ?? '').toLowerCase().includes(q) ||
        etiquetaOrigen(i).toLowerCase().includes(q)
    );
  }, [inventario, filtroInv]);

  const itemSeleccionado = useMemo(
    () => inventario.find((i) => i.id === inventarioId) ?? null,
    [inventario, inventarioId]
  );

  // Stock restante considerando lo que ya se agregó a la lista temporal
  const stockRestanteSeleccionado = useMemo(() => {
    if (!itemSeleccionado) return 0;
    const yaEnLista = listaCartas
      .filter((c) => c.inventario_id === itemSeleccionado.id)
      .reduce((acc, c) => acc + c.cantidad, 0);
    return Math.max(0, itemSeleccionado.stock_disponible - yaEnLista);
  }, [itemSeleccionado, listaCartas]);

  const agregarCartaCarpeta = () => {
    if (!itemSeleccionado) return;
    setAviso(null);

    if (cantidad > stockRestanteSeleccionado) {
      setAviso({
        tipo: 'err',
        texto: `Solo quedan ${stockRestanteSeleccionado} copias disponibles para añadir de ${itemSeleccionado.nombre}.`,
      });
      return;
    }

    setListaCartas((prev) => {
      const idx = prev.findIndex((c) => c.inventario_id === itemSeleccionado.id);
      if (idx >= 0) {
        const copia = [...prev];
        copia[idx] = { ...copia[idx], cantidad: copia[idx].cantidad + cantidad };
        return copia;
      }
      return [
        ...prev,
        {
          uid: crypto.randomUUID(),
          inventario_id: itemSeleccionado.id,
          base_id: itemSeleccionado.base_id,
          base_nombre: itemSeleccionado.base?.nombre ?? null,
          origen: etiquetaOrigen(itemSeleccionado),
          card_id: itemSeleccionado.card_id,
          card_nombre: itemSeleccionado.nombre,
          card_imagen_url: itemSeleccionado.imagen_url,
          rareza: itemSeleccionado.set_code_rareza,
          cantidad,
        },
      ];
    });

    setInventarioId('');
    setFiltroInv('');
    setCantidad(1);
  };

  const agregarCartaLibre = () => {
    if (!cartaLibre) return;
    setAviso(null);
    const rarezaLimpia = rarezaLibre.trim() || 'Sin especificar';

    setListaCartas((prev) => {
      const idx = prev.findIndex(
        (c) => c.card_id === cartaLibre.id && c.rareza === rarezaLimpia
      );
      if (idx >= 0) {
        const copia = [...prev];
        copia[idx] = { ...copia[idx], cantidad: copia[idx].cantidad + cantidad };
        return copia;
      }
      return [
        ...prev,
        {
          uid: crypto.randomUUID(),
          inventario_id: null,
          base_id: null,
          card_id: cartaLibre.id,
          card_nombre: cartaLibre.name,
          card_imagen_url: cartaLibre.card_images[0]?.image_url_small ?? null,
          rareza: rarezaLimpia,
          cantidad,
        },
      ];
    });

    setCartaLibre(null);
    setRarezaLibre('Sin especificar');
    setCantidad(1);
    setSearchKey((k) => k + 1);
  };

  const quitarCarta = (uid: string) => {
    setListaCartas((prev) => prev.filter((c) => c.uid !== uid));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setAviso(null);
    setGuardando(true);

    try {
      // Validar partes involucradas
      if (tipo === 'carpeta_a_jugador' && !receptorId) {
        throw new Error('Selecciona el jugador que tiene las cartas.');
      }
      if (tipo === 'entre_jugadores') {
        if (!prestadorId || !receptorId) {
          throw new Error('Selecciona tanto quien prestó como quien recibió.');
        }
        if (prestadorId === receptorId) {
          throw new Error('El prestador y el receptor no pueden ser la misma persona.');
        }
      }
      if (tipo === 'a_externo' && (!prestadorId || !nombreExterno.trim())) {
        throw new Error('Indica el jugador del equipo y el nombre del externo.');
      }
      if (tipo === 'externo_a_jugador' && (!receptorId || !nombreExterno.trim())) {
        throw new Error('Indica el nombre del externo y el jugador del equipo.');
      }

      // Incluir carta actualmente seleccionada si el admin olvidó pulsar "+ Añadir"
      const cartasFinales: CartaLoteAdmin[] = [...listaCartas];
      if (tipo === 'carpeta_a_jugador' && itemSeleccionado) {
        if (cantidad > stockRestanteSeleccionado) {
          throw new Error(
            `Solo hay ${stockRestanteSeleccionado} copias disponibles de ${itemSeleccionado.nombre}.`
          );
        }
        const idx = cartasFinales.findIndex((c) => c.inventario_id === itemSeleccionado.id);
        if (idx >= 0) {
          cartasFinales[idx] = {
            ...cartasFinales[idx],
            cantidad: cartasFinales[idx].cantidad + cantidad,
          };
        } else {
          cartasFinales.push({
            uid: crypto.randomUUID(),
            inventario_id: itemSeleccionado.id,
            base_id: itemSeleccionado.base_id,
            base_nombre: itemSeleccionado.base?.nombre ?? null,
            origen: etiquetaOrigen(itemSeleccionado),
            card_id: itemSeleccionado.card_id,
            card_nombre: itemSeleccionado.nombre,
            card_imagen_url: itemSeleccionado.imagen_url,
            rareza: itemSeleccionado.set_code_rareza,
            cantidad,
          });
        }
      } else if (tipo !== 'carpeta_a_jugador' && cartaLibre) {
        cartasFinales.push({
          uid: crypto.randomUUID(),
          inventario_id: null,
          base_id: null,
          card_id: cartaLibre.id,
          card_nombre: cartaLibre.name,
          card_imagen_url: cartaLibre.card_images[0]?.image_url_small ?? null,
          rareza: rarezaLibre.trim() || 'Sin especificar',
          cantidad,
        });
      }

      if (cartasFinales.length === 0) {
        throw new Error('Añade al menos una carta para registrar el préstamo.');
      }

      let fotoUrl: string | null = null;
      if (fotoFile) {
        fotoUrl = await subirEvidencia(fotoFile, user.id);
      }

      const fechaISO = fechaOriginal
        ? new Date(`${fechaOriginal}T12:00:00`).toISOString()
        : new Date().toISOString();

      const loteId = cartasFinales.length > 1 ? crypto.randomUUID() : null;

      const filas = cartasFinales.map((c) => ({
        tipo,
        prestador_id:
          tipo === 'carpeta_a_jugador' || tipo === 'externo_a_jugador' ? null : prestadorId,
        receptor_id: tipo === 'a_externo' ? null : receptorId,
        nombre_externo:
          tipo === 'a_externo' || tipo === 'externo_a_jugador' ? nombreExterno.trim() : null,
        inventario_id: c.inventario_id,
        base_id: c.base_id,
        lote_id: loteId,
        card_id: c.card_id,
        card_nombre: c.card_nombre,
        card_imagen_url: c.card_imagen_url,
        rareza: c.rareza,
        cantidad: c.cantidad,
        estado: 'activo_auditado',
        foto_url: fotoUrl,
        notas: notas.trim() || null,
        creado_por: user.id,
        fecha_creacion: fechaISO,
      }));

      const { data: creados, error: errInsert } = await supabase
        .from('prestamos')
        .insert(filas)
        .select('id, inventario_id, card_nombre');

      if (errInsert) throw errInsert;

      // Dejar constancia en auditoria_logs por cada fila creada
      if (creados && creados.length > 0) {
        const logs = creados.map((p) => ({
          prestamo_id: p.id,
          inventario_id: p.inventario_id,
          admin_id: user.id,
          accion: 'registro_migracion',
          nota: notas.trim() || 'Préstamo registrado directamente por admin',
        }));
        await supabase.from('auditoria_logs').insert(logs);
      }

      const totalRegistradas = cartasFinales.length;
      const primeraCarta = cartasFinales[0];
      resetearFormulario();
      setAviso({
        tipo: 'ok',
        texto:
          totalRegistradas === 1
            ? `Registrado y auditado: ${primeraCarta.cantidad}x ${primeraCarta.card_nombre}.`
            : `Registrado lote de ${totalRegistradas} cartas ya auditadas.`,
      });
      await cargarDatos();
    } catch (err: unknown) {
      setAviso({
        tipo: 'err',
        texto: err instanceof Error ? err.message : 'Error al registrar el préstamo.',
      });
    } finally {
      setGuardando(false);
    }
  };

  if (loading || !esAdmin) {
    return <div className="p-6 text-center text-sm text-zinc-400">Verificando permisos...</div>;
  }

  const totalEnLote =
    listaCartas.length +
    (tipo === 'carpeta_a_jugador' ? (itemSeleccionado ? 1 : 0) : cartaLibre ? 1 : 0);

  return (
    <main className="max-w-2xl mx-auto p-4 space-y-4 pb-20">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold">Registrar préstamo existente</h1>
          <p className="text-xs text-zinc-400">
            Carga una o varias cartas del Google Sheet ya auditadas y con su fecha original
          </p>
        </div>
        <Link
          href="/admin/auditoria"
          className="text-xs bg-zinc-800 hover:bg-zinc-700 px-3 py-1.5 rounded-lg shrink-0"
        >
          ← Auditoría
        </Link>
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

      <form
        key={formKey}
        autoComplete="off"
        onSubmit={handleSubmit}
        className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4"
      >
        {/* Tipo de préstamo */}
        <div>
          <label className="block text-xs text-zinc-400 mb-1">Tipo de préstamo</label>
          <select
            value={tipo}
            onChange={(e) => {
              setTipo(e.target.value as TipoPrestamo);
              setPrestadorId('');
              setReceptorId('');
              setNombreExterno('');
              setFiltroInv('');
              setInventarioId('');
              setCartaLibre(null);
              setRarezaLibre('Sin especificar');
              setListaCartas([]);
              setCantidad(1);
              setSearchKey((k) => k + 1);
              setAviso(null);
            }}
            className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
          >
            <option value="carpeta_a_jugador">Carpeta → Jugador del equipo</option>
            <option value="entre_jugadores">Entre jugadores del equipo</option>
            <option value="a_externo">Jugador del equipo → Externo</option>
            <option value="externo_a_jugador">Externo → Jugador del equipo</option>
          </select>
        </div>

        {/* Partes involucradas */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(tipo === 'entre_jugadores' || tipo === 'a_externo') && (
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Quién prestó (Equipo)</label>
              <select
                required
                value={prestadorId}
                onChange={(e) => setPrestadorId(e.target.value)}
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

          {(tipo === 'carpeta_a_jugador' ||
            tipo === 'entre_jugadores' ||
            tipo === 'externo_a_jugador') && (
            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                Quién tiene las cartas (Equipo)
              </label>
              <select
                required
                value={receptorId}
                onChange={(e) => setReceptorId(e.target.value)}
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

          {(tipo === 'a_externo' || tipo === 'externo_a_jugador') && (
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Nombre del externo</label>
              <input
                type="text"
                required
                value={nombreExterno}
                onChange={(e) => setNombreExterno(e.target.value)}
                placeholder="Ej: Luis (del local)"
                className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
              />
            </div>
          )}
        </div>

        {/* Selección de cartas */}
        <div className="space-y-3 bg-zinc-800/30 border border-zinc-800 rounded-xl p-3.5">
          {tipo === 'carpeta_a_jugador' ? (
            <div className="space-y-2.5">
              <label className="block text-xs text-zinc-400">
                Añadir cartas del inventario ({inventarioFiltrado.length} con stock)
              </label>
              <input
                type="text"
                value={filtroInv}
                onChange={(e) => setFiltroInv(e.target.value)}
                placeholder="Filtrar carta, rareza, dueño o base..."
                className="w-full rounded-lg bg-zinc-800/70 border border-zinc-700 px-3 py-1.5 text-xs"
              />
              <select
                value={inventarioId}
                onChange={(e) => {
                  setInventarioId(e.target.value);
                  setCantidad(1);
                }}
                className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
              >
                <option value="">Selecciona una carta de la carpeta...</option>
                {inventarioFiltrado.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.nombre} — {item.set_code_rareza} · {etiquetaOrigen(item)}
                    {item.base?.nombre ? ` [${item.base.nombre}]` : ''} (disp:{' '}
                    {item.stock_disponible})
                  </option>
                ))}
              </select>

              {itemSeleccionado && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-2.5 bg-zinc-900/70 border border-zinc-800 rounded-lg p-2">
                    {itemSeleccionado.imagen_url && (
                      <img
                        src={itemSeleccionado.imagen_url}
                        alt={itemSeleccionado.nombre}
                        className="w-8 h-11 object-cover rounded shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{itemSeleccionado.nombre}</p>
                      <p className="text-[11px] text-zinc-400 truncate">
                        {itemSeleccionado.set_code_rareza}
                      </p>
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded border ${
                            itemSeleccionado.tipo_propiedad === 'prestada_a_carpeta'
                              ? 'bg-amber-950 text-amber-300 border-amber-800'
                              : 'bg-zinc-800 text-zinc-300 border-zinc-700'
                          }`}
                        >
                          {etiquetaOrigen(itemSeleccionado)}
                        </span>
                        {itemSeleccionado.base?.nombre && (
                          <span className="text-[10px] bg-indigo-950 text-indigo-300 border border-indigo-800 px-1.5 py-0.5 rounded">
                            Base: {itemSeleccionado.base.nombre}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-end gap-2">
                    <div className="w-28">
                      <label className="block text-xs text-zinc-400 mb-1">
                        Cant. (máx. {stockRestanteSeleccionado})
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={Math.max(1, stockRestanteSeleccionado)}
                        value={cantidad}
                        onChange={(e) => setCantidad(Math.max(1, Number(e.target.value)))}
                        className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={stockRestanteSeleccionado <= 0}
                      onClick={agregarCartaCarpeta}
                      className="flex-1 bg-zinc-700 hover:bg-zinc-600 disabled:opacity-40 text-zinc-100 text-xs font-semibold py-2.5 px-3 rounded-lg transition"
                    >
                      + Añadir a la lista
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Buscar y añadir cartas</label>
                <YgoCardSearch key={searchKey} onSelect={(c) => setCartaLibre(c)} />
              </div>

              {cartaLibre && (
                <div className="space-y-3 bg-zinc-900/60 p-3 rounded-xl border border-zinc-800">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={cartaLibre.card_images[0]?.image_url_small}
                        alt={cartaLibre.name}
                        className="w-10 h-14 rounded object-cover shrink-0"
                      />
                      <p className="text-sm font-semibold truncate">{cartaLibre.name}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCartaLibre(null);
                        setRarezaLibre('Sin especificar');
                        setCantidad(1);
                        setSearchKey((k) => k + 1);
                      }}
                      className="text-xs text-zinc-400 hover:text-zinc-200"
                    >
                      Quitar
                    </button>
                  </div>

                  <RarezaSelector
                    card={cartaLibre}
                    value={rarezaLibre}
                    onChange={setRarezaLibre}
                  />

                  <div className="flex items-end gap-2">
                    <div className="w-24">
                      <label className="block text-xs text-zinc-400 mb-1">Cantidad</label>
                      <input
                        type="number"
                        min={1}
                        value={cantidad}
                        onChange={(e) => setCantidad(Math.max(1, Number(e.target.value)))}
                        className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={agregarCartaLibre}
                      className="flex-1 bg-zinc-700 hover:bg-zinc-600 text-zinc-100 text-xs font-semibold py-2.5 px-3 rounded-lg transition"
                    >
                      + Añadir a la lista
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Lista acumulada */}
          {listaCartas.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-zinc-800">
              <p className="text-xs font-semibold text-amber-400">
                Cartas listas para registrar ({listaCartas.length})
              </p>
              {listaCartas.map((c) => (
                <div
                  key={c.uid}
                  className="flex items-center justify-between gap-2 bg-zinc-900 border border-zinc-800 rounded-lg p-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {c.card_imagen_url && (
                      <img
                        src={c.card_imagen_url}
                        alt={c.card_nombre}
                        className="w-7 h-10 object-cover rounded shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">
                        {c.cantidad}x {c.card_nombre}
                      </p>
                      <p className="text-[10px] text-zinc-400 truncate">
                        {c.rareza}
                        {c.origen ? ` · ${c.origen}` : ''}
                        {c.base_nombre ? ` · ${c.base_nombre}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => quitarCarta(c.uid)}
                    className="text-xs text-red-400 hover:text-red-300 px-2 py-1 shrink-0"
                  >
                    Eliminar
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Fecha original */}
        <div>
          <label className="block text-xs text-zinc-400 mb-1">Fecha original del préstamo</label>
          <input
            type="date"
            required
            value={fechaOriginal}
            onChange={(e) => setFechaOriginal(e.target.value)}
            className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
          />
        </div>

        {/* Constancia y notas */}
        <div>
          <label className="block text-xs text-zinc-400 mb-1">
            Capture / Foto de constancia (opcional)
          </label>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setFotoFile(e.target.files?.[0] ?? null)}
            className="w-full text-xs text-zinc-400 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-zinc-800 file:text-zinc-200"
          />
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1">Notas (opcional)</label>
          <input
            type="text"
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            placeholder="Ej: Migrado desde Google Sheets (Torneo Octubre)"
            className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={guardando}
          className="w-full bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-sm font-medium py-2.5 rounded-lg transition"
        >
          {guardando
            ? 'Registrando...'
            : totalEnLote > 1
            ? `Guardar lote (${totalEnLote} cartas ya auditadas)`
            : 'Guardar préstamo ya auditado'}
        </button>
      </form>
    </main>
  );
}