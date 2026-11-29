import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(request: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const secretKey = process.env.SUPABASE_SECRET_KEY;

    if (!supabaseUrl || !secretKey) {
      return NextResponse.json(
        { error: 'Falta configurar SUPABASE_SECRET_KEY en el servidor.' },
        { status: 500 }
      );
    }

    // 1. Verificar que viene el token de sesión del admin
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace(/^Bearer\s+/i, '');

    if (!token) {
      return NextResponse.json({ error: 'No autorizado.' }, { status: 401 });
    }

    // Cliente privilegiado (solo vive en el servidor)
    const supabaseAdmin = createClient(supabaseUrl, secretKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // 2. Validar el JWT y obtener quién llama
    const {
      data: { user: caller },
      error: authError,
    } = await supabaseAdmin.auth.getUser(token);

    if (authError || !caller) {
      return NextResponse.json({ error: 'Sesión inválida o expirada.' }, { status: 401 });
    }

    // 3. Confirmar que el usuario tiene rol 'admin' activo en public.perfiles
    const { data: perfilCaller, error: perfilError } = await supabaseAdmin
      .from('perfiles')
      .select('rol, activo')
      .eq('id', caller.id)
      .single();

    if (perfilError || !perfilCaller || perfilCaller.rol !== 'admin' || !perfilCaller.activo) {
      return NextResponse.json(
        { error: 'Solo los administradores pueden restablecer contraseñas.' },
        { status: 403 }
      );
    }

    // 4. Validar datos de entrada
    const body = await request.json();
    const targetUserId = typeof body.userId === 'string' ? body.userId.trim() : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

    if (!targetUserId || newPassword.length < 6) {
      return NextResponse.json(
        { error: 'Debes indicar el usuario y una contraseña de al menos 6 caracteres.' },
        { status: 400 }
      );
    }

    // 5. Cambiar la contraseña en Supabase Auth
    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(targetUserId, {
      password: newPassword,
    });

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 400 });
    }

    // 6. Registrar la acción en auditoria_logs para trazabilidad
    const { data: targetPerfil } = await supabaseAdmin
      .from('perfiles')
      .select('nombre')
      .eq('id', targetUserId)
      .single();

    await supabaseAdmin.from('auditoria_logs').insert({
      admin_id: caller.id,
      accion: 'restablecio_contrasena',
      nota: `Contraseña actualizada para: ${targetPerfil?.nombre ?? targetUserId}`,
    });

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Error interno del servidor.' },
      { status: 500 }
    );
  }
}