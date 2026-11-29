'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { Perfil } from '@/types/database';

export default function AdminUsuariosPage() {
  const { user, esAdmin, loading } = useAuth();
  const router = useRouter();

  const [perfiles, setPerfiles] = useState<Perfil[]>([]);
  const [busqueda, setBusqueda] = useState('');
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'err'; texto: string } | null>(null);

  // Estado del modal de cambio de clave
  const [usuarioModal, setUsuarioModal] = useState<Perfil | null>(null);
  const [nuevaClave, setNuevaClave] = useState('');
  const [guardando, setGuardando] = useState(false);

  const cargarPerfiles = useCallback(async () => {
    const { data } = await supabase.from('perfiles').select('*').order('nombre');
    if (data) setPerfiles(data as Perfil[]);
  }, []);

  useEffect(() => {
    if (!loading) {
      if (!user) router.replace('/login');
      else if (!esAdmin) router.replace('/');
      else cargarPerfiles();
    }
  }, [loading, user, esAdmin, router, cargarPerfiles]);

  const mostrarAviso = (tipo: 'ok' | 'err', texto: string) => {
    setAviso({ tipo, texto });
    setTimeout(() => setAviso(null), 5000);
  };

  const generarClaveRapida = () => {
    const num = Math.floor(1000 + Math.random() * 9000);
    setNuevaClave(`Ygo${num}!`);
  };

  const abrirModal = (perfil: Perfil) => {
    setUsuarioModal(perfil);
    setNuevaClave('');
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usuarioModal || nuevaClave.length < 6) return;

    setGuardando(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        throw new Error('No se encontró una sesión activa. Vuelve a iniciar sesión.');
      }

      const res = await fetch('/api/admin/reset-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          userId: usuarioModal.id,
          newPassword: nuevaClave,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'No se pudo cambiar la contraseña.');
      }

      mostrarAviso(
        'ok',
        `Contraseña de ${usuarioModal.nombre} actualizada. Ya puede iniciar sesión con la nueva clave.`
      );
      setUsuarioModal(null);
      setNuevaClave('');
    } catch (err: unknown) {
      mostrarAviso('err', err instanceof Error ? err.message : 'Error al actualizar clave.');
    } finally {
      setGuardando(false);
    }
  };

  if (loading || !esAdmin) {
    return <div className="p-6 text-center text-sm text-zinc-400">Verificando permisos...</div>;
  }

  const filtrados = perfiles.filter((p) =>
    p.nombre.toLowerCase().includes(busqueda.trim().toLowerCase())
  );

  return (
    <main className="max-w-4xl mx-auto p-4 space-y-4 pb-20">
      <div>
        <h1 className="text-lg font-bold">Usuarios del Equipo</h1>
        <p className="text-xs text-zinc-400">
          Restablece contraseñas olvidadas sin entrar a Supabase
        </p>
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

      <input
        type="text"
        value={busqueda}
        onChange={(e) => setBusqueda(e.target.value)}
        placeholder="Buscar miembro del equipo..."
        className="w-full rounded-lg bg-zinc-900 border border-zinc-800 px-3 py-2 text-sm focus:outline-none focus:border-indigo-500"
      />

      <div className="space-y-2">
        {filtrados.map((p) => (
          <div
            key={p.id}
            className="flex items-center justify-between gap-3 bg-zinc-900 border border-zinc-800 rounded-xl p-3.5"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">{p.nombre}</p>
              <span
                className={`text-[10px] font-semibold uppercase tracking-wide ${
                  p.rol === 'admin' ? 'text-amber-400' : 'text-zinc-400'
                }`}
              >
                {p.rol}
              </span>
            </div>

            <button
              onClick={() => abrirModal(p)}
              className="shrink-0 text-xs bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-100 px-3 py-1.5 rounded-lg transition"
            >
              Cambiar clave
            </button>
          </div>
        ))}
      </div>

      {/* MODAL: CAMBIAR CONTRASEÑA */}
      {usuarioModal && (
        <div className="fixed inset-0 z-40 bg-black/75 flex items-end sm:items-center justify-center p-4">
          <form
            onSubmit={handleResetPassword}
            className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4"
          >
            <div>
              <h3 className="font-bold text-sm">Cambiar contraseña</h3>
              <p className="text-xs text-zinc-400">
                Jugador: <strong className="text-zinc-200">{usuarioModal.nombre}</strong>
              </p>
            </div>

            <div className="space-y-2">
              <label className="block text-xs text-zinc-400">
                Nueva contraseña (mínimo 6 caracteres)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  minLength={6}
                  value={nuevaClave}
                  onChange={(e) => setNuevaClave(e.target.value)}
                  placeholder="Escribe o genera una clave..."
                  className="flex-1 rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={generarClaveRapida}
                  className="text-xs bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 px-3 rounded-lg shrink-0"
                >
                  Generar
                </button>
              </div>
              {nuevaClave.length >= 6 && (
                <button
                  type="button"
                  onClick={() => navigator.clipboard.writeText(nuevaClave)}
                  className="text-[11px] text-indigo-400 hover:underline"
                >
                  Copiar clave al portapapeles
                </button>
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={guardando}
                className="flex-1 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium py-2.5 rounded-lg"
              >
                {guardando ? 'Guardando...' : 'Guardar nueva clave'}
              </button>
              <button
                type="button"
                onClick={() => setUsuarioModal(null)}
                className="px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-sm rounded-lg"
              >
                Cancelar
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}