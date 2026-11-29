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

export default function AdminRegistrarPrestamoPage() {
  const { user, esAdmin, loading } = useAuth();
  const router = useRouter();

  const [perfiles, setPerfiles] = useState<Perfil[]>([]);
  const [inventario, setInventario] = useState<InventarioItem[]>([]);

  // Campos del formulario
  const [tipo, setTipo] = useState<TipoPrestamo>('carpeta_a_jugador');
  const [prestadorId, setPrestadorId] = useState('');
  const [receptorId, setReceptorId] = useState('');
  const [nombreExterno, setNombreExterno] = useState('');

  // Selección desde inventario (solo para carpeta_a_jugador)
  const [filtroInv, setFiltroInv] = useState('');
  const [inventarioId, setInventarioId] = useState('');

  // Selección libre con YGOProDeck (para entre_jugadores / externos)
  const [cartaLibre, setCartaLibre] = useState<YgoCard | null>(null);
  const [rarezaLibre, setRarezaLibre] = useState('Sin especificar');

  const [cantidad, setCantidad] = useState(1);
  const [fechaOriginal, setFechaOriginal] = useState('');

  useEffect(() => {
    const hoy = new Date();
    const yyyy = hoy.getFullYear();
    const mm = String(hoy.getMonth() + 1).padStart(2, '0');
    const dd = String(hoy.getDate()).padStart(2, '0');
    setFechaOriginal(`${yyyy}-${mm}-${dd}`);
  }, []);
  const [notas, setNotas] = useState('Migrado desde Google Sheets');
  const [fotoFile, setFotoFile] = useState<File | null>(null);

  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'err'; texto: string } | null>(null);

  const cargarDatos = useCallback(async () => {
    const [resPerfiles, resInv] = await Promise.all([
      supabase.from('perfiles').select('*').order('nombre'),
      supabase
        .from('inventario_carpeta')
        .select('*, base:bases(nombre)')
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

  const inventarioFiltrado = useMemo(() => {
    const q = filtroInv.trim().toLowerCase();
    if (!q) return inventario;
    return inventario.filter(
      (i) =>
        i.nombre.toLowerCase().includes(q) ||
        i.set_code_rareza.toLowerCase().includes(q) ||
        (i.base?.nombre ?? '').toLowerCase().includes(q)
    );
  }, [inventario, filtroInv]);

  const itemSeleccionado = useMemo(
    () => inventario.find((i) => i.id === inventarioId) ?? null,
    [inventario, inventarioId]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setAviso(null);
    setGuardando(true);

    try {
      let fotoUrl: string | null = null;
      if (fotoFile) {
        fotoUrl = await subirEvidencia(fotoFile, user.id);
      }

      // Usa mediodía local para evitar desfases de día por zona horaria
      const fechaISO = fechaOriginal
        ? new Date(`${fechaOriginal}T12:00:00`).toISOString()
        : new Date().toISOString();

      let payload: Record<string, unknown>;

      if (tipo === 'carpeta_a_jugador') {
        if (!itemSeleccionado) {
          throw new Error('Selecciona una carta disponible de la carpeta.');
        }
        if (!receptorId) {
          throw new Error('Selecciona el jugador que tiene la carta.');
        }
        if (cantidad > itemSeleccionado.stock_disponible) {
          throw new Error(
            `Solo hay ${itemSeleccionado.stock_disponible} copias disponibles en inventario.`
          );
        }

        payload = {
          tipo,
          prestador_id: null,
          receptor_id: receptorId,
          nombre_externo: null,
          inventario_id: itemSeleccionado.id,
          base_id: itemSeleccionado.base_id,
          card_id: itemSeleccionado.card_id,
          card_nombre: itemSeleccionado.nombre,
          card_imagen_url: itemSeleccionado.imagen_url,
          rareza: itemSeleccionado.set_code_rareza,
          cantidad,
          estado: 'activo_auditado',
          foto_url: fotoUrl,
          notas: notas.trim() || null,
          creado_por: user.id,
          fecha_creacion: fechaISO,
        };
      } else {
        if (!cartaLibre) {
          throw new Error('Busca y selecciona una carta de YGOProDeck.');
        }
        if (tipo === 'entre_jugadores' && (!prestadorId || !receptorId)) {
          throw new Error('Selecciona tanto quien prestó como quien recibió.');
        }
        if (tipo === 'entre_jugadores' && prestadorId === receptorId) {
          throw new Error('El prestador y el receptor no pueden ser la misma persona.');
        }
        if (tipo === 'a_externo' && (!prestadorId || !nombreExterno.trim())) {
          throw new Error('Indica el jugador del equipo y el nombre del externo.');
        }
        if (tipo === 'externo_a_jugador' && (!receptorId || !nombreExterno.trim())) {
          throw new Error('Indica el nombre del externo y el jugador del equipo.');
        }

        payload = {
          tipo,
          prestador_id: tipo === 'externo_a_jugador' ? null : prestadorId,
          receptor_id: tipo === 'a_externo' ? null : receptorId,
          nombre_externo: tipo === 'entre_jugadores' ? null : nombreExterno.trim(),
          inventario_id: null,
          base_id: null,
          card_id: cartaLibre.id,
          card_nombre: cartaLibre.name,
          card_imagen_url: cartaLibre.card_images[0]?.image_url_small ?? null,
          rareza: rarezaLibre,
          cantidad,
          estado: 'activo_auditado',
          foto_url: fotoUrl,
          notas: notas.trim() || null,
          creado_por: user.id,
          fecha_creacion: fechaISO,
        };
      }

      const { data: prestamoCreado, error: errInsert } = await supabase
        .from('prestamos')
        .insert(payload)
        .select('id, inventario_id, card_nombre')
        .single();

      if (errInsert) throw errInsert;

      // Dejar constancia en auditoria_logs
      await supabase.from('auditoria_logs').insert({
        prestamo_id: prestamoCreado.id,
        inventario_id: prestamoCreado.inventario_id,
        admin_id: user.id,
        accion: 'registro_migracion',
        nota: notas.trim() || 'Préstamo registrado directamente por admin',
      });

      // Limpiar solo la carta para poder cargar la siguiente rápido
      setInventarioId('');
      setCartaLibre(null);
      setCantidad(1);
      setFotoFile(null);
      setAviso({
        tipo: 'ok',
        texto: `Registrado y auditado: ${cantidad}x ${prestamoCreado.card_nombre}. Puedes cargar el siguiente.`,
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

  return (
    <main className="max-w-2xl mx-auto p-4 space-y-4 pb-20">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold">Registrar préstamo existente</h1>
          <p className="text-xs text-zinc-400">
            Carga préstamos activos del Google Sheet ya auditados y con su fecha original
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
              setInventarioId('');
              setCartaLibre(null);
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
                Quién tiene la carta (Equipo)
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

        {/* Selección de carta */}
        {tipo === 'carpeta_a_jugador' ? (
          <div className="space-y-2">
            <label className="block text-xs text-zinc-400">
              Carta del inventario ({inventarioFiltrado.length} con stock)
            </label>
            <input
              type="text"
              value={filtroInv}
              onChange={(e) => setFiltroInv(e.target.value)}
              placeholder="Filtrar carta, rareza o base..."
              className="w-full rounded-lg bg-zinc-800/70 border border-zinc-700 px-3 py-1.5 text-xs"
            />
            <select
              required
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
                  {item.nombre} — {item.set_code_rareza}
                  {item.base?.nombre ? ` [${item.base.nombre}]` : ''} (disp: {item.stock_disponible})
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Buscar carta</label>
              <YgoCardSearch onSelect={(c) => setCartaLibre(c)} />
            </div>

            {cartaLibre && (
              <div className="space-y-3 bg-zinc-800/40 p-3 rounded-xl border border-zinc-800">
                <div className="flex items-center gap-3">
                  <img
                    src={cartaLibre.card_images[0]?.image_url_small}
                    alt={cartaLibre.name}
                    className="w-10 h-14 rounded object-cover"
                  />
                  <p className="text-sm font-semibold">{cartaLibre.name}</p>
                </div>
                <RarezaSelector card={cartaLibre} value={rarezaLibre} onChange={setRarezaLibre} />
              </div>
            )}
          </div>
        )}

        {/* Cantidad y fecha original */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              Cantidad
              {itemSeleccionado ? ` (máx. ${itemSeleccionado.stock_disponible})` : ''}
            </label>
            <input
              type="number"
              min={1}
              max={itemSeleccionado ? itemSeleccionado.stock_disponible : undefined}
              required
              value={cantidad}
              onChange={(e) => setCantidad(Number(e.target.value))}
              className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
            />
          </div>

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
          <label className="block text-xs text-zinc-400 mb-1">Notas</label>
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
          {guardando ? 'Registrando...' : 'Guardar préstamo ya auditado'}
        </button>
      </form>
    </main>
  );
}