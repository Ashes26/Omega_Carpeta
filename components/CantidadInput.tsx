'use client';

import { useEffect, useState } from 'react';

interface CantidadInputProps {
  value: number;
  onChange: (nuevoValor: number) => void;
  min?: number;
  max?: number;
}

export function CantidadInput({
  value,
  onChange,
  min = 1,
  max,
}: CantidadInputProps) {
  const [texto, setTexto] = useState(String(value));

  // Sincroniza si el padre resetea el valor (ej. vuelve a 1)
  useEffect(() => {
    setTexto(String(value));
  }, [value]);

  const limitar = (n: number) => {
    let res = Math.max(min, n);
    if (typeof max === 'number') res = Math.min(max, res);
    return res;
  };

  const ajustar = (delta: number) => {
    const actual = parseInt(texto, 10);
    const base = Number.isNaN(actual) ? min : actual;
    const siguiente = limitar(base + delta);
    setTexto(String(siguiente));
    onChange(siguiente);
  };

  return (
    <div className="flex items-center rounded-lg bg-zinc-800 border border-zinc-700 overflow-hidden w-full">
      <button
        type="button"
        onClick={() => ajustar(-1)}
        aria-label="Restar cantidad"
        className="px-3 py-2 text-sm font-bold text-zinc-300 hover:bg-zinc-700 active:bg-zinc-600 cursor-pointer shrink-0"
      >
        −
      </button>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        value={texto}
        onChange={(e) => {
          const soloDigitos = e.target.value.replace(/\D/g, '');
          setTexto(soloDigitos);
          const num = parseInt(soloDigitos, 10);
          if (!Number.isNaN(num) && num >= min) {
            onChange(limitar(num));
          }
        }}
        onBlur={() => {
          const num = parseInt(texto, 10);
          const valido = Number.isNaN(num) ? min : limitar(num);
          setTexto(String(valido));
          onChange(valido);
        }}
        className="w-full min-w-[2.5rem] text-center bg-transparent py-2 text-sm font-semibold text-zinc-100 focus:outline-none"
      />
      <button
        type="button"
        onClick={() => ajustar(1)}
        aria-label="Sumar cantidad"
        className="px-3 py-2 text-sm font-bold text-zinc-300 hover:bg-zinc-700 active:bg-zinc-600 cursor-pointer shrink-0"
      >
        +
      </button>
    </div>
  );
}