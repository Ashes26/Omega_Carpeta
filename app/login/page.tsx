'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

export default function LoginPage() {
  const router = useRouter();
  const [modo, setModo] = useState<'login' | 'registro'>('login');
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  useEffect(() => {
    const verificarSesion = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        router.replace('/');
      }
    };
    verificarSesion();
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCargando(true);

    try {
      if (modo === 'registro') {
        if (!nombre.trim()) {
          throw new Error('Ingresa tu nombre o apodo del equipo.');
        }
        const { error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { nombre: nombre.trim() },
          },
        });
        if (signUpError) throw signUpError;
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (signInError) throw signInError;
      }

      router.push('/');
      router.refresh();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Ocurrió un error al autenticar.'
      );
    } finally {
      setCargando(false);
    }
  };

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 grid grid-cols-1 lg:grid-cols-2">
      {/* PANEL IZQUIERDO: Solo visible en escritorio */}
      <section className="hidden lg:flex flex-col items-center justify-center relative overflow-hidden border-r border-zinc-800/80 bg-gradient-to-br from-indigo-950/40 via-zinc-950 to-zinc-950 p-12">
        <div className="absolute w-80 h-80 bg-indigo-600/15 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col items-center text-center max-w-md">
          <Image
            src="/logo-omega.png"
            alt="Logo Omega Proxy"
            width={220}
            height={220}
            priority
            className="object-contain drop-shadow-[0_0_25px_rgba(99,102,241,0.25)] mb-6"
          />
          <h1 className="text-4xl font-bold tracking-tight text-white">
            Proxy Carpeta
          </h1>
          <p className="mt-3 text-sm text-zinc-400">
            Inventario compartido, bases y préstamos de cartas de Omega Proxy.
          </p>
        </div>
      </section>

      {/* PANEL DERECHO: Formulario (Móvil y Web) */}
      <section className="flex flex-col items-center justify-center p-4 sm:p-8">
        {/* Cabecera con logo: Solo visible en móvil y tablet */}
        <div className="flex flex-col items-center mb-6 lg:hidden">
          <Image
            src="/logo-omega.png"
            alt="Logo Omega Proxy"
            width={92}
            height={92}
            priority
            className="object-contain mb-2.5"
          />
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Proxy Carpeta
          </h1>
        </div>

        <div className="w-full max-w-sm bg-zinc-900/90 border border-zinc-800 rounded-2xl p-6 sm:p-7 shadow-xl">
          <h2 className="hidden lg:block text-xl font-bold text-center mb-1">
            {modo === 'login' ? 'Iniciar sesión' : 'Crear cuenta'}
          </h2>
          <p className="text-xs text-zinc-400 text-center mb-6">
            {modo === 'login'
              ? 'Introduce tus Proxy credenciales'
              : 'Crea tu cuenta de jugador'}
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            {modo === 'registro' && (
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Nombre / Apodo
                </label>
                <input
                  type="text"
                  required
                  autoComplete="name"
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej: Carlos (Kaito)"
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2.5 text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            )}

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Correo</label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="jugador@correo.com"
                className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2.5 text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                Contraseña
              </label>
              <input
                type="password"
                required
                minLength={6}
                autoComplete={
                  modo === 'login' ? 'current-password' : 'new-password'
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-2.5 text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            {error && (
              <p className="text-xs text-red-400 bg-red-950/50 border border-red-900 rounded-lg p-2.5">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={cargando}
              className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium py-2.5 rounded-lg text-sm transition cursor-pointer"
            >
              {cargando
                ? 'Procesando...'
                : modo === 'login'
                ? 'Entrar'
                : 'Registrarme'}
            </button>
          </form>

          <button
            type="button"
            onClick={() => {
              setModo(modo === 'login' ? 'registro' : 'login');
              setError(null);
            }}
            className="w-full mt-4 text-xs text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
          >
            {modo === 'login'
              ? '¿No tienes cuenta? Regístrate aquí'
              : '¿Ya tienes cuenta? Inicia sesión'}
          </button>
        </div>
      </section>
    </main>
  );
}