'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import {
  DetalleCartaPrestamo,
  Perfil,
  TipoPrestamo,
  YgoCard,
} from '@/types/database';
import { YgoCardSearch } from '@/components/YgoCardSearch';
import { RarezaSelector } from '@/components/RarezaSelector';
import { subirEvidencia } from '@/lib/uploadEvidencia';

interface CartaLista extends DetalleCartaPrestamo {
  uid: string;
}

type ModoMovimiento =
  | 'presto_a_companero'
  | 'companero_me_presta'
  | 'presto_a_externo'
  | 'externo_me_presta';

export default function NuevoPrestamoExternoPage() {
  const { user, perfil, loading } = useAuth();
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [perfiles, setPerfiles] = useState<Perfil[]>([]);
  const [modo, setModo] = useState<ModoMovimiento>('presto_a_companero');
  const [esBaseExterna, setEsBaseExterna] = useState(false);

  const [otroJugadorId, setOtroJugadorId] = useState('');
  const [nombreExterno, setNombreExterno] = useState('');
  const [nombreBaseExterna, setNombreBaseExterna] = useState('');

  // Carta en edición + lista acumulada
  const [carta, setCarta] = useState<YgoCard | null>(null);
  const [rareza, setRareza] = useState('Sin especificar');
  const [cantidadInput, setCantidadInput] = useState('1');
  const [listaCartas, setListaCartas] = useState<CartaLista[]>([]);

  const [notas, setNotas] = useState('');
  const [fotoFile, setFotoFile] = useState<File | null>(null);

  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [searchKey, setSearchKey] = useState(0);

  const esEntreCompaneros =
    modo === 'presto_a_companero' || modo === 'companero_me_presta';

  const resetearFormulario = useCallback(
    (modoInicial: ModoMovimiento = 'presto_a_companero') => {
      setModo(modoInicial);
      setEsBaseExterna(false);
      setOtroJugadorId('');
      setNombreExterno('');
      setNombreBaseExterna('');
      setCarta(null);
      setRareza('Sin especificar');
      setCantidadInput('1');
      setListaCartas([]);
      setNotas('');
      setFotoFile(null);
      setError(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setResetKey((k) => k + 1);
      setSearchKey((k) => k + 1);
    },
    []
  );

  useEffect(() => {
    resetearFormulario();
  }, [resetearFormulario]);

  useEffect(() => {
    if (!loading) {
      if (!user) {
        router.replace('/login');
      } else {
        supabase
          .from('perfiles')
          .select('*')
          .order('nombre')
          .then(({ data }) => {
            if (data) setPerfiles((data as Perfil[]).filter((p) => p.id !== user.id));
          });
      }
    }
  }, [loading, user, router]);

  const handleCambiarModo = (nuevoModo: ModoMovimiento) => {
    resetearFormulario(nuevoModo);
  };

  const obtenerCantidadSegura = () => {
    const num = parseInt(cantidadInput, 10);
    return Number.isNaN(num) || num < 1 ? 1 : num;
  };

  const ajustarCantidad = (delta: number) => {
    const siguiente = Math.max(1, obtenerCantidadSegura() + delta);
    setCantidadInput(String(siguiente));
  };

  const agregarCartaALista = () => {
    if (!carta) return;
    setError(null);

    const cantidad = obtenerCantidadSegura();
    const rarezaLimpia = rareza.trim() || 'Sin especificar';

    setListaCartas((prev) => {
      const idx = prev.findIndex(
        (c) => c.card_id === carta.id && c.rareza === rarezaLimpia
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
          card_id: carta.id,
          card_nombre: carta.name,
          card_imagen_url: carta.card_images[0]?.image_url_small ?? null,
          rareza: rarezaLimpia,
          cantidad,
        },
      ];
    });

    setCarta(null);
    setRareza('Sin especificar');
    setCantidadInput('1');
    setSearchKey((k) => k + 1);
  };

  const cambiarCantidadEnLista = (uid: string, delta: number) => {
    setListaCartas((prev) =>
      prev.map((c) =>
        c.uid === uid ? { ...c, cantidad: Math.max(1, c.cantidad + delta) } : c
      )
    );
  };

  const quitarCartaDeLista = (uid: string) => {
    setListaCartas((prev) => prev.filter((c) => c.uid !== uid));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setGuardando(true);

    try {
      if (esEntreCompaneros && !otroJugadorId) {
        throw new Error('Selecciona un compañero del equipo.');
      }
      if (!esEntreCompaneros && !nombreExterno.trim()) {
        throw new Error('Escribe el nombre del jugador externo.');
      }

      let fotoUrl: string | null = null;
      if (fotoFile) {
        fotoUrl = await subirEvidencia(fotoFile, user.id);
      }

      const tipoDB: Exclude<TipoPrestamo, 'carpeta_a_jugador'> =
        esEntreCompaneros
          ? 'entre_jugadores'
          : modo === 'presto_a_externo'
          ? 'a_externo'
          : 'externo_a_jugador';

      const prestadorId =
        modo === 'presto_a_companero' || modo === 'presto_a_externo'
          ? user.id
          : modo === 'companero_me_presta'
          ? otroJugadorId
          : null;

      const receptorId =
        modo === 'presto_a_companero'
          ? otroJugadorId
          : modo === 'companero_me_presta' || modo === 'externo_me_presta'
          ? user.id
          : null;

      const externoLimpio = esEntreCompaneros ? null : nombreExterno.trim();

      const cartasFinales: CartaLista[] = [...listaCartas];
      if (carta) {
        cartasFinales.push({
          uid: crypto.randomUUID(),
          card_id: carta.id,
          card_nombre: carta.name,
          card_imagen_url: carta.card_images[0]?.image_url_small ?? null,
          rareza: rareza.trim() || 'Sin especificar',
          cantidad: obtenerCantidadSegura(),
        });
      }

      if (esBaseExterna) {
        if (!nombreBaseExterna.trim()) {
          throw new Error('Escribe el nombre de la base (ej: Base Tri-Brigade).');
        }

        const duenoExt =
          modo === 'externo_me_presta'
            ? nombreExterno.trim()
            : modo === 'companero_me_presta'
            ? perfiles.find((p) => p.id === otroJugadorId)?.nombre || 'Compañero'
            : perfil?.nombre || 'Equipo';

        const { data: baseCreada, error: errBase } = await supabase
          .from('bases')
          .insert({
            nombre: nombreBaseExterna.trim(),
            en_carpeta: false,
            tipo_propiedad: 'externa',
            dueno_externo: duenoExt,
          })
          .select('id')
          .single();

        if (errBase) throw errBase;

        const detalleCartas: DetalleCartaPrestamo[] = cartasFinales.map(
          ({ card_id, card_nombre, card_imagen_url, rareza: r, cantidad: q }) => ({
            card_id,
            card_nombre,
            card_imagen_url,
            rareza: r,
            cantidad: q,
          })
        );

        const { error: errInsert } = await supabase.from('prestamos').insert({
          tipo: tipoDB,
          prestador_id: prestadorId,
          receptor_id: receptorId,
          nombre_externo: externoLimpio,
          base_id: baseCreada.id,
          card_id: null,
          card_nombre: nombreBaseExterna.trim(),
          card_imagen_url: null,
          rareza: 'Base completa',
          cantidad: 1,
          detalle_cartas: detalleCartas,
          estado: 'activo_sin_auditar',
          foto_url: fotoUrl,
          notas: notas.trim() || null,
          creado_por: user.id,
        });

        if (errInsert) throw errInsert;
        resetearFormulario();
        router.push('/mis-prestamos');
        router.refresh();
        return;
      }

      if (cartasFinales.length === 0) {
        throw new Error('Busca y añade al menos una carta de YGOProDeck.');
      }

      const loteId = cartasFinales.length > 1 ? crypto.randomUUID() : null;
      const filas = cartasFinales.map((item) => ({
        tipo: tipoDB,
        prestador_id: prestadorId,
        receptor_id: receptorId,
        nombre_externo: externoLimpio,
        base_id: null,
        lote_id: loteId,
        card_id: item.card_id,
        card_nombre: item.card_nombre,
        card_imagen_url: item.card_imagen_url,
        rareza: item.rareza,
        cantidad: item.cantidad,
        detalle_cartas: [],
        estado: 'activo_sin_auditar',
        foto_url: fotoUrl,
        notas: notas.trim() || null,
        creado_por: user.id,
      }));

      const { error: errInsert } = await supabase.from('prestamos').insert(filas);
      if (errInsert) throw errInsert;

      resetearFormulario();
      router.push('/mis-prestamos');
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al registrar el préstamo.');
    } finally {
      setGuardando(false);
    }
  };

  if (loading || !user) return null;

  const totalCartas = listaCartas.length + (carta ? 1 : 0);

  return (
    <main className="max-w-xl mx-auto p-4 pb-20">
      <h1 className="text-lg font-bold mb-1">Registrar préstamo</h1>
      <p className="text-xs text-zinc-400 mb-5">
        Para una o varias cartas entre compañeros del equipo o con jugadores externos
      </p>

      <form
        key={resetKey}
        autoComplete="off"
        onSubmit={handleSubmit}
        className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4"
      >
        <div>
          <label className="block text-xs text-zinc-400 mb-1">Tipo de movimiento</label>
          <select
            value={modo}
            onChange={(e) => handleCambiarModo(e.target.value as ModoMovimiento)}
            className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2.5 text-sm"
          >
            <option value="presto_a_companero">Yo le presto a un compañero del equipo</option>
            <option value="companero_me_presta">Un compañero del equipo me presta a mí</option>
            <option value="presto_a_externo">Yo le presto a un jugador externo</option>
            <option value="externo_me_presta">Un externo me presta a mí</option>
          </select>
        </div>

        {esEntreCompaneros ? (
          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              {modo === 'presto_a_companero'
                ? 'Compañero que recibe'
                : 'Compañero que te presta'}
            </label>
            <select
              required
              value={otroJugadorId}
              onChange={(e) => setOtroJugadorId(e.target.value)}
              className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2.5 text-sm"
            >
              <option value="">Selecciona jugador...</option>
              {perfiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              {modo === 'presto_a_externo'
                ? 'Jugador externo que recibe'
                : 'Jugador externo que te presta'}
            </label>
            <input
              type="text"
              required
              value={nombreExterno}
              onChange={(e) => setNombreExterno(e.target.value)}
              placeholder="Ej: Luis (del local)"
              className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2.5 text-sm"
            />
          </div>
        )}

        <label className="flex items-center gap-2 text-xs text-zinc-300 pt-1">
          <input
            type="checkbox"
            checked={esBaseExterna}
            onChange={(e) => {
              setEsBaseExterna(e.target.checked);
              if (!e.target.checked) setNombreBaseExterna('');
            }}
            className="rounded"
          />
          Es una base completa (opcionalmente puedes detallar cartas clave)
        </label>

        {esBaseExterna && (
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Nombre de la base</label>
            <input
              type="text"
              required
              value={nombreBaseExterna}
              onChange={(e) => setNombreBaseExterna(e.target.value)}
              placeholder="Ej: Base Tri-Brigade (22 cartas)"
              className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2.5 text-sm"
            />
          </div>
        )}

        {/* Buscador de cartas: obligatorio si son cartas sueltas, opcional si es una base */}
        <div className="space-y-3">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              {esBaseExterna
                ? 'Cartas clave o rarezas de la base (opcional)'
                : 'Buscar y añadir cartas'}
            </label>
            {esBaseExterna && (
              <p className="text-[11px] text-zinc-500 mb-2">
                Útil si la base tiene rarezas mezcladas. También se podrá completar o editar luego en Auditoría.
              </p>
            )}
            <YgoCardSearch key={searchKey} onSelect={(c) => setCarta(c)} />
          </div>

          {carta && (
            <div className="space-y-3 bg-zinc-800/40 p-3 rounded-xl border border-zinc-800">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={carta.card_images[0]?.image_url_small}
                    alt={carta.name}
                    className="w-10 h-14 rounded object-cover shrink-0"
                  />
                  <p className="text-sm font-semibold truncate">{carta.name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCarta(null);
                    setRareza('Sin especificar');
                    setCantidadInput('1');
                    setSearchKey((k) => k + 1);
                  }}
                  className="text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
                >
                  Quitar
                </button>
              </div>

              <RarezaSelector card={carta} value={rareza} onChange={setRareza} />

              <div className="flex items-end gap-2">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Cantidad</label>
                  <div className="flex items-center rounded-lg bg-zinc-800 border border-zinc-700 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => ajustarCantidad(-1)}
                      className="px-3 py-2 text-sm font-bold text-zinc-300 hover:bg-zinc-700 active:bg-zinc-600 cursor-pointer"
                      aria-label="Restar cantidad"
                    >
                      −
                    </button>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={cantidadInput}
                      onChange={(e) => {
                        const soloDigitos = e.target.value.replace(/\D/g, '');
                        setCantidadInput(soloDigitos);
                      }}
                      onBlur={() => setCantidadInput(String(obtenerCantidadSegura()))}
                      className="w-10 text-center bg-transparent py-2 text-sm font-semibold text-zinc-100 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => ajustarCantidad(1)}
                      className="px-3 py-2 text-sm font-bold text-zinc-300 hover:bg-zinc-700 active:bg-zinc-600 cursor-pointer"
                      aria-label="Sumar cantidad"
                    >
                      +
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={agregarCartaALista}
                  className="flex-1 bg-zinc-700 hover:bg-zinc-600 text-zinc-100 text-xs font-semibold py-2.5 px-3 rounded-lg transition cursor-pointer"
                >
                  + Añadir a la lista
                </button>
              </div>
            </div>
          )}

          {/* Lista de cartas acumuladas */}
          {listaCartas.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <p className="text-xs font-semibold text-indigo-300">
                {esBaseExterna
                  ? `Cartas detalladas en la base (${listaCartas.length})`
                  : `Cartas en este préstamo (${listaCartas.length})`}
              </p>
              {listaCartas.map((item) => (
                <div
                  key={item.uid}
                  className="flex items-center justify-between gap-2 bg-zinc-800/60 border border-zinc-700/70 rounded-lg p-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.card_imagen_url && (
                      <img
                        src={item.card_imagen_url}
                        alt={item.card_nombre}
                        className="w-7 h-10 object-cover rounded shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">
                        {item.cantidad}x {item.card_nombre}
                      </p>
                      <p className="text-[10px] text-zinc-400 truncate">{item.rareza}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => cambiarCantidadEnLista(item.uid, -1)}
                      className="w-6 h-6 rounded bg-zinc-700 hover:bg-zinc-600 text-xs font-bold text-zinc-200 cursor-pointer"
                      aria-label="Restar copia"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      onClick={() => cambiarCantidadEnLista(item.uid, 1)}
                      className="w-6 h-6 rounded bg-zinc-700 hover:bg-zinc-600 text-xs font-bold text-zinc-200 cursor-pointer"
                      aria-label="Sumar copia"
                    >
                      +
                    </button>
                    <button
                      type="button"
                      onClick={() => quitarCartaDeLista(item.uid)}
                      className="text-xs text-red-400 hover:text-red-300 px-1.5 py-1 cursor-pointer"
                    >
                      Eliminar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1">Foto de evidencia (opcional)</label>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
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
            placeholder="Ej: Devolver el próximo sábado"
            className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2.5 text-sm"
          />
        </div>

        {error && (
          <p className="text-xs text-red-400 bg-red-950/50 border border-red-900 rounded-lg p-2.5">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={guardando}
          className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium py-2.5 rounded-lg transition cursor-pointer"
        >
          {guardando
            ? 'Guardando...'
            : esBaseExterna
            ? totalCartas > 0
              ? `Registrar base (${totalCartas} ${totalCartas === 1 ? 'carta' : 'cartas'} detalladas)`
              : 'Registrar base completa'
            : totalCartas > 1
            ? `Registrar lote (${totalCartas} cartas)`
            : 'Registrar préstamo'}
        </button>
      </form>
    </main>
  );
}