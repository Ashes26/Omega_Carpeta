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

type TabInventario = 'cartas' | 'bases';

export default function AdminInventarioPage() {
  const { user, esAdmin, loading } = useAuth();
  const router = useRouter();

  const [tab, setTab] = useState<TabInventario>('cartas');
  const [perfiles, setPerfiles] = useState<Perfil[]>([]);
  const [bases, setBases] = useState<Base[]>([]);
  const [inventario, setInventario] = useState<InventarioItem[]>([]);
  const [filtro, setFiltro] = useState('');
  const [filtroBases, setFiltroBases] = useState('');
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'err'; texto: string } | null>(null);

  // Estado formulario: Nueva Base
  const [mostrarFormBase, setMostrarFormBase] = useState(false);
  const [baseNombre, setBaseNombre] = useState('');
  const [baseDesc, setBaseDesc] = useState('');
  const [basePropiedad, setBasePropiedad] = useState<TipoPropiedad>('donada');
  const [baseDuenoId, setBaseDuenoId] = useState('');

  // Estado pestaña Bases: expandir cartas + modal editar base
  const [basesExpandidas, setBasesExpandidas] = useState<Record<string, boolean>>({});
  const [busquedaEnBase, setBusquedaEnBase] = useState<Record<string, string>>({});
  const toggleBaseExpandida = (baseId: string) => {
    const estabaAbierta = !!basesExpandidas[baseId];
    setBasesExpandidas((prev) => ({ ...prev, [baseId]: !estabaAbierta }));
    if (estabaAbierta) {
      setBusquedaEnBase((prev) => {
        const copia = { ...prev };
        delete copia[baseId];
        return copia;
      });
    }
  };
  const [baseEditando, setBaseEditando] = useState<Base | null>(null);
  const [editBaseNombre, setEditBaseNombre] = useState('');
  const [editBaseDesc, setEditBaseDesc] = useState('');
  const [editBasePropiedad, setEditBasePropiedad] = useState<TipoPropiedad>('donada');
  const [editBaseDuenoId, setEditBaseDuenoId] = useState('');
  const [guardandoBase, setGuardandoBase] = useState(false);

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
    if (
      soloParaSacar &&
      !inventario.some(
        (item) =>
          item.stock_total > 0 &&
          evaluarEstadoCarpeta(item.banlist_tcg, item.genesys_points) === 'sacar'
      )
    ) {
      setSoloParaSacar(false);
    }
  }, [inventario, soloParaSacar]);

  const mostrarAviso = (tipo: 'ok' | 'err', texto: string) => {
    setMensaje({ tipo, texto });
    setTimeout(() => setMensaje(null), 4500);
  };

  const resetearFormNuevaBase = () => {
    setBaseNombre('');
    setBaseDesc('');
    setBasePropiedad('donada');
    setBaseDuenoId('');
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

    resetearFormNuevaBase();
    setMostrarFormBase(false);
    mostrarAviso('ok', 'Base creada correctamente.');
    cargarDatos();
  };

  const abrirModalEditarBase = (base: Base) => {
    setBaseEditando(base);
    setEditBaseNombre(base.nombre);
    setEditBaseDesc(base.descripcion ?? '');
    setEditBasePropiedad(
      base.tipo_propiedad === 'prestada_a_carpeta' ? 'prestada_a_carpeta' : 'donada'
    );
    setEditBaseDuenoId(base.dueno_id ?? '');
  };

  const handleGuardarBase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!baseEditando || !editBaseNombre.trim()) return;

    if (editBasePropiedad === 'prestada_a_carpeta' && !editBaseDuenoId) {
      mostrarAviso('err', 'Selecciona el dueño de la base prestada.');
      return;
    }

    setGuardandoBase(true);
    const { error } = await supabase
      .from('bases')
      .update({
        nombre: editBaseNombre.trim(),
        descripcion: editBaseDesc.trim() || null,
        tipo_propiedad: editBasePropiedad,
        dueno_id: editBasePropiedad === 'prestada_a_carpeta' ? editBaseDuenoId : null,
      })
      .eq('id', baseEditando.id);
    setGuardandoBase(false);

    if (error) {
      mostrarAviso('err', error.message);
      return;
    }

    setBaseEditando(null);
    mostrarAviso('ok', `Base "${editBaseNombre.trim()}" actualizada.`);
    await cargarDatos();
  };

  const handleQuitarCartaDeBase = async (item: InventarioItem) => {
    const { error } = await supabase
      .from('inventario_carpeta')
      .update({
        base_id: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', item.id);

    if (error) {
      if (error.code === '23505') {
        mostrarAviso(
          'err',
          'Ya existe esa misma carta suelta (sin base) con la misma rareza y dueño. Edita o ajusta el stock en la pestaña Cartas.'
        );
      } else {
        mostrarAviso('err', error.message);
      }
      return;
    }

    mostrarAviso('ok', `"${item.nombre}" pasó a cartas sueltas.`);
    await cargarDatos();
  };

  const handleEliminarBase = async () => {
    if (!baseEditando) return;

    const cartasEnBase = inventario.filter((i) => i.base_id === baseEditando.id);
    if (cartasEnBase.length > 0) {
      mostrarAviso(
        'err',
        `Esta base todavía tiene ${cartasEnBase.length} ${
          cartasEnBase.length === 1 ? 'carta asignada' : 'cartas asignadas'
        }. Sácalas de la base antes de eliminarla.`
      );
      return;
    }

    const confirmar = window.confirm(
      `¿Eliminar la base "${baseEditando.nombre}" de la carpeta?`
    );
    if (!confirmar) return;

    setGuardandoBase(true);
    const { error } = await supabase.from('bases').delete().eq('id', baseEditando.id);

    if (error) {
      if (error.code === '23503') {
        // Tiene historial de préstamos: la archivamos sacándola de la carpeta
        const { error: errArchivar } = await supabase
          .from('bases')
          .update({ en_carpeta: false })
          .eq('id', baseEditando.id);
        setGuardandoBase(false);

        if (errArchivar) {
          mostrarAviso('err', errArchivar.message);
          return;
        }
        setBaseEditando(null);
        mostrarAviso(
          'ok',
          `La base "${baseEditando.nombre}" tenía historial de préstamos, así que se archivó fuera de la carpeta.`
        );
        await cargarDatos();
        return;
      }

      setGuardandoBase(false);
      mostrarAviso('err', error.message);
      return;
    }

    setGuardandoBase(false);
    setBaseEditando(null);
    mostrarAviso('ok', `Base "${baseEditando.nombre}" eliminada.`);
    await cargarDatos();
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

    const nombreCarta = itemEditando.nombre;
    setItemEditando(null);
    mostrarAviso('ok', `Cambios guardados en "${nombreCarta}".`);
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

    const nombreCarta = itemEditando.nombre;
    setItemEditando(null);
    mostrarAviso('ok', `Carta "${nombreCarta}" eliminada del inventario.`);
    await cargarDatos();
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

  const qBases = filtroBases.trim().toLowerCase();
  const basesFiltradas = bases.filter((b) => {
    if (!qBases) return true;
    return (
      b.nombre.toLowerCase().includes(qBases) ||
      (b.descripcion ?? '').toLowerCase().includes(qBases)
    );
  });

  const obtenerNombreDueno = (duenoId?: string | null) => {
    if (!duenoId) return 'Jugador';
    return perfiles.find((p) => p.id === duenoId)?.nombre ?? 'Jugador';
  };

  return (
    <main className="max-w-4xl mx-auto p-4 space-y-5 pb-16">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-white">Gestión de Carpeta</h1>
          <p className="text-xs text-zinc-400">
            Administra cartas individuales y bases completas del equipo
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === 'cartas' && (
            <button
              type="button"
              disabled={progresoSync !== null}
              onClick={sincronizarBanlistYGenesys}
              className="text-xs bg-indigo-950 hover:bg-indigo-900 border border-indigo-700 text-indigo-200 disabled:opacity-50 px-3 py-2 rounded-lg transition cursor-pointer"
            >
              {progresoSync
                ? `Sincronizando (${progresoSync})...`
                : 'Actualizar Banlist / Genesys'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (tab !== 'bases') setTab('bases');
              setMostrarFormBase((prev) => !prev);
            }}
            className="text-xs bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 px-3 py-2 rounded-lg transition cursor-pointer"
          >
            {mostrarFormBase ? 'Cerrar formulario' : '+ Nueva Base'}
          </button>
        </div>
      </div>

      {/* Pestañas: Cartas / Bases */}
      <div className="grid grid-cols-2 gap-1.5 bg-zinc-900 p-1 rounded-xl border border-zinc-800">
        <button
          type="button"
          onClick={() => setTab('cartas')}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs sm:text-sm font-medium transition cursor-pointer ${
            tab === 'cartas'
              ? 'bg-indigo-600 text-white shadow'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <span>Cartas</span>
          <span
            className={`text-[11px] px-1.5 py-0.5 rounded-full font-semibold ${
              tab === 'cartas'
                ? 'bg-indigo-500/80 text-white'
                : 'bg-zinc-800 text-zinc-300'
            }`}
          >
            {inventario.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTab('bases')}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs sm:text-sm font-medium transition cursor-pointer ${
            tab === 'bases'
              ? 'bg-amber-600 text-white shadow'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <span>Bases</span>
          <span
            className={`text-[11px] px-1.5 py-0.5 rounded-full font-semibold ${
              tab === 'bases'
                ? 'bg-amber-500/80 text-white'
                : 'bg-zinc-800 text-zinc-300'
            }`}
          >
            {bases.length}
          </span>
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

      {/* ==================== PESTAÑA 1: CARTAS ==================== */}
      {tab === 'cartas' && (
        <div className="space-y-6">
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
                className="shrink-0 text-xs font-semibold px-3 py-1.5 rounded-lg bg-red-900 hover:bg-red-800 text-red-100 transition cursor-pointer"
              >
                {filtroSacarActivo ? 'Ver todo el inventario' : 'Ver solo estas'}
              </button>
            </div>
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
                    className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-red-950 text-red-200 border border-red-800 hover:bg-red-900 transition cursor-pointer"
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
                    className="text-xs font-medium text-indigo-400 hover:text-indigo-300 underline cursor-pointer"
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
                          loading="lazy"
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
                        className="w-7 h-7 rounded bg-zinc-800 hover:bg-zinc-700 text-sm font-bold cursor-pointer"
                      >
                        -
                      </button>
                      <button
                        type="button"
                        onClick={() => ajustarStock(item, 1)}
                        className="w-7 h-7 rounded bg-zinc-800 hover:bg-zinc-700 text-sm font-bold cursor-pointer"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        onClick={() => abrirModalEditar(item)}
                        className="ml-1 px-2.5 h-7 rounded bg-zinc-800 hover:bg-indigo-600 border border-zinc-700 hover:border-indigo-500 text-[11px] font-medium text-zinc-200 transition cursor-pointer"
                      >
                        Editar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== PESTAÑA 2: BASES ==================== */}
      {tab === 'bases' && (
        <div className="space-y-4">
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
                  onChange={(e) => {
                    const val = e.target.value as TipoPropiedad;
                    setBasePropiedad(val);
                    if (val === 'donada') setBaseDuenoId('');
                  }}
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
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="bg-amber-600 hover:bg-amber-500 text-white text-xs font-medium px-4 py-2 rounded-lg cursor-pointer"
                >
                  Guardar Base
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetearFormNuevaBase();
                    setMostrarFormBase(false);
                  }}
                  className="bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-medium px-3 py-2 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">
              Bases en carpeta ({basesFiltradas.length})
            </h2>
            <input
              type="text"
              value={filtroBases}
              onChange={(e) => setFiltroBases(e.target.value)}
              placeholder="Buscar base por nombre o descripción..."
              className="rounded-lg bg-zinc-900 border border-zinc-800 px-3 py-1.5 text-xs w-full sm:w-64"
            />
          </div>

          {basesFiltradas.length === 0 ? (
            <div className="text-xs text-zinc-500 bg-zinc-900 border border-zinc-800 rounded-xl p-8 text-center">
              {bases.length === 0
                ? 'Todavía no hay bases creadas en la carpeta. Usa "+ Nueva Base" para crear la primera.'
                : 'Ninguna base coincide con la búsqueda.'}
            </div>
          ) : (
            <div className="space-y-3">
              {basesFiltradas.map((base) => {
                const cartasEnBase = inventario.filter((i) => i.base_id === base.id);
                const totalCopias = cartasEnBase.reduce((acc, i) => acc + i.stock_total, 0);
                const expandida = !!basesExpandidas[base.id];
                const textoFiltroBase = busquedaEnBase[base.id] ?? '';
                const filtroBaseNorm = textoFiltroBase.trim().toLowerCase();
                const cartasBaseFiltradas = filtroBaseNorm
                  ? cartasEnBase.filter(
                      (i) =>
                        i.nombre.toLowerCase().includes(filtroBaseNorm) ||
                        i.set_code_rareza.toLowerCase().includes(filtroBaseNorm)
                    )
                  : cartasEnBase;

                return (
                  <div
                    key={base.id}
                    className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-semibold text-zinc-100">{base.nombre}</p>
                        {base.descripcion && (
                          <p className="text-xs text-zinc-400">{base.descripcion}</p>
                        )}
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          <span className="text-[10px] bg-zinc-800 text-zinc-300 border border-zinc-700 px-2 py-0.5 rounded">
                            {cartasEnBase.length}{' '}
                            {cartasEnBase.length === 1 ? 'carta' : 'cartas'} ({totalCopias} copias)
                          </span>
                          {base.tipo_propiedad === 'prestada_a_carpeta' ? (
                            <span className="text-[10px] bg-amber-950 text-amber-300 border border-amber-800 px-2 py-0.5 rounded">
                              Prestada por: {obtenerNombreDueno(base.dueno_id)}
                            </span>
                          ) : (
                            <span className="text-[10px] bg-emerald-950 text-emerald-300 border border-emerald-800 px-2 py-0.5 rounded">
                              Donada (Equipo)
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleBaseExpandida(base.id)}
                          className="px-2.5 h-7 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-[11px] font-medium text-zinc-200 transition cursor-pointer"
                        >
                          {expandida ? 'Ocultar' : 'Ver cartas'}
                        </button>
                        <button
                          type="button"
                          onClick={() => abrirModalEditarBase(base)}
                          className="px-2.5 h-7 rounded bg-zinc-800 hover:bg-amber-600 border border-zinc-700 hover:border-amber-500 text-[11px] font-medium text-zinc-200 transition cursor-pointer"
                        >
                          Editar
                        </button>
                      </div>
                    </div>

                    {expandida && (
                      <div className="border-t border-zinc-800 pt-3 space-y-2">
                        {cartasEnBase.length === 0 ? (
                          <p className="text-xs text-zinc-500">
                            Esta base no tiene cartas asignadas todavía. Puedes agregarlas desde la pestaña Cartas.
                          </p>
                        ) : (
                          <>
                            {cartasEnBase.length > 6 && (
                              <div className="relative">
                                <input
                                  type="text"
                                  value={textoFiltroBase}
                                  onChange={(e) =>
                                    setBusquedaEnBase((prev) => ({
                                      ...prev,
                                      [base.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Filtrar cartas de esta base por nombre o rareza..."
                                  className="w-full rounded-md bg-zinc-950 border border-zinc-700 px-2.5 py-1.5 pr-7 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-amber-500"
                                />
                                {textoFiltroBase && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setBusquedaEnBase((prev) => ({
                                        ...prev,
                                        [base.id]: '',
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

                            {cartasBaseFiltradas.length === 0 ? (
                              <p className="text-[11px] text-zinc-500 text-center py-3">
                                Ninguna carta coincide con &ldquo;{textoFiltroBase}&rdquo;.
                              </p>
                            ) : (
                              <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
                                {cartasBaseFiltradas.map((item) => (
                                  <div
                                    key={item.id}
                                    className="flex items-center justify-between gap-2 bg-zinc-950/60 border border-zinc-800/80 rounded-lg p-2"
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      {item.imagen_url && (
                                        <img
                                          src={item.imagen_url}
                                          alt={item.nombre}
                                          loading="lazy"
                                          className="w-7 h-10 object-cover rounded shrink-0"
                                        />
                                      )}
                                      <div className="min-w-0">
                                        <p className="text-xs font-medium text-zinc-100 truncate">
                                          {item.stock_disponible}/{item.stock_total} · {item.nombre}
                                        </p>
                                        <p className="text-[10px] text-zinc-400 truncate">
                                          {item.set_code_rareza}
                                        </p>
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => abrirModalEditar(item)}
                                        className="text-[11px] px-2 py-1 rounded bg-zinc-800 hover:bg-indigo-600 text-zinc-200 transition cursor-pointer"
                                      >
                                        Editar
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleQuitarCartaDeBase(item)}
                                        className="text-[11px] px-2 py-1 rounded bg-zinc-800 hover:bg-red-900/70 text-zinc-300 hover:text-red-200 transition cursor-pointer"
                                      >
                                        Sacar
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODAL: EDITAR BASE */}
      {baseEditando && (
        <div className="fixed inset-0 z-40 bg-black/75 flex items-end sm:items-center justify-center p-4">
          <form
            onSubmit={handleGuardarBase}
            className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4"
          >
            <div>
              <h3 className="font-bold text-sm text-amber-400">Editar base</h3>
              <p className="text-xs text-zinc-400 truncate">{baseEditando.nombre}</p>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Nombre de la base</label>
              <input
                type="text"
                required
                value={editBaseNombre}
                onChange={(e) => setEditBaseNombre(e.target.value)}
                className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Descripción (opcional)</label>
              <input
                type="text"
                value={editBaseDesc}
                onChange={(e) => setEditBaseDesc(e.target.value)}
                placeholder="Ej: Core completo + Extra Deck"
                className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Propiedad</label>
              <select
                value={editBasePropiedad}
                onChange={(e) => {
                  const val = e.target.value as TipoPropiedad;
                  setEditBasePropiedad(val);
                  if (val === 'donada') setEditBaseDuenoId('');
                }}
                className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
              >
                <option value="donada">Donada (Es del equipo)</option>
                <option value="prestada_a_carpeta">Prestada por un jugador</option>
              </select>
            </div>

            {editBasePropiedad === 'prestada_a_carpeta' && (
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Dueño de la base</label>
                <select
                  required
                  value={editBaseDuenoId}
                  onChange={(e) => setEditBaseDuenoId(e.target.value)}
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

            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                disabled={guardandoBase}
                className="flex-1 bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-sm font-medium py-2.5 rounded-lg cursor-pointer"
              >
                {guardandoBase ? 'Guardando...' : 'Guardar cambios'}
              </button>
              <button
                type="button"
                onClick={() => setBaseEditando(null)}
                className="px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
            </div>

            <div className="border-t border-zinc-800 pt-3">
              <button
                type="button"
                disabled={guardandoBase}
                onClick={handleEliminarBase}
                className="w-full text-xs text-red-400 hover:text-red-300 hover:bg-red-950/40 py-2 rounded-lg transition cursor-pointer"
              >
                Eliminar base de la carpeta
              </button>
            </div>
          </form>
        </div>
      )}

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
                  preservarValorInicial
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
                className="flex-1 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium py-2.5 rounded-lg cursor-pointer"
              >
                {guardandoEdit ? 'Guardando...' : 'Guardar cambios'}
              </button>
              <button
                type="button"
                onClick={() => setItemEditando(null)}
                className="px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
            </div>

            <div className="border-t border-zinc-800 pt-3">
              <button
                type="button"
                disabled={guardandoEdit}
                onClick={handleEliminarCarta}
                className="w-full text-xs text-red-400 hover:text-red-300 hover:bg-red-950/40 py-2 rounded-lg transition cursor-pointer"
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