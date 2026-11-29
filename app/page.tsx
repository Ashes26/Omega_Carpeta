'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';

export default function HomePage() {
  const { user, perfil, esAdmin, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-zinc-400">
        Cargando sesión...
      </div>
    );
  }

  return (
    <main className="max-w-4xl mx-auto p-4 space-y-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
        <h2 className="text-lg font-semibold">Hola, {perfil?.nombre}</h2>
        <p className="text-sm text-zinc-400 mt-1">
          Sesión conectada correctamente. Tu rol actual es{' '}
          <strong className={esAdmin ? 'text-amber-400' : 'text-indigo-400'}>
            {esAdmin ? 'Administrador' : 'Jugador'}
          </strong>
          .
        </p>
      </div>
    </main>
  );
}