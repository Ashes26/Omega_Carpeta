'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Perfil, TipoPrestamo, YgoCard } from '@/types/database';
import { YgoCardSearch } from '@/components/YgoCardSearch';
import { RarezaSelector } from '@/components/RarezaSelector';
import { subirEvidencia } from '@/lib/uploadEvidencia';

export default function NuevoPrestamoExternoPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [perfiles, setPerfiles] = useState<Perfil[]>([]);
  const [tipo, setTipo] = useState<Exclude<TipoPrestamo, 'carpeta_a_jugador'>>('entre_jugadores');
  const [esBaseExterna, setEsBaseExterna] = useState(false);

  const [otroJugadorId, setOtroJugadorId] = useState('');
  const [nombreExterno, setNombreExterno] = useState('');
  const [nombreBaseExterna, setNombreBaseExterna] = useState('');

  const [carta, setCarta] = useState<YgoCard | null>(null);
  const [rareza, setRareza] = useState('Sin especificar');
  const [cantidad, setCantidad] = useState(1);
  const [notas, setNotas] = useState('');
  const [fotoFile, setFotoFile] = useState<File | null>(null);

  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setGuardando(true);

    try {
      let fotoUrl: string | null = null;
      if (fotoFile) {
        fotoUrl = await subirEvidencia(fotoFile, user.id);
      }

      let baseId: string | null = null;

      if (esBaseExterna) {
        if (!nombreBaseExterna.trim()) {
          throw new Error('Escribe el nombre de la base (ej: Base Snake-Eye).');
        }
        const duenoExt =
          tipo === 'externo_a_jugador'
            ? nombreExterno.trim()
            : perfiles.find((p) => p.id === otroJugadorId)?.nombre || 'Externo';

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
        baseId = baseCreada.id;
      } else if (!carta) {
        throw new Error('Busca y selecciona una carta de YGOProDeck.');
      }

      const payload = {
        tipo,
        prestador_id: tipo === 'externo_a_jugador' ? null : user.id,
        receptor_id:
          tipo === 'entre_jugadores'
            ? otroJugadorId
            : tipo === 'externo_a_jugador'
            ? user.id
            : null,
        nombre_externo: tipo === 'entre_jugadores' ? null : nombreExterno.trim(),
        base_id: baseId,
        card_id: carta?.id ?? null,
        card_nombre: carta?.name ?? (esBaseExterna ? nombreBaseExterna.trim() : null),
        card_imagen_url: carta?.card_images[0]?.image_url_small ?? null,
        rareza: esBaseExterna ? 'Base completa' : rareza,
        cantidad: esBaseExterna ? 1 : cantidad,
        estado: 'activo_sin_auditar',
        foto_url: fotoUrl,
        notas: notas.trim() || null,
        creado_por: user.id,
      };

      const { error: errInsert } = await supabase.from('prestamos').insert(payload);
      if (errInsert) throw errInsert;

      router.push('/mis-prestamos');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al registrar el préstamo.');
    } finally {
      setGuardando(false);
    }
  };

  if (loading || !user) return null;

  return (
    <main className="max-w-xl mx-auto p-4 pb-20">
      <h1 className="text-lg font-bold mb-1">Registrar préstamo externo</h1>
      <p className="text-xs text-zinc-400 mb-5">
        Para cartas o bases entre compañeros del equipo o con jugadores externos
      </p>

      <form
        onSubmit={handleSubmit}
        className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4"
      >
        <div>
          <label className="block text-xs text-zinc-400 mb-1">Tipo de movimiento</label>
          <select
            value={tipo}
            onChange={(e) => {
              setTipo(e.target.value as Exclude<TipoPrestamo, 'carpeta_a_jugador'>);
              setError(null);
            }}
            className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
          >
            <option value="entre_jugadores">Yo le presto a un compañero del equipo</option>
            <option value="a_externo">Yo le presto a un jugador externo</option>
            <option value="externo_a_jugador">Un externo me presta a mí</option>
          </select>
        </div>

        {tipo === 'entre_jugadores' ? (
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Compañero que recibe</label>
            <select
              required
              value={otroJugadorId}
              onChange={(e) => setOtroJugadorId(e.target.value)}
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
        ) : (
          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              Nombre del jugador externo
            </label>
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

        <label className="flex items-center gap-2 text-xs text-zinc-300 pt-1">
          <input
            type="checkbox"
            checked={esBaseExterna}
            onChange={(e) => {
              setEsBaseExterna(e.target.checked);
              setCarta(null);
            }}
            className="rounded"
          />
          Es una base completa (sin registrar carta por carta)
        </label>

        {esBaseExterna ? (
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Nombre de la base</label>
            <input
              type="text"
              required
              value={nombreBaseExterna}
              onChange={(e) => setNombreBaseExterna(e.target.value)}
              placeholder="Ej: Base Ryzeal (22 cartas)"
              className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
            />
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Carta</label>
              <YgoCardSearch onSelect={(c) => setCarta(c)} />
            </div>

            {carta && (
              <div className="space-y-3 bg-zinc-800/40 p-3 rounded-xl border border-zinc-800">
                <div className="flex items-center gap-3">
                  <img
                    src={carta.card_images[0]?.image_url_small}
                    alt={carta.name}
                    className="w-10 h-14 rounded object-cover"
                  />
                  <p className="text-sm font-semibold">{carta.name}</p>
                </div>

                <RarezaSelector card={carta} value={rareza} onChange={setRareza} />

                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Cantidad</label>
                  <input
                    type="number"
                    min={1}
                    value={cantidad}
                    onChange={(e) => setCantidad(Number(e.target.value))}
                    className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}
          </div>
        )}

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
          <label className="block text-xs text-zinc-400 mb-1">Notas (opcional)</label>
          <input
            type="text"
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            placeholder="Ej: Devolver el próximo sábado"
            className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm"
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
          className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium py-2.5 rounded-lg"
        >
          {guardando ? 'Guardando...' : 'Registrar préstamo'}
        </button>
      </form>
    </main>
  );
}