'use client';

import {
  CategoriaCarta,
  FILTROS_INICIALES,
  FiltrosCatalogo,
  FiltroBanlistTcg,
} from '@/lib/ygoMetadata';

const ATRIBUTOS = ['DARK', 'LIGHT', 'EARTH', 'WATER', 'FIRE', 'WIND', 'DIVINE'];
const MECANICAS = [
  'Normal',
  'Effect',
  'Ritual',
  'Fusion',
  'Synchro',
  'Xyz',
  'Pendulum',
  'Link',
  'Tuner',
  'Flip',
];
const ICONOS_MAGIA = ['Normal', 'Quick-Play', 'Continuous', 'Field', 'Equip', 'Ritual'];
const ICONOS_TRAMPA = ['Normal', 'Continuous', 'Counter'];
const NIVELES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

interface Props {
  abierto: boolean;
  filtros: FiltrosCatalogo;
  racesDisponibles: string[];
  totalResultados: number;
  onChange: (nuevos: FiltrosCatalogo) => void;
  onCerrar: () => void;
}

export function FiltrosCatalogoModal({
  abierto,
  filtros,
  racesDisponibles,
  totalResultados,
  onChange,
  onCerrar,
}: Props) {
  if (!abierto) return null;

  const cambiarCategoria = (categoria: CategoriaCarta) => {
    onChange({
      ...FILTROS_INICIALES,
      buscarEnTexto: filtros.buscarEnTexto,
      banlistTcg: filtros.banlistTcg,
      soloGenesys: filtros.soloGenesys,
      maxPuntosGenesys: filtros.maxPuntosGenesys,
      categoria,
    });
  };

  const toggleItem = (lista: string[], valor: string) =>
    lista.includes(valor) ? lista.filter((v) => v !== valor) : [...lista, valor];

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center sm:p-4">
      <div className="w-full max-w-lg max-h-[85vh] flex flex-col bg-zinc-900 border-t sm:border border-zinc-800 rounded-t-2xl sm:rounded-2xl p-5 space-y-4">
        {/* Cabecera */}
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold">Filtros avanzados</h3>
          <button
            type="button"
            onClick={() => onChange(FILTROS_INICIALES)}
            className="text-xs text-zinc-400 hover:text-red-400"
          >
            Limpiar todo
          </button>
        </div>

        {/* Pestañas estilo Konami */}
        <div className="grid grid-cols-4 gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
          {(
            [
              ['all', 'Todas'],
              ['Monster', 'Monstruo'],
              ['Spell', 'Magia'],
              ['Trap', 'Trampa'],
            ] as [CategoriaCarta, string][]
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => cambiarCategoria(val)}
              className={`py-1.5 text-xs font-semibold rounded-lg transition ${
                filtros.categoria === val
                  ? 'bg-indigo-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Contenido scrollable */}
        <div className="overflow-y-auto space-y-4 pr-1 flex-1">
          {/* Switch buscar en efecto */}
          <label className="flex items-center justify-between bg-zinc-800/50 border border-zinc-800 rounded-xl px-3 py-2.5 cursor-pointer">
            <div>
              <p className="text-xs font-medium text-zinc-200">
                Buscar también en texto / efecto
              </p>
              <p className="text-[10px] text-zinc-400">
                Ej: escribe &quot;negate&quot;, &quot;banish&quot; o &quot;draw&quot; en el buscador
              </p>
            </div>
            <input
              type="checkbox"
              checked={filtros.buscarEnTexto}
              onChange={(e) =>
                onChange({ ...filtros, buscarEnTexto: e.target.checked })
              }
              className="rounded accent-indigo-600"
            />
          </label>

          {/* FILTROS DE MONSTRUO */}
          {filtros.categoria === 'Monster' && (
            <>
              {/* Atributo */}
              <div>
                <p className="text-xs text-zinc-400 mb-1.5">Atributo</p>
                <div className="flex flex-wrap gap-1.5">
                  {ATRIBUTOS.map((attr) => {
                    const activo = filtros.atributos.includes(attr);
                    return (
                      <button
                        key={attr}
                        type="button"
                        onClick={() =>
                          onChange({
                            ...filtros,
                            atributos: toggleItem(filtros.atributos, attr),
                          })
                        }
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-lg border transition ${
                          activo
                            ? 'bg-indigo-600 border-indigo-500 text-white'
                            : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:bg-zinc-700'
                        }`}
                      >
                        {attr}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tipo de Monstruo (Race) */}
              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">
                  Tipo de Monstruo (en carpeta)
                </label>
                <select
                  value={filtros.race}
                  onChange={(e) => onChange({ ...filtros, race: e.target.value })}
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-xs"
                >
                  <option value="">Todos los tipos</option>
                  {racesDisponibles.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              {/* Mecánica / Subtipo */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <p className="text-xs text-zinc-400">Tipo de carta / Subtipo</p>
                  <label className="flex items-center gap-1.5 text-[11px] text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={filtros.excluirTuner}
                      onChange={(e) =>
                        onChange({
                          ...filtros,
                          excluirTuner: e.target.checked,
                          mecanicas: e.target.checked
                            ? filtros.mecanicas.filter((m) => m !== 'Tuner')
                            : filtros.mecanicas,
                        })
                      }
                      className="rounded accent-indigo-600"
                    />
                    No Tuner
                  </label>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {MECANICAS.map((mec) => {
                    const activo = filtros.mecanicas.includes(mec);
                    return (
                      <button
                        key={mec}
                        type="button"
                        onClick={() =>
                          onChange({
                            ...filtros,
                            mecanicas: toggleItem(filtros.mecanicas, mec),
                            excluirTuner:
                              mec === 'Tuner' && !activo ? false : filtros.excluirTuner,
                          })
                        }
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-lg border transition ${
                          activo
                            ? 'bg-indigo-600 border-indigo-500 text-white'
                            : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:bg-zinc-700'
                        }`}
                      >
                        {mec}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Nivel / Rango / Link */}
              <div>
                <p className="text-xs text-zinc-400 mb-1.5">Nivel / Rango / Link</p>
                <div className="grid grid-cols-6 gap-1.5">
                  {NIVELES.map((n) => {
                    const activo = filtros.nivel === n;
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() =>
                          onChange({ ...filtros, nivel: activo ? null : n })
                        }
                        className={`py-1.5 text-xs font-semibold rounded-lg border transition ${
                          activo
                            ? 'bg-indigo-600 border-indigo-500 text-white'
                            : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:bg-zinc-700'
                        }`}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* FILTROS DE MAGIA */}
          {filtros.categoria === 'Spell' && (
            <div>
              <p className="text-xs text-zinc-400 mb-1.5">Tipo de Magia</p>
              <div className="flex flex-wrap gap-1.5">
                {ICONOS_MAGIA.map((icono) => {
                  const activo = filtros.iconos.includes(icono);
                  return (
                    <button
                      key={icono}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...filtros,
                          iconos: toggleItem(filtros.iconos, icono),
                        })
                      }
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition ${
                        activo
                          ? 'bg-emerald-600 border-emerald-500 text-white'
                          : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:bg-zinc-700'
                      }`}
                    >
                      {icono}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* FILTROS DE TRAMPA */}
          {filtros.categoria === 'Trap' && (
            <div>
              <p className="text-xs text-zinc-400 mb-1.5">Tipo de Trampa</p>
              <div className="flex flex-wrap gap-1.5">
                {ICONOS_TRAMPA.map((icono) => {
                  const activo = filtros.iconos.includes(icono);
                  return (
                    <button
                      key={icono}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...filtros,
                          iconos: toggleItem(filtros.iconos, icono),
                        })
                      }
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition ${
                        activo
                          ? 'bg-pink-600 border-pink-500 text-white'
                          : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:bg-zinc-700'
                      }`}
                    >
                      {icono}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {/* FORMATO: BANLIST TCG Y GENESYS */}
          <div className="border-t border-zinc-800 pt-4 space-y-3">
            <p className="text-xs font-semibold text-zinc-200">Formato y Banlist</p>

            {/* Banlist TCG */}
            <div>
              <p className="text-[11px] text-zinc-400 mb-1.5">Banlist TCG</p>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['all', 'Todas'],
                    ['Unlimited', 'Libres (3)'],
                    ['Limited', 'Limitadas (1)'],
                    ['Semi-Limited', 'Semi (2)'],
                    ['Forbidden', 'Baneadas (0)'],
                  ] as [FiltroBanlistTcg, string][]
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onChange({ ...filtros, banlistTcg: val })}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-lg border transition ${
                      filtros.banlistTcg === val
                        ? 'bg-indigo-600 border-indigo-500 text-white'
                        : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:bg-zinc-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Solo legales en Genesys */}
            <label className="flex items-center justify-between bg-zinc-800/50 border border-zinc-800 rounded-xl px-3 py-2 cursor-pointer">
              <div>
                <p className="text-xs font-medium text-zinc-200">Solo legales en Genesys</p>
                <p className="text-[10px] text-zinc-400">
                  Oculta Links, Péndulos y cartas excluidas del formato
                </p>
              </div>
              <input
                type="checkbox"
                checked={filtros.soloGenesys}
                onChange={(e) =>
                  onChange({
                    ...filtros,
                    soloGenesys: e.target.checked,
                    maxPuntosGenesys: e.target.checked ? filtros.maxPuntosGenesys : null,
                  })
                }
                className="rounded accent-sky-500"
              />
            </label>

            {/* Tope de puntos Genesys */}
            <div>
              <p className="text-[11px] text-zinc-400 mb-1.5">Puntos máximos en Genesys</p>
              <div className="flex flex-wrap gap-1.5">
                {[0, 10, 25, 50].map((pts) => {
                  const activo = filtros.maxPuntosGenesys === pts;
                  return (
                    <button
                      key={pts}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...filtros,
                          soloGenesys: activo ? filtros.soloGenesys : true,
                          maxPuntosGenesys: activo ? null : pts,
                        })
                      }
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-lg border transition ${
                        activo
                          ? 'bg-sky-600 border-sky-500 text-white'
                          : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:bg-zinc-700'
                      }`}
                    >
                      {pts === 0 ? '0 pts' : `≤ ${pts} pts`}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Botón final con contador en vivo */}
        <button
          type="button"
          onClick={onCerrar}
          className="w-full bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold py-2.5 rounded-xl transition"
        >
          Ver {totalResultados} {totalResultados === 1 ? 'carta' : 'cartas'}
        </button>
      </div>
    </div>
  );
}