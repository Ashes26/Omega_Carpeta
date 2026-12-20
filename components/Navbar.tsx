'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';

export function Navbar() {
  const { user, perfil, esAdmin, signOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [menuAbierto, setMenuAbierto] = useState(false);

  // Ocultar siempre si no hay sesión o si estamos en /login
  if (!user || pathname === '/login') return null;

  const cerrarMenu = () => setMenuAbierto(false);

  const handleSignOut = async () => {
    cerrarMenu();
    await signOut();
    router.push('/login');
  };

  const desktopLinkClass = (href: string, isAdmin = false) => {
    const activo = pathname === href;
    if (isAdmin) {
      return `text-xs font-medium whitespace-nowrap px-2.5 py-1.5 rounded-md transition ${
        activo
          ? 'bg-amber-500/20 text-amber-300'
          : 'text-amber-400/90 hover:text-amber-300 hover:bg-zinc-800'
      }`;
    }
    return `text-xs font-medium whitespace-nowrap px-2.5 py-1.5 rounded-md transition ${
      activo
        ? 'bg-zinc-800 text-white'
        : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'
    }`;
  };

  const mobileLinkClass = (href: string, isAdmin = false) => {
    const activo = pathname === href;
    if (isAdmin) {
      return `block w-full text-left text-sm font-medium px-3 py-2.5 rounded-lg transition ${
        activo
          ? 'bg-amber-500/20 text-amber-300'
          : 'text-amber-400 hover:bg-zinc-800'
      }`;
    }
    return `block w-full text-left text-sm font-medium px-3 py-2.5 rounded-lg transition ${
      activo
        ? 'bg-zinc-800 text-white'
        : 'text-zinc-300 hover:bg-zinc-800/60 hover:text-white'
    }`;
  };

  return (
    <header className="sticky top-0 z-30 bg-zinc-900/95 backdrop-blur border-b border-zinc-800">
      <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
        {/* Marca (Logo + Título) */}
        <Link
          href="/"
          onClick={cerrarMenu}
          className="flex items-center gap-2 shrink-0"
        >
          <Image
            src="/logo-omega.png"
            alt="Logo Omega Proxy"
            width={28}
            height={28}
            className="object-contain"
          />
          <span className="font-bold text-sm text-zinc-100 tracking-tight">
            Proxy Carpeta
          </span>
        </Link>

        {/* Navegación Desktop */}
        <nav className="hidden md:flex items-center gap-1">
          <Link href="/" className={desktopLinkClass('/')}>
            Carpeta
          </Link>
          <Link
            href="/mis-prestamos"
            className={desktopLinkClass('/mis-prestamos')}
          >
            Mis Préstamos
          </Link>
          <Link
            href="/prestamos/nuevo"
            className={desktopLinkClass('/prestamos/nuevo')}
          >
            Nuevos Préstamos
          </Link>

          {esAdmin && (
            <>
              <span className="h-4 w-px bg-zinc-700 mx-1.5" />
              <Link
                href="/admin/inventario"
                className={desktopLinkClass('/admin/inventario', true)}
              >
                Inventario
              </Link>
              <Link
                href="/admin/auditoria"
                className={desktopLinkClass('/admin/auditoria', true)}
              >
                Auditoría
              </Link>
              <Link
                href="/admin/usuarios"
                className={desktopLinkClass('/admin/usuarios', true)}
              >
                Usuarios
              </Link>
            </>
          )}
        </nav>

        {/* Usuario + Salir (Desktop) */}
        <div className="hidden md:flex items-center gap-2.5 shrink-0">
          <span className="text-xs text-zinc-400 max-w-[140px] truncate">
            {perfil?.nombre ?? user.email}
          </span>
          <button
            onClick={handleSignOut}
            className="text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-200 px-3 py-1.5 rounded-lg transition cursor-pointer"
          >
            Salir
          </button>
        </div>

        {/* Botón Hamburguesa (Móvil) */}
        <button
          type="button"
          onClick={() => setMenuAbierto((prev) => !prev)}
          aria-label={menuAbierto ? 'Cerrar menú' : 'Abrir menú'}
          aria-expanded={menuAbierto}
          className="md:hidden p-2 rounded-lg text-zinc-300 hover:text-white hover:bg-zinc-800 transition"
        >
          {menuAbierto ? (
            <svg
              className="w-5 h-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          ) : (
            <svg
              className="w-5 h-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4 6h16M4 12h16M4 18h16"
              />
            </svg>
          )}
        </button>
      </div>

      {/* Menú Desplegable (Móvil) */}
      {menuAbierto && (
        <div className="md:hidden border-t border-zinc-800 bg-zinc-900 px-4 py-3 space-y-1 shadow-xl">
          <Link href="/" onClick={cerrarMenu} className={mobileLinkClass('/')}>
            Carpeta
          </Link>
          <Link
            href="/mis-prestamos"
            onClick={cerrarMenu}
            className={mobileLinkClass('/mis-prestamos')}
          >
            Mis Préstamos
          </Link>
          <Link
            href="/prestamos/nuevo"
            onClick={cerrarMenu}
            className={mobileLinkClass('/prestamos/nuevo')}
          >
            Nuevos Préstamos
          </Link>

          {esAdmin && (
            <div className="pt-2 mt-2 border-t border-zinc-800 space-y-1">
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Administración
              </p>
              <Link
                href="/admin/inventario"
                onClick={cerrarMenu}
                className={mobileLinkClass('/admin/inventario', true)}
              >
                Inventario
              </Link>
              <Link
                href="/admin/auditoria"
                onClick={cerrarMenu}
                className={mobileLinkClass('/admin/auditoria', true)}
              >
                Auditoría
              </Link>
              <Link
                href="/admin/usuarios"
                onClick={cerrarMenu}
                className={mobileLinkClass('/admin/usuarios', true)}
              >
                Usuarios
              </Link>
            </div>
          )}

          <div className="pt-3 mt-2 border-t border-zinc-800 flex items-center justify-between px-1">
            <span className="text-xs text-zinc-400 truncate pr-3">
              {perfil?.nombre ?? user.email}
            </span>
            <button
              onClick={handleSignOut}
              className="text-xs font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-200 px-3 py-1.5 rounded-lg shrink-0"
            >
              Salir
            </button>
          </div>
        </div>
      )}
    </header>
  );
}