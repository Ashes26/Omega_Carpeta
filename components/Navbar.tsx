'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';

export function Navbar() {
  const { user, perfil, esAdmin, signOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  if (!user) return null;

  const handleSignOut = async () => {
    await signOut();
    router.push('/login');
  };

  const linkClass = (href: string) =>
    `text-xs font-medium whitespace-nowrap px-2 py-1 rounded-md transition ${
      pathname === href
        ? 'bg-zinc-800 text-white'
        : 'text-zinc-400 hover:text-zinc-200'
    }`;

  return (
    <header className="sticky top-0 z-20 bg-zinc-900/95 backdrop-blur border-b border-zinc-800">
      <div className="max-w-4xl mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 overflow-x-auto">
          <Link href="/" className="font-bold text-sm text-zinc-100 mr-2 shrink-0">
            Carpeta YGO
          </Link>
          <Link href="/" className={linkClass('/')}>
            Carpeta
          </Link>
          <Link href="/mis-prestamos" className={linkClass('/mis-prestamos')}>
            Mis Préstamos
          </Link>
          <Link href="/prestamos/nuevo" className={linkClass('/prestamos/nuevo')}>
            + Externo
          </Link>
          {esAdmin && (
            <>
              <Link
                href="/admin/inventario"
                className="text-xs font-medium whitespace-nowrap px-2 py-1 rounded-md text-amber-400 hover:bg-zinc-800"
              >
                Inventario
              </Link>
              <Link
                href="/admin/auditoria"
                className="text-xs font-medium whitespace-nowrap px-2 py-1 rounded-md text-amber-400 hover:bg-zinc-800"
              >
                Auditoría
              </Link>
              <Link
                href="/admin/usuarios"
                className="text-xs font-medium whitespace-nowrap px-2 py-1 rounded-md text-amber-400 hover:bg-zinc-800"
              >
                Usuarios
              </Link>              
            </>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <span className="text-xs text-zinc-400 hidden sm:inline">
            {perfil?.nombre ?? user.email}
          </span>
          <button
            onClick={handleSignOut}
            className="text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-200 px-2.5 py-1.5 rounded-lg"
          >
            Salir
          </button>
        </div>
      </div>
    </header>
  );
}