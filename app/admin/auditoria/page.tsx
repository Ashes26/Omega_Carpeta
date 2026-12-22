'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import {
  AuditoriaLog,
  EstadoPrestamo,
  Perfil,
  Prestamo,
  TipoPrestamo,
} from '@/types/database';
import { AvisoBanner, AvisoData } from '@/components/AvisoBanner';

type TabAuditoria = 'por_verificar' | 'devoluciones' | 'activos' | 'logs';

const ETIQUETA_TIPO: Record<TipoPrestamo, { texto: string; clase: string }> = {
  carpeta_a_jugador: {
    texto: 'Carpeta → Jugador',
    clase: 'bg-indigo-950 text-indigo-300 border-indigo-800',
  },
  carpeta_a_externo: {
    texto: 'Carpeta → Externo',
    clase: 'bg-purple-950 text-purple-300 border-purple-800',
  },
  entre_jugadores: {
    texto: 'Entre jugadores',
    clase: 'bg-teal-950 text-teal-300 border-teal-800',
  },
  a_externo: {
    texto: 'Jugador → Externo',
    clase: 'bg-amber-950 text-amber-300 border-amber-800',
  },
  externo_a_jugador: {
    texto: 'Externo → Jugador',
    clase: 'bg-sky-950 text-sky-300 border-sky-800',
  },
  externo_a_carpeta: {
    texto: 'Externo → Carpeta',
    clase: 'bg-emerald-950 text-emerald-300 border-emerald-800',
  },
};

function esPrestamoDeCarpeta(tipo: TipoPrestamo) {
  return tipo === 'carpeta_a_jugador' || tipo === 'carpeta_a_externo';
}

