'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Base, InventarioItem, Perfil, TipoPropiedad, YgoCard } from '@/types/database';
import { CargaRapidaInventario } from '@/components/CargaRapidaInventario';
import { RarezaSelector } from '@/components/RarezaSelector';
import {
  esIlegalEnGenesys,
  evaluarEstadoCarpeta,
  extraerMetadatosYgo,
} from '@/lib/ygoMetadata';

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

  // Estado modal: Editar Carta existente
  const [itemEditando, setItemEditando] = useState<InventarioItem | null>(null);
  const [cartaYgoEdit, setCartaYgoEdit] = useState<YgoCard | null>(null);
  const [cargandoSets, setCargandoSets] = useState(false);
  const [editRareza, setEditRareza] = useState('');
  const [editPropiedad, setEditPropiedad] = useState<TipoPropiedad>('donada');
  const [editDuenoId, setEditDuenoId] = useState('');
  const [editBaseId, setEditBaseId] = useState('');
  const [guardandoEdit, setGuardandoEdit] = useState(false);

  // Estado sincronización Banlist TCG + Genesys
  const [progresoSync, setProgresoSync] = useState<string | null>(null);
  const [soloParaSacar, setSoloParaSacar] = useState(false);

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
    if (resInv.error) {
      setMensaje({ tipo: 'err', texto: `Error al cargar inventario: ${resInv.error.message}` });
    }
  }, []);

  useEffect(() => {
    if (!loading) {
      if (!user) router.replace('/login');
      else if (!esAdmin) router.replace('/');
      else cargarDatos();
    }
  }, [loading, user, esAdmin, router, cargarDatos]);
  
  useEffect(() => {
    if (soloParaSacar && !inventario.some(
      (item) =>
        item.stock_total > 0 &&
        evaluarEstadoCarpeta(item.banlist_tcg, item.genesys_points) === 'sacar'
    )) {
      setSoloParaSacar(false);
    }
  }, [inventario, soloParaSacar]);

  const mostrarAviso = (tipo: 'ok' | 'err', texto: string) => {
    setMensaje({ tipo, texto });
    setTimeout(() => setMensaje(null), 4500);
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
    const actualizado = inventario.map((i) =>
      i.id === item.id
        ? { ...i, stock_total: nuevoTotal, stock_disponible: nuevoDisponible }
        : i
    );
    setInventario(actualizado);
    const quedanParaSacar = actualizado.some(
      (i) =>
        i.stock_total > 0 &&
        evaluarEstadoCarpeta(i.banlist_tcg, i.genesys_points) === 'sacar'
    );
    if (!quedanParaSacar) {
      setSoloParaSacar(false);
    }

    await cargarDatos();
  };

  const abrirModalEditar = async (item: InventarioItem) => {
    setItemEditando(item);
    setEditRareza(item.set_code_rareza);
    setEditPropiedad(item.tipo_propiedad);
    setEditDuenoId(item.dueno_id ?? '');
    setEditBaseId(item.base_id ?? '');
    setCartaYgoEdit(null);

    if (item.card_id) {
      setCargandoSets(true);
      try {
        const res = await fetch(
          `https://db.ygoprodeck.com/api/v7/cardinfo.php?id=${item.card_id}`
        );
        if (res.ok) {
          const json = await res.json();
          if (json.data?.[0]) {
            setCartaYgoEdit(json.data[0] as YgoCard);
          }
        }
      } catch {
        // Si falla la API, queda disponible el campo de texto manual
      } finally {
        setCargandoSets(false);
      }
    }
  };

  const handleGuardarEdicion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemEditando) return;

    if (editPropiedad === 'prestada_a_carpeta' && !editDuenoId) {
      mostrarAviso('err', 'Selecciona el dueño de la carta prestada.');
      return;
    }

    setGuardandoEdit(true);
    const { error } = await supabase
      .from('inventario_carpeta')
      .update({
        set_code_rareza: editRareza.trim() || 'Sin especificar',
        tipo_propiedad: editPropiedad,
        dueno_id: editPropiedad === 'prestada_a_carpeta' ? editDuenoId : null,
        base_id: editBaseId || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', itemEditando.id);
    setGuardandoEdit(false);

    if (error) {
      if (error.code === '23505') {
        mostrarAviso(
          'err',
          'Ya existe otra fila con esa misma carta, rareza, dueño y base. Ajusta el stock en esa fila en lugar de duplicarla.'
        );
      } else {
        mostrarAviso('err', error.message);
      }
      return;
    }

    const restante = inventario.filter((i) => i.id !== itemEditando.id);
    setInventario(restante);
    const quedanParaSacar = restante.some(
      (i) =>
        i.stock_total > 0 &&
        evaluarEstadoCarpeta(i.banlist_tcg, i.genesys_points) === 'sacar'
    );
    if (!quedanParaSacar) {
      setSoloParaSacar(false);
    }

    setItemEditando(null);
    mostrarAviso('ok', `Carta "${itemEditando.nombre}" eliminada del inventario.`);
    await cargarDatos();
  };

  const handleEliminarCarta = async () => {
    if (!itemEditando) return;

    if (itemEditando.stock_disponible !== itemEditando.stock_total) {
      mostrarAviso(
        'err',
        'No puedes eliminar esta carta porque tiene copias prestadas actualmente.'
      );
      return;
    }

    const confirmar = window.confirm(
      `¿Eliminar "${itemEditando.nombre} (${itemEditando.set_code_rareza})" del inventario?`
    );
    if (!confirmar) return;

    setGuardandoEdit(true);
    const { error } = await supabase
      .from('inventario_carpeta')
      .delete()
      .eq('id', itemEditando.id);
    setGuardandoEdit(false);

    if (error) {
      if (error.code === '23503') {
        mostrarAviso(
          'err',
          'Esta carta tiene historial de préstamos y no puede borrarse. Baja su stock a 0 con el botón "-".'
        );
      } else {
        mostrarAviso('err', error.message);
      }
      return;
    }

    setItemEditando(null);
    mostrarAviso('ok', `Carta "${itemEditando.nombre}" eliminada del inventario.`);
    cargarDatos();
  };

  const esperar = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  const sincronizarBanlistYGenesys = async () => {
    const conId = inventario.filter((i) => i.card_id);
    if (conId.length === 0) return;

    const idsUnicos = Array.from(new Set(conId.map((i) => i.card_id)));
    const totalLotes = Math.ceil(idsUnicos.length / 40);
    setProgresoSync(`0/${totalLotes}`);

    try {
      const mapaCards = new Map<number, YgoCard>();
      const mapaGenesys = new Map<number, number>();

      for (let i = 0; i < idsUnicos.length; i += 40) {
        const numLote = Math.floor(i / 40) + 1;
        setProgresoSync(`${numLote}/${totalLotes}`);
        const lote = idsUnicos.slice(i, i + 40);

        // 1) Consulta normal: metadatos + Banlist TCG
        const resNormal = await fetch(
          `https://db.ygoprodeck.com/api/v7/cardinfo.php?id=${lote.join(',')}`
        );
        if (resNormal.ok) {
          const json = await resNormal.json();
          for (const card of (json.data ?? []) as YgoCard[]) {
            mapaCards.set(card.id, card);
            for (const img of card.card_images ?? []) {
              if (img.id) mapaCards.set(img.id, card);
            }
          }
        }

        await esperar(200);

        // 2) Consulta Genesys solo para cartas que NO sean Link ni Péndulo
        const loteGenesys = lote.filter((id) => {
          const c = mapaCards.get(id);
          return c && !esIlegalEnGenesys(c);
        });

        if (loteGenesys.length > 0) {
          const resGen = await fetch(
            `https://db.ygoprodeck.com/api/v7/cardinfo.php?id=${loteGenesys.join(',')}&format=genesys&misc=yes`
          );
          if (resGen.ok) {
            const jsonGen = await resGen.json();
            for (const card of (jsonGen.data ?? []) as YgoCard[]) {
              const pts = card.misc_info?.[0]?.genesys_points;
              const valor = typeof pts === 'number' ? pts : 0;
              mapaGenesys.set(card.id, valor);
              for (const img of card.card_images ?? []) {
                if (img.id) mapaGenesys.set(img.id, valor);
              }
            }
          }
          await esperar(200);
        }
      }

      // 3) Actualizar Supabase por cada card_id único
      let actualizadas = 0;
      for (const cardId of idsUnicos) {
        const card = mapaCards.get(cardId);
        if (!card) continue;
        const ptsGenesys = mapaGenesys.has(cardId) ? mapaGenesys.get(cardId)! : null;
        const meta = extraerMetadatosYgo(card, ptsGenesys);

        const { error } = await supabase
          .from('inventario_carpeta')
          .update(meta)
          .eq('card_id', cardId);

        if (!error) actualizadas++;
      }

      mostrarAviso(
        'ok',
        `Banlist TCG y puntos Genesys actualizados para ${actualizadas} cartas.`
      );
      await cargarDatos();
    } catch (err: unknown) {
      mostrarAviso(
        'err',
        err instanceof Error ? err.message : 'Error al sincronizar banlist y Genesys.'
      );
    } finally {
      setProgresoSync(null);
    }
  };

  if (loading || !esAdmin) {
    return <div className="p-6 text-center text-sm text-zinc-400">Verificando permisos...</div>;
  }

  const cartasParaSacar = inventario.filter(
    (item) =>
      item.stock_total > 0 &&
      evaluarEstadoCarpeta(item.banlist_tcg, item.genesys_points) === 'sacar'
  );

  const filtroSacarActivo = soloParaSacar && cartasParaSacar.length > 0;
  const q = filtro.trim().toLowerCase();

  const inventarioFiltrado = inventario.filter((item) => {
    if (filtroSacarActivo) {
      if (
        item.stock_total <= 0 ||
        evaluarEstadoCarpeta(item.banlist_tcg, item.genesys_points) !== 'sacar'
      ) {
        return false;
      }
    }
    if (!q) return true;
    return (
      item.nombre.toLowerCase().includes(q) ||
      (item.base?.nombre ?? '').toLowerCase().includes(q) ||
      item.set_code_rareza.toLowerCase().includes(q)
    );
  });

  return (
    <main className="max-w-4xl mx-auto p-4 space-y-6 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold">Gestión de Carpeta</h1>
          <p className="text-xs text-zinc-400">Carga cartas sueltas o agrúpalas en bases</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={progresoSync !== null}
            onClick={sincronizarBanlistYGenesys}
            className="text-xs bg-indigo-950 hover:bg-indigo-900 border border-indigo-700 text-indigo-200 disabled:opacity-50 px-3 py-2 rounded-lg transition"
          >
            {progresoSync
              ? `Sincronizando (${progresoSync})...`
              : 'Actualizar Banlist / Genesys'}
          </button>
          <button
            onClick={() => setMostrarFormBase(!mostrarFormBase)}
            className="text-xs bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 px-3 py-2 rounded-lg transition"
          >
            {mostrarFormBase ? 'Cerrar' : '+ Nueva Base'}
          </button>
        </div>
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

      {cartasParaSacar.length > 0 && (
        <div className="bg-red-950/50 border border-red-800/80 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <p className="text-xs font-bold text-red-200">
              {cartasParaSacar.length}{' '}
              {cartasParaSacar.length === 1
                ? 'carta baneada en TCG sin uso en Genesys'
                : 'cartas baneadas en TCG sin uso en Genesys'}
            </p>
            <p className="text-[11px] text-red-300/80">
              Están prohibidas en TCG y son ilegales o cuestan 50+ pts en Genesys. Considera sacarlas de la carpeta.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSoloParaSacar(!soloParaSacar)}
            className="shrink-0 text-xs font-semibold px-3 py-1.5 rounded-lg bg-red-900 hover:bg-red-800 text-red-100 transition"
          >
            {filtroSacarActivo ? 'Ver todo el inventario' : 'Ver solo estas'}
          </button>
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

      {/* FORMULARIO: CARGA RÁPIDA POR LOTES Y MÚLTIPLES RAREZAS */}
      <CargaRapidaInventario
        bases={bases}
        perfiles={perfiles}
        onGuardado={cargarDatos}
      />

      {/* LISTA ACTUAL DEL INVENTARIO */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold">
              Inventario actual ({inventarioFiltrado.length})
            </h2>
            {(soloParaSacar || filtroSacarActivo) && (
              <button
                type="button"
                onClick={() => setSoloParaSacar(false)}
                className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-red-950 text-red-200 border border-red-800 hover:bg-red-900 transition"
              >
                Solo baneadas ✕
              </button>
            )}
          </div>
          <input
            type="text"
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
            placeholder="Filtrar por carta, rareza o base..."
            className="rounded-lg bg-zinc-900 border border-zinc-800 px-3 py-1.5 text-xs w-full sm:w-64"
          />
        </div>

        {inventarioFiltrado.length === 0 ? (
          <div className="text-xs text-zinc-500 bg-zinc-900 border border-zinc-800 rounded-xl p-6 text-center space-y-2.5">
            <p>Aún no hay cartas cargadas que coincidan con el filtro.</p>
            {(soloParaSacar || q) && (
              <button
                type="button"
                onClick={() => {
                  setSoloParaSacar(false);
                  setFiltro('');
                }}
                className="text-xs font-medium text-indigo-400 hover:text-indigo-300 underline"
              >
                Mostrar todo el inventario
              </button>
            )}
          </div>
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

                <div className="flex items-center gap-1.5 shrink-0">
                  <div className="text-right mr-1">
                    <p className="text-xs font-semibold">
                      {item.stock_disponible} / {item.stock_total}
                    </p>
                    <p className="text-[10px] text-zinc-500">disp / total</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => ajustarStock(item, -1)}
                    className="w-7 h-7 rounded bg-zinc-800 hover:bg-zinc-700 text-sm font-bold"
                  >
                    -
                  </button>
                  <button
                    type="button"
                    onClick={() => ajustarStock(item, 1)}
                    className="w-7 h-7 rounded bg-zinc-800 hover:bg-zinc-700 text-sm font-bold"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    onClick={() => abrirModalEditar(item)}
                    className="ml-1 px-2.5 h-7 rounded bg-zinc-800 hover:bg-indigo-600 border border-zinc-700 hover:border-indigo-500 text-[11px] font-medium text-zinc-200 transition"
                  >
                    Editar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* MODAL: EDITAR CARTA DEL INVENTARIO */}
      {itemEditando && (
        <div className="fixed inset-0 z-40 bg-black/75 flex items-end sm:items-center justify-center p-4">
          <form
            onSubmit={handleGuardarEdicion}
            className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center gap-3">
              {itemEditando.imagen_url && (
                <img
                  src={itemEditando.imagen_url}
                  alt={itemEditando.nombre}
                  className="w-10 h-14 object-cover rounded shrink-0"
                />
              )}
              <div className="min-w-0">
                <h3 className="font-bold text-sm truncate">Editar carta</h3>
                <p className="text-xs text-zinc-400 truncate">{itemEditando.nombre}</p>
              </div>
            </div>

            {/* Expansión / Rareza */}
            <div className="space-y-1.5">
              {cargandoSets ? (
                <p className="text-xs text-zinc-400">Cargando expansiones de YGOProDeck...</p>
              ) : cartaYgoEdit ? (
                <RarezaSelector
                  card={cartaYgoEdit}
                  value={editRareza}
                  onChange={setEditRareza}
                />
              ) : (
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">
                    Expansión y Rareza
                  </label>
                  <input
                    type="text"
                    required
                    value={editRareza}
                    onChange={(e) => setEditRareza(e.target.value)}
                    placeholder="Ej: RA01-EN008 (Secret Rare)"
                    className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
                  />
                </div>
              )}
            </div>

            {/* Propiedad */}
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Propiedad</label>
              <select
                value={editPropiedad}
                onChange={(e) => {
                  const val = e.target.value as TipoPropiedad;
                  setEditPropiedad(val);
                  if (val === 'donada') setEditDuenoId('');
                }}
                className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
              >
                <option value="donada">Donada (del equipo)</option>
                <option value="prestada_a_carpeta">Prestada por jugador</option>
              </select>
            </div>

            {/* Dueño */}
            {editPropiedad === 'prestada_a_carpeta' && (
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Dueño de la carta</label>
                <select
                  required
                  value={editDuenoId}
                  onChange={(e) => setEditDuenoId(e.target.value)}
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

            {/* Base */}
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Base (opcional)</label>
              <select
                value={editBaseId}
                onChange={(e) => setEditBaseId(e.target.value)}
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

            {/* Botones */}
            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                disabled={guardandoEdit}
                className="flex-1 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium py-2.5 rounded-lg"
              >
                {guardandoEdit ? 'Guardando...' : 'Guardar cambios'}
              </button>
              <button
                type="button"
                onClick={() => setItemEditando(null)}
                className="px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm rounded-lg"
              >
                Cancelar
              </button>
            </div>

            <div className="border-t border-zinc-800 pt-3">
              <button
                type="button"
                disabled={guardandoEdit}
                onClick={handleEliminarCarta}
                className="w-full text-xs text-red-400 hover:text-red-300 hover:bg-red-950/40 py-2 rounded-lg transition"
              >
                Eliminar carta del inventario
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}