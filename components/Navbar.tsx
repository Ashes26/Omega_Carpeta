'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';

export function Navbar() {
  const { user, perfil, esAdmin, signOut } = useAuth();
  const router = useRouter();

  if (!user) return null;

  const handleSignOut = async () => {
    await signOut();
    router.push('/login');
  };

  return (
    <header className="sticky top-0 z-20 bg-zinc-900/95 backdrop-blur border-b border-zinc-800">
      <div className="max-w-4xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
        <div className="flex items-center gap-4">
          <Link href="/" className="font-bold text-sm text-zinc-100">
            Carpeta YGO
          </Link>
          {esAdmin && (
            <Link
              href="/admin/inventario"
              className="text-xs text-amber-400 hover:text-amber-300 font-medium"
            >
              + Inventario
            </Link>
          )}
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right hidden sm:block">
            <p className="text-xs font-medium text-zinc-100 leading-tight">
              {perfil?.nombre ?? user.email}
            </p>
            <span
              className={`text-[10px] font-semibold uppercase tracking-wide ${
                esAdmin ? 'text-amber-400' : 'text-zinc-400'
              }`}
            >
              {esAdmin ? 'Admin' : 'Jugador'}
            </span>
          </div>

          <button
            onClick={handleSignOut}
            className="text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-200 px-2.5 py-1.5 rounded-lg transition"
          >
            Salir
          </button>
        </div>
      </div>
    </header>
  );
}