function obtenerFechaLocalYMD(iso: string) {
  const d = new Date(iso);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export default function AdminAuditoriaPage() {
  const { user, esAdmin, loading } = useAuth();
  const router = useRouter();

  const [tab, setTab] = useState<TabAuditoria>('por_verificar');
  const [prestamos, setPrestamos] = useState<Prestamo[]>([]);
  const [logs, setLogs] = useState<AuditoriaLog[]>([]);
  const [perfiles, setPerfiles] = useState<Perfil[]>([]);
  const [procesando, setProcesando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<AvisoData | null>(null);
  const [expandidos, setExpandidos] = useState<Record<string, boolean>>({});

  // Filtros para la pestaña de Activos (mismo estilo que Historial Logs)
  const [filtroActivoCarta, setFiltroActivoCarta] = useState('');
  const [filtroActivoReceptor, setFiltroActivoReceptor] = useState('');
  const [filtroActivoPrestador, setFiltroActivoPrestador] = useState('');
  const [filtroActivoFechaDesde, setFiltroActivoFechaDesde] = useState('');
  const [filtroActivoFechaHasta, setFiltroActivoFechaHasta] = useState('');

  // Filtros para la pestaña de Historial Logs
  const [filtroCarta, setFiltroCarta] = useState('');
  const [filtroPersona, setFiltroPersona] = useState('');
  const [filtroAdmin, setFiltroAdmin] = useState('');
  const [filtroFechaDesde, setFiltroFechaDesde] = useState('');
  const [filtroFechaHasta, setFiltroFechaHasta] = useState('');

  // Estado para limpieza de fotos
  const [limpiandoFotos, setLimpiandoFotos] = useState(false);

  const cargarDatos = useCallback(async () => {
    const [resPrestamos, resLogs, resPerfiles] = await Promise.all([
      supabase
        .from('prestamos')
        .select(
          '*, prestador:perfiles!prestador_id(nombre), receptor:perfiles!receptor_id(nombre), base:bases(nombre)'
        )
        .in('estado', ['activo_sin_auditar', 'devolucion_pendiente', 'activo_auditado'])
        .order('fecha_creacion', { ascending: false }),
      supabase
        .from('auditoria_logs')
        .select(
          `*,
          admin:perfiles!admin_id(nombre),
          prestamo:prestamos(
            card_nombre,
            cantidad,
            tipo,
            nombre_externo,
            base:bases(nombre),
            prestador:perfiles!prestador_id(nombre),
            receptor:perfiles!receptor_id(nombre),
            creador:perfiles!creado_por(nombre)
          )`
        )
        .order('created_at', { ascending: false })
        .limit(200),
      supabase.from('perfiles').select('*').order('nombre'),
    ]);

    if (resPrestamos.data) setPrestamos(resPrestamos.data as Prestamo[]);
    if (resLogs.data) setLogs(resLogs.data as AuditoriaLog[]);
    if (resPerfiles.data) setPerfiles(resPerfiles.data as Perfil[]);
  }, []);

  useEffect(() => {
    if (!loading) {
      if (!user) router.replace('/login');
      else if (!esAdmin) router.replace('/');
      else cargarDatos();
    }
  }, [loading, user, esAdmin, router, cargarDatos]);

  const mostrarAviso = (tipo: 'ok' | 'err', texto: string) => {
    setAviso({ tipo, texto });
  };

  const cambiarTab = (nuevaTab: TabAuditoria) => {
    setTab(nuevaTab);
    setAviso(null);
  };

  const obtenerPersonaLog = (log: AuditoriaLog): string => {
    const p = log.prestamo;
    if (!p) return 'Sin datos';
    if (p.tipo === 'carpeta_a_jugador') {
      return `Carpeta → ${p.receptor?.nombre ?? p.creador?.nombre ?? 'Jugador'}`;
    }
    if (p.tipo === 'carpeta_a_externo') {
      return `Carpeta → ${p.nombre_externo ?? 'Externo'}`;
    }
    if (p.tipo === 'entre_jugadores') {
      return `${p.prestador?.nombre ?? 'Jugador'} → ${p.receptor?.nombre ?? 'Jugador'}`;
    }
    if (p.tipo === 'a_externo') {
      return `${p.prestador?.nombre ?? 'Jugador'} → ${p.nombre_externo ?? 'Externo'}`;
    }
    if (p.tipo === 'externo_a_carpeta') {
      return `${p.nombre_externo ?? 'Externo'} → Carpeta`;
    }
    return `${p.nombre_externo ?? 'Externo'} → ${p.receptor?.nombre ?? 'Jugador'}`;
  };

  const descripcionPartes = (p: Prestamo) => {
    if (p.tipo === 'carpeta_a_jugador') return `Carpeta → ${p.receptor?.nombre ?? 'Jugador'}`;
    if (p.tipo === 'carpeta_a_externo') return `Carpeta → ${p.nombre_externo ?? 'Externo'} (Externo)`;
    if (p.tipo === 'entre_jugadores') {
      return `${p.prestador?.nombre ?? 'Jugador'} → ${p.receptor?.nombre ?? 'Jugador'}`;
    }
    if (p.tipo === 'a_externo') {
      return `${p.prestador?.nombre ?? 'Jugador'} → ${p.nombre_externo ?? 'Externo'} (Externo)`;
    }
    if (p.tipo === 'externo_a_carpeta') {
      return `${p.nombre_externo ?? 'Externo'} (Externo) → Carpeta`;
    }
    return `${p.nombre_externo ?? 'Externo'} (Externo) → ${p.receptor?.nombre ?? 'Jugador'}`;
  };

  const textoBotonConfirmarDevolucion = (p: Prestamo, esLote: boolean) => {
    if (esPrestamoDeCarpeta(p.tipo)) {
      return esLote ? 'Confirmar todo en carpeta' : 'Confirmar en carpeta';
    }
    if (p.tipo === 'entre_jugadores') {
      const destino = p.prestador?.nombre ?? 'prestador';
      return esLote
        ? `Confirmar lote devuelto a ${destino}`
        : `Confirmar devuelto a ${destino}`;
    }
    if (p.tipo === 'a_externo') {
      const externo = p.nombre_externo ?? 'externo';
      return esLote
        ? `Confirmar lote recibido de ${externo}`
        : `Confirmar recibido de ${externo}`;
    }
    const externo = p.nombre_externo ?? 'externo';
    return esLote
      ? `Confirmar lote devuelto a ${externo}`
      : `Confirmar devuelto a ${externo}`;
  };

  const adminsUnicos = useMemo(() => {
    const set = new Set<string>();
    for (const log of logs) {
      if (log.admin?.nombre) set.add(log.admin.nombre);
    }
    return Array.from(set).sort();
  }, [logs]);

  const logsFiltrados = useMemo(() => {
    const qCarta = filtroCarta.trim().toLowerCase();
    const qPersona = filtroPersona.trim().toLowerCase();

    return logs.filter((log) => {
      if (qCarta) {
        const nombreCarta = (
          log.prestamo?.card_nombre ??
          log.prestamo?.base?.nombre ??
          ''
        ).toLowerCase();
        if (!nombreCarta.includes(qCarta)) return false;
      }

      if (qPersona) {
        const persona = obtenerPersonaLog(log).toLowerCase();
        const creador = (log.prestamo?.creador?.nombre ?? '').toLowerCase();
        if (!persona.includes(qPersona) && !creador.includes(qPersona)) return false;
      }

      if (filtroAdmin) {
        if ((log.admin?.nombre ?? '') !== filtroAdmin) return false;
      }

      if (filtroFechaDesde || filtroFechaHasta) {
        const fechaLocal = obtenerFechaLocalYMD(log.created_at);
        if (filtroFechaDesde && fechaLocal < filtroFechaDesde) return false;
        if (filtroFechaHasta && fechaLocal > filtroFechaHasta) return false;
      }

      return true;
    });
  }, [logs, filtroCarta, filtroPersona, filtroAdmin, filtroFechaDesde, filtroFechaHasta]);

  const limpiarFiltrosLog = () => {
    setFiltroCarta('');
    setFiltroPersona('');
    setFiltroAdmin('');
    setFiltroFechaDesde('');
    setFiltroFechaHasta('');
  };

  const limpiarFiltrosActivos = () => {
    setFiltroActivoCarta('');
    setFiltroActivoReceptor('');
    setFiltroActivoPrestador('');
    setFiltroActivoFechaDesde('');
    setFiltroActivoFechaHasta('');
  };

  const porVerificar = useMemo(
    () => prestamos.filter((p) => p.estado === 'activo_sin_auditar'),
    [prestamos]
  );
  const devoluciones = useMemo(
    () => prestamos.filter((p) => p.estado === 'devolucion_pendiente'),
    [prestamos]
  );
  const activos = useMemo(
    () => prestamos.filter((p) => p.estado === 'activo_auditado'),
    [prestamos]
  );

  const activosFiltrados = useMemo(() => {
    const q = filtroActivoCarta.trim().toLowerCase();

    return activos.filter((p) => {
      if (q) {
        const enCarta = (p.card_nombre ?? '').toLowerCase().includes(q);
        const enBase = (p.base?.nombre ?? '').toLowerCase().includes(q);
        const enRareza = (p.rareza ?? '').toLowerCase().includes(q);
        const enNotas = (p.notas ?? '').toLowerCase().includes(q);
        const enDetalle = Array.isArray(p.detalle_cartas)
          ? p.detalle_cartas.some((c) => c.card_nombre.toLowerCase().includes(q))
          : false;

        if (!enCarta && !enBase && !enRareza && !enNotas && !enDetalle) {
          return false;
        }
      }

      // Filtro: quién tiene el préstamo (Receptor)
      if (filtroActivoReceptor === '__CARPETA__') {
        if (p.tipo !== 'externo_a_carpeta') return false;
      } else if (filtroActivoReceptor === '__EXTERNOS__') {
        if (p.tipo !== 'carpeta_a_externo' && p.tipo !== 'a_externo') return false;
      } else if (filtroActivoReceptor) {
        if (p.receptor_id !== filtroActivoReceptor) return false;
      }

      // Filtro: quién lo prestó (Prestador)
      if (filtroActivoPrestador === '__CARPETA__') {
        if (p.tipo !== 'carpeta_a_jugador' && p.tipo !== 'carpeta_a_externo') return false;
      } else if (filtroActivoPrestador === '__EXTERNOS__') {
        if (p.tipo !== 'externo_a_jugador' && p.tipo !== 'externo_a_carpeta') return false;
      } else if (filtroActivoPrestador) {
        if (p.prestador_id !== filtroActivoPrestador) return false;
      }

      // Filtro: rango de fechas
      if (filtroActivoFechaDesde || filtroActivoFechaHasta) {
        const fechaLocal = obtenerFechaLocalYMD(p.fecha_creacion);
        if (filtroActivoFechaDesde && fechaLocal < filtroActivoFechaDesde) return false;
        if (filtroActivoFechaHasta && fechaLocal > filtroActivoFechaHasta) return false;
      }

      return true;
    });
  }, [
    activos,
    filtroActivoCarta,
    filtroActivoReceptor,
    filtroActivoPrestador,
    filtroActivoFechaDesde,
    filtroActivoFechaHasta,
  ]);

  const hayFiltrosActivosTab = Boolean(
    filtroActivoCarta.trim() ||
      filtroActivoReceptor ||
      filtroActivoPrestador ||
      filtroActivoFechaDesde ||
      filtroActivoFechaHasta
  );

  const procesarPrestamos = async (
    items: Prestamo[],
    nuevoEstado: EstadoPrestamo,
    accionLog: string,
    notaLog?: string
  ) => {
    if (!user || items.length === 0) return;
    const key = items.length === 1 ? items[0].id : items[0].lote_id ?? items[0].id;
    setProcesando(key);

    try {
      const ids = items.map((i) => i.id);
      const { error: errUpdate } = await supabase
        .from('prestamos')
        .update({
          estado: nuevoEstado,
          ...(nuevoEstado === 'devuelto' ? { fecha_devolucion: new Date().toISOString() } : {}),
        })
        .in('id', ids);

      if (errUpdate) throw errUpdate;

      const filasLog = items.map((item) => ({
        prestamo_id: item.id,
        inventario_id: item.inventario_id,
        admin_id: user.id,
        accion: accionLog,
        nota: notaLog ?? null,
      }));

      const { error: errLog } = await supabase.from('auditoria_logs').insert(filasLog);
      if (errLog) throw errLog;

      mostrarAviso(
        'ok',
        items.length > 1
          ? `Lote de ${items.length} registros actualizado (${accionLog}).`
          : `Movimiento actualizado (${accionLog}).`
      );
      await cargarDatos();
    } catch (err: unknown) {
      mostrarAviso('err', err instanceof Error ? err.message : 'Error al procesar auditoría.');
    } finally {
      setProcesando(null);
    }
  };

  const descargarArchivoCSV = (nombreArchivo: string, encabezados: string[], filas: string[][]) => {
    const contenido =
      '\uFEFF' +
      [encabezados, ...filas]
        .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\r\n');

    const blob = new Blob([contenido], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', nombreArchivo);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const exportarCSV = () => {
    const fechaHoy = new Date().toISOString().slice(0, 10);

    if (tab === 'logs') {
      if (logsFiltrados.length === 0) {
        mostrarAviso('err', 'No hay registros en el historial para exportar.');
        return;
      }
      const encabezados = [
        'Fecha',
        'Admin',
        'Acción',
        'Carta/Base',
        'Cantidad',
        'Jugador/Partes',
        'Nota',
      ];
      const filas = logsFiltrados.map((log) => [
        new Date(log.created_at).toLocaleString(),
        log.admin?.nombre ?? 'Admin',
        log.accion,
        log.prestamo?.card_nombre ?? log.prestamo?.base?.nombre ?? '',
        String(log.prestamo?.cantidad ?? ''),
        obtenerPersonaLog(log),
        log.nota ?? '',
      ]);
      descargarArchivoCSV(`historial-auditoria-${fechaHoy}.csv`, encabezados, filas);
      mostrarAviso('ok', `Exportados ${logsFiltrados.length} registros de auditoría.`);
      return;
    }

    const origen = tab === 'activos' && hayFiltrosActivosTab ? activosFiltrados : prestamos;
    if (origen.length === 0) {
      mostrarAviso('err', 'No hay préstamos activos o pendientes para exportar.');
      return;
    }

    const encabezados = [
      'Fecha',
      'Tipo',
      'Carta/Base',
      'Rareza',
      'Cantidad',
      'Prestador',
      'Receptor',
      'Estado',
      'Notas',
    ];
    const filas = origen.map((p) => {
      const prestador =
        p.tipo === 'carpeta_a_jugador' || p.tipo === 'carpeta_a_externo'
          ? 'CARPETA'
          : p.tipo === 'externo_a_jugador' || p.tipo === 'externo_a_carpeta'
          ? p.nombre_externo ?? 'Externo'
          : p.prestador?.nombre ?? '';

      const receptor =
        p.tipo === 'externo_a_carpeta'
          ? 'CARPETA'
          : p.tipo === 'a_externo' || p.tipo === 'carpeta_a_externo'
          ? p.nombre_externo ?? 'Externo'
          : p.receptor?.nombre ?? '';

      return [
        new Date(p.fecha_creacion).toLocaleString(),
        p.tipo,
        p.card_nombre ?? p.base?.nombre ?? '',
        p.rareza ?? '',
        String(p.cantidad),
        prestador,
        receptor,
        p.estado,
        p.notas ?? '',
      ];
    });

    descargarArchivoCSV(`prestamos-activos-${fechaHoy}.csv`, encabezados, filas);
    mostrarAviso('ok', `Exportados ${origen.length} préstamos.`);
  };

  const handleLimpiarFotosViejas = async () => {
    const dias = 30;
    const confirmar = window.confirm(
      `¿Eliminar las fotos de préstamos cerrados con más de ${dias} días? Los registros del historial se mantienen intactos.`
    );
    if (!confirmar) return;

    setLimpiandoFotos(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        throw new Error('Sesión expirada. Vuelve a iniciar sesión.');
      }

      const res = await fetch('/api/admin/limpiar-fotos', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ dias }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'No se pudieron limpiar las fotos.');
      }

      if (json.archivosEliminados === 0) {
        mostrarAviso('ok', `No hay fotos de préstamos cerrados con más de ${dias} días.`);
      } else {
        mostrarAviso(
          'ok',
          `Se eliminaron ${json.archivosEliminados} foto(s) de ${json.prestamosActualizados} préstamo(s) cerrados.`
        );
        await cargarDatos();
      }
    } catch (err: unknown) {
      mostrarAviso('err', err instanceof Error ? err.message : 'Error al limpiar fotos.');
    } finally {
      setLimpiandoFotos(false);
    }
  };

  const agruparPorLote = (lista: Prestamo[]) => {
    const grupos: { key: string; loteId: string | null; items: Prestamo[] }[] = [];
    const mapaLotes = new Map<string, Prestamo[]>();

    for (const p of lista) {
      if (p.lote_id) {
        const existente = mapaLotes.get(p.lote_id);
        if (existente) {
          existente.push(p);
        } else {
          const nuevo = [p];
          mapaLotes.set(p.lote_id, nuevo);
          grupos.push({ key: p.lote_id, loteId: p.lote_id, items: nuevo });
        }
      } else {
        grupos.push({ key: p.id, loteId: null, items: [p] });
      }
    }
    return grupos;
  };

  if (loading || !esAdmin) {
    return <div className="p-6 text-center text-sm text-zinc-400">Verificando permisos...</div>;
  }

  const listaActual =
    tab === 'por_verificar'
      ? porVerificar
      : tab === 'devoluciones'
      ? devoluciones
      : activosFiltrados;
  const gruposActuales = agruparPorLote(listaActual);
  const hayFiltrosLog = Boolean(
    filtroCarta || filtroPersona || filtroAdmin || filtroFechaDesde || filtroFechaHasta
  );

  return (
    <main className="max-w-4xl mx-auto p-4 space-y-4 pb-20">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold">Panel de Auditoría</h1>
          <p className="text-xs text-zinc-400">Verifica salidas y confirma devoluciones físicas</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/registrar-prestamo"
            className="text-xs bg-amber-600 hover:bg-amber-500 text-white font-medium px-3 py-1.5 rounded-lg"
          >
            + Registrar préstamo
          </Link>
          <button
            type="button"
            onClick={exportarCSV}
            className="text-xs bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 px-3 py-1.5 rounded-lg cursor-pointer"
          >
            {tab === 'logs' ? 'Exportar Logs CSV' : 'Exportar CSV'}
          </button>
          <button
            type="button"
            disabled={limpiandoFotos}
            onClick={handleLimpiarFotosViejas}
            className="text-xs bg-zinc-800 hover:bg-red-950/70 hover:border-red-800 hover:text-red-300 border border-zinc-700 disabled:opacity-50 px-3 py-1.5 rounded-lg transition cursor-pointer"
          >
            {limpiandoFotos ? 'Limpiando...' : 'Limpiar fotos (+30d)'}
          </button>
        </div>
      </div>

      {/* Pestañas */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-zinc-900 p-1 rounded-xl border border-zinc-800">
        <button
          type="button"
          onClick={() => cambiarTab('por_verificar')}
          className={`py-2 px-2 text-xs font-semibold rounded-lg transition cursor-pointer ${
            tab === 'por_verificar'
              ? 'bg-amber-600 text-white'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          Por verificar ({porVerificar.length})
        </button>
        <button
          type="button"
          onClick={() => cambiarTab('devoluciones')}
          className={`py-2 px-2 text-xs font-semibold rounded-lg transition cursor-pointer ${
            tab === 'devoluciones' ? 'bg-sky-600 text-white' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          Devoluciones ({devoluciones.length})
        </button>
        <button
          type="button"
          onClick={() => cambiarTab('activos')}
          className={`py-2 px-2 text-xs font-semibold rounded-lg transition cursor-pointer ${
            tab === 'activos' ? 'bg-indigo-600 text-white' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          Activos ({activos.length})
        </button>
        <button
          type="button"
          onClick={() => cambiarTab('logs')}
          className={`py-2 px-2 text-xs font-semibold rounded-lg transition cursor-pointer ${
            tab === 'logs' ? 'bg-zinc-700 text-white' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          Historial Logs ({logs.length})
        </button>
      </div>

      <AvisoBanner aviso={aviso} onClose={() => setAviso(null)} />

      {/* FILTROS PARA LA PESTAÑA ACTIVOS (MISMO ESTILO QUE HISTORIAL LOGS) */}
      {tab === 'activos' && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3.5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">
                Carta, Base o Externo
              </label>
              <input
                type="text"
                value={filtroActivoCarta}
                onChange={(e) => setFiltroActivoCarta(e.target.value)}
                placeholder="Ej: Ash Blossom, Fiendsmith..."
                className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-2.5 py-1.5 text-xs focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">
                Quién tiene el préstamo (Recibió)
              </label>
              <select
                value={filtroActivoReceptor}
                onChange={(e) => setFiltroActivoReceptor(e.target.value)}
                className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-2.5 py-1.5 text-xs focus:outline-none focus:border-indigo-500"
              >
                <option value="">Todos</option>
                <option value="__CARPETA__">Carpeta del equipo</option>
                <option value="__EXTERNOS__">Jugadores externos</option>
                {perfiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">
                Quién lo prestó (Prestador)
              </label>
              <select
                value={filtroActivoPrestador}
                onChange={(e) => setFiltroActivoPrestador(e.target.value)}
                className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-2.5 py-1.5 text-xs focus:outline-none focus:border-indigo-500"
              >
                <option value="">Todos</option>
                <option value="__CARPETA__">Carpeta del equipo</option>
                <option value="__EXTERNOS__">Jugadores externos</option>
                {perfiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 items-end">
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Desde fecha</label>
              <input
                type="date"
                value={filtroActivoFechaDesde}
                onChange={(e) => setFiltroActivoFechaDesde(e.target.value)}
                className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-2.5 py-1.5 text-xs focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Hasta fecha</label>
              <input
                type="date"
                value={filtroActivoFechaHasta}
                onChange={(e) => setFiltroActivoFechaHasta(e.target.value)}
                className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-2.5 py-1.5 text-xs focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="col-span-2 sm:col-span-1 flex items-center justify-between sm:justify-end gap-2">
              <span className="text-[11px] text-zinc-400">
                Mostrando {activosFiltrados.length} de {activos.length}
              </span>
              {hayFiltrosActivosTab && (
                <button
                  type="button"
                  onClick={limpiarFiltrosActivos}
                  className="text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-200 px-2.5 py-1.5 rounded-lg cursor-pointer"
                >
                  Limpiar
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PESTAÑA: HISTORIAL LOGS CON FILTROS */}
      {tab === 'logs' ? (
        <div className="space-y-3">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3.5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Carta o Base</label>
                <input
                  type="text"
                  value={filtroCarta}
                  onChange={(e) => setFiltroCarta(e.target.value)}
                  placeholder="Ej: Ash Blossom, Fiendsmith..."
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-2.5 py-1.5 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">
                  Persona que realizó la acción
                </label>
                <input
                  type="text"
                  value={filtroPersona}
                  onChange={(e) => setFiltroPersona(e.target.value)}
                  placeholder="Nombre del jugador o externo..."
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-2.5 py-1.5 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Auditado por</label>
                <select
                  value={filtroAdmin}
                  onChange={(e) => setFiltroAdmin(e.target.value)}
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-2.5 py-1.5 text-xs focus:outline-none focus:border-indigo-500"
                >
                  <option value="">Todos los admins</option>
                  {adminsUnicos.map((nombre) => (
                    <option key={nombre} value={nombre}>
                      {nombre}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 items-end">
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Desde fecha</label>
                <input
                  type="date"
                  value={filtroFechaDesde}
                  onChange={(e) => setFiltroFechaDesde(e.target.value)}
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-2.5 py-1.5 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Hasta fecha</label>
                <input
                  type="date"
                  value={filtroFechaHasta}
                  onChange={(e) => setFiltroFechaHasta(e.target.value)}
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-2.5 py-1.5 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="col-span-2 sm:col-span-1 flex items-center justify-between sm:justify-end gap-2">
                <span className="text-[11px] text-zinc-400">
                  Mostrando {logsFiltrados.length} de {logs.length}
                </span>
                {hayFiltrosLog && (
                  <button
                    type="button"
                    onClick={limpiarFiltrosLog}
                    className="text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-200 px-2.5 py-1.5 rounded-lg cursor-pointer"
                  >
                    Limpiar
                  </button>
                )}
              </div>
            </div>
          </div>

          {logsFiltrados.length === 0 ? (
            <p className="text-xs text-zinc-500 text-center py-10 bg-zinc-900 rounded-xl border border-zinc-800">
              No hay registros que coincidan con los filtros aplicados.
            </p>
          ) : (
            <div className="space-y-2">
              {logsFiltrados.map((log) => (
                <div
                  key={log.id}
                  className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-medium text-zinc-100">
                      <span className="text-amber-400">Auditó: {log.admin?.nombre ?? 'Admin'}</span>{' '}
                      · <span className="uppercase text-[11px] text-zinc-300">{log.accion}</span>
                    </p>
                    {log.prestamo && (
                      <>
                        <p className="text-xs text-zinc-200 truncate">
                          {log.prestamo.cantidad}x{' '}
                          {log.prestamo.card_nombre ?? log.prestamo.base?.nombre ?? 'Base'}
                        </p>
                        <p className="text-[11px] text-zinc-400 truncate">
                          Partes: {obtenerPersonaLog(log)}
                        </p>
                      </>
                    )}
                    {log.nota && <p className="text-[11px] text-zinc-500">{log.nota}</p>}
                  </div>
                  <span className="text-[10px] text-zinc-500 shrink-0">
                    {new Date(log.created_at).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : gruposActuales.length === 0 ? (
        <p className="text-xs text-zinc-500 text-center py-10 bg-zinc-900 rounded-xl border border-zinc-800">
          {tab === 'activos' && hayFiltrosActivosTab
            ? 'No hay préstamos activos que coincidan con los filtros aplicados.'
            : 'No hay movimientos pendientes en esta cola.'}
        </p>
      ) : (
        <div className="space-y-3">
          {gruposActuales.map((grupo) => {
            const esLote = grupo.items.length > 1;
            const primero = grupo.items[0];
            const ocupado = procesando === grupo.key;
            const esDeCarpeta = esPrestamoDeCarpeta(primero.tipo);
            const badgeTipo = ETIQUETA_TIPO[primero.tipo];

            return (
              <div
                key={grupo.key}
                className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-3"
              >
                {/* Cabecera del grupo / lote */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${badgeTipo.clase}`}
                      >
                        {badgeTipo.texto}
                      </span>
                      <p className="text-xs font-bold text-zinc-200">
                        {descripcionPartes(primero)}
                      </p>
                      {esLote && (
                        <span className="text-[10px] bg-indigo-950 text-indigo-300 border border-indigo-800 px-1.5 py-0.5 rounded">
                          Lote ({grupo.items.length} cartas)
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-500">
                      {new Date(primero.fecha_creacion).toLocaleString()}
                      {primero.base?.nombre ? ` · Base: ${primero.base.nombre}` : ''}
                    </p>
                  </div>

                  {primero.foto_url && (
                    <a
                      href={primero.foto_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs bg-zinc-800 hover:bg-zinc-700 text-indigo-300 px-2.5 py-1 rounded-lg"
                    >
                      Ver foto
                    </a>
                  )}
                </div>

                {/* Detalle de cartas */}
                <div className="space-y-2.5">
                  {grupo.items.map((item) => {
                    const detalle = Array.isArray(item.detalle_cartas) ? item.detalle_cartas : [];
                    const totalCopiasDetalle = detalle.reduce((acc, c) => acc + c.cantidad, 0);

                    return (
                      <div key={item.id} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {item.card_imagen_url && (
                              <img
                                src={item.card_imagen_url}
                                alt={item.card_nombre ?? 'Carta'}
                                loading="lazy"
                                className="w-8 h-12 object-cover rounded shrink-0"
                              />
                            )}
                            <div className="min-w-0">
                              <p className="text-sm font-medium truncate">
                                {item.cantidad}x {item.card_nombre ?? item.base?.nombre ?? 'Base'}
                              </p>
                              <p className="text-xs text-zinc-400 truncate">
                                {item.rareza}
                                {item.notas ? ` · ${item.notas}` : ''}
                              </p>
                            </div>
                          </div>

                          {esLote && tab === 'devoluciones' && (
                            <button
                              type="button"
                              disabled={procesando === item.id}
                              onClick={() =>
                                procesarPrestamos([item], 'devuelto', 'confirmo_devolucion')
                              }
                              className="text-[11px] bg-emerald-700 hover:bg-emerald-600 text-white px-2.5 py-1 rounded shrink-0 cursor-pointer"
                            >
                              Confirmar esta
                            </button>
                          )}
                        </div>

                        {detalle.length > 0 && (
                          <div className="pl-1">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandidos((prev) => ({
                                  ...prev,
                                  [item.id]: !prev[item.id],
                                }))
                              }
                              className="text-xs text-indigo-400 hover:text-indigo-300 font-medium cursor-pointer"
                            >
                              {expandidos[item.id]
                                ? `Ocultar cartas incluidas (${totalCopiasDetalle})`
                                : `Ver cartas incluidas (${totalCopiasDetalle})`}
                            </button>

                            {expandidos[item.id] && (
                              <div className="mt-1.5 max-h-60 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 bg-zinc-950/60 border border-zinc-800 rounded-lg p-2">
                                {detalle.map((c, idx) => (
                                  <div
                                    key={`${item.id}-${c.card_id}-${idx}`}
                                    className="flex items-center gap-2 text-xs bg-zinc-900/60 rounded p-1.5 border border-zinc-800/70"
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
                    );
                  })}
                </div>

                {/* Botones de acción principal */}
                <div className="flex flex-wrap gap-2 pt-2 border-t border-zinc-800/80">
                  {tab === 'por_verificar' && (
                    <>
                      <button
                        type="button"
                        disabled={ocupado}
                        onClick={() =>
                          procesarPrestamos(grupo.items, 'activo_auditado', 'aprobo_salida')
                        }
                        className="flex-1 sm:flex-none bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-medium px-3.5 py-2 rounded-lg cursor-pointer"
                      >
                        {esLote ? 'Aprobar lote completo' : 'Aprobar salida'}
                      </button>
                      <button
                        type="button"
                        disabled={ocupado}
                        onClick={() =>
                          procesarPrestamos(
                            grupo.items,
                            'rechazado',
                            'rechazo_prestamo',
                            esDeCarpeta
                              ? 'Rechazado en auditoría (stock restaurado)'
                              : 'Rechazado en auditoría'
                          )
                        }
                        className="bg-red-900/70 hover:bg-red-800 disabled:opacity-50 text-red-200 text-xs font-medium px-3.5 py-2 rounded-lg cursor-pointer"
                      >
                        {esDeCarpeta ? 'Rechazar (devolver stock)' : 'Rechazar préstamo'}
                      </button>
                    </>
                  )}

                  {tab === 'devoluciones' && (
                    <>
                      <button
                        type="button"
                        disabled={ocupado}
                        onClick={() =>
                          procesarPrestamos(grupo.items, 'devuelto', 'confirmo_devolucion')
                        }
                        className="flex-1 sm:flex-none bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-medium px-3.5 py-2 rounded-lg cursor-pointer"
                      >
                        {textoBotonConfirmarDevolucion(primero, esLote)}
                      </button>
                      <button
                        type="button"
                        disabled={ocupado}
                        onClick={() =>
                          procesarPrestamos(
                            grupo.items,
                            'activo_auditado',
                            'rechazo_devolucion',
                            esDeCarpeta
                              ? 'Carta no encontrada en carpeta o rareza incorrecta'
                              : 'Devolución no confirmada por las partes'
                          )
                        }
                        className="bg-amber-900/70 hover:bg-amber-800 disabled:opacity-50 text-amber-200 text-xs font-medium px-3.5 py-2 rounded-lg cursor-pointer"
                      >
                        No recibida (volver a activo)
                      </button>
                    </>
                  )}

                  {tab === 'activos' && (
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() =>
                        procesarPrestamos(
                          grupo.items,
                          'devuelto',
                          'confirmo_devolucion',
                          'Cerrado directamente por admin'
                        )
                      }
                      className="bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 text-zinc-200 text-xs font-medium px-3.5 py-2 rounded-lg cursor-pointer"
                    >
                      {esDeCarpeta ? 'Forzar devolución y restaurar stock' : 'Marcar como devuelto'}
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