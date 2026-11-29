'use client';

import { useEffect, useState } from 'react';
import { YgoCard } from '@/types/database';

interface YgoCardSearchProps {
  onSelect: (card: YgoCard) => void;
  placeholder?: string;
}

export function YgoCardSearch({
  onSelect,
  placeholder = 'Buscar carta (en inglés, ej: Ash Blossom, Fiendsmith...)',
}: YgoCardSearchProps) {
  const [query, setQuery] = useState('');
  const [resultados, setResultados] = useState<YgoCard[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [sinResultados, setSinResultados] = useState(false);

  useEffect(() => {
    const termino = query.trim();
    if (termino.length < 3) {
      setResultados([]);
      setSinResultados(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setBuscando(true);
      setSinResultados(false);
      try {
        const res = await fetch(
          `https://db.ygoprodeck.com/api/v7/cardinfo.php?fname=${encodeURIComponent(termino)}&num=10&offset=0`,
          { signal: controller.signal }
        );

        if (!res.ok) {
          setResultados([]);
          setSinResultados(true);
          return;
        }

        const json = await res.json();
        setResultados(json.data ?? []);
      } catch (err: unknown) {
        if (err instanceof Error && err.name !== 'AbortError') {
          setResultados([]);
        }
      } finally {
        setBuscando(false);
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  return (
    <div className="relative">
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-indigo-500"
      />

      {buscando && (
        <p className="text-xs text-zinc-400 mt-1">Buscando en YGOProDeck...</p>
      )}

      {sinResultados && !buscando && (
        <p className="text-xs text-zinc-500 mt-1">
          No se encontraron cartas con &ldquo;{query}&rdquo;.
        </p>
      )}

      {resultados.length > 0 && (
        <ul className="absolute z-30 mt-1 w-full max-h-72 overflow-y-auto rounded-xl bg-zinc-900 border border-zinc-700 shadow-2xl divide-y divide-zinc-800">
          {resultados.map((card) => (
            <li key={card.id}>
              <button
                type="button"
                onClick={() => {
                  onSelect(card);
                  setQuery('');
                  setResultados([]);
                }}
                className="w-full flex items-center gap-3 p-2 hover:bg-zinc-800 text-left transition"
              >
                <img
                  src={card.card_images[0]?.image_url_small}
                  alt={card.name}
                  className="w-9 h-13 object-cover rounded shrink-0 bg-zinc-800"
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-zinc-100 truncate">
                    {card.name}
                  </p>
                  <p className="text-xs text-zinc-400 truncate">{card.type}</p>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}