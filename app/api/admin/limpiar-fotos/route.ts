import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const BUCKET = 'evidencias';
const ESTADOS_CERRADOS = new Set([
  'devuelto_auditado',
  'devuelto',
  'cerrado',
  'cancelado',
]);

function extraerRutaStorage(fotoUrl: string): string | null {
  try {
    const marcador = `/object/public/${BUCKET}/`;
    const idx = fotoUrl.indexOf(marcador);
    if (idx !== -1) {
      return decodeURIComponent(fotoUrl.slice(idx + marcador.length).split('?')[0]);
    }
    // Si se guardó solo la ruta relativa (ej: "userId/archivo.jpg")
    if (!fotoUrl.startsWith('http')) {
      return fotoUrl.replace(/^\/+/, '');
    }
    return null;
  } catch {
    return null;
  }
}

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

    // 1. Validar token del admin
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace(/^Bearer\s+/i, '');
    if (!token) {
      return NextResponse.json({ error: 'No autorizado.' }, { status: 401 });
    }

    const supabaseAdmin = createClient(supabaseUrl, secretKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const {
      data: { user: caller },
      error: authError,
    } = await supabaseAdmin.auth.getUser(token);

    if (authError || !caller) {
      return NextResponse.json({ error: 'Sesión inválida o expirada.' }, { status: 401 });
    }

    const { data: perfilCaller, error: perfilError } = await supabaseAdmin
      .from('perfiles')
      .select('rol, activo')
      .eq('id', caller.id)
      .single();

    if (perfilError || !perfilCaller || perfilCaller.rol !== 'admin' || !perfilCaller.activo) {
      return NextResponse.json(
        { error: 'Solo los administradores pueden limpiar evidencias.' },
        { status: 403 }
      );
    }

    // 2. Leer antigüedad mínima en días (por defecto 30)
    const body = await request.json().catch(() => ({}));
    const dias = typeof body.dias === 'number' && body.dias >= 0 ? Math.floor(body.dias) : 30;
    const fechaLimite = Date.now() - dias * 24 * 60 * 60 * 1000;

    // 3. Traer todos los préstamos que aún tengan foto_url
    const { data: prestamosConFoto, error: queryError } = await supabaseAdmin
      .from('prestamos')
      .select('*')
      .not('foto_url', 'is', null);

    if (queryError) {
      return NextResponse.json({ error: queryError.message }, { status: 500 });
    }

    if (!prestamosConFoto || prestamosConFoto.length === 0) {
      return NextResponse.json({
        ok: true,
        archivosEliminados: 0,
        prestamosActualizados: 0,
      });
    }

    // 4. Agrupar por foto_url para no borrar fotos compartidas por lotes aún activos
    const gruposPorFoto = new Map<string, Array<Record<string, unknown>>>();
    for (const fila of prestamosConFoto as Array<Record<string, unknown>>) {
      const url = typeof fila.foto_url === 'string' ? fila.foto_url.trim() : '';
      if (!url) continue;
      const lista = gruposPorFoto.get(url) ?? [];
      lista.push(fila);
      gruposPorFoto.set(url, lista);
    }

    const rutasABorrar: string[] = [];
    const idsAActualizar: string[] = [];

    for (const [url, filas] of gruposPorFoto.entries()) {
      const todasCerradasYViejas = filas.every((fila) => {
        const estado = String(fila.estado ?? '');
        if (!ESTADOS_CERRADOS.has(estado)) return false;

        const fechaRef = String(
          fila.fecha_devolucion ?? fila.updated_at ?? fila.fecha_creacion ?? ''
        );
        const timestamp = Date.parse(fechaRef);
        return !Number.isNaN(timestamp) && timestamp <= fechaLimite;
      });

      if (!todasCerradasYViejas) continue;

      const ruta = extraerRutaStorage(url);
      if (ruta) rutasABorrar.push(ruta);

      for (const fila of filas) {
        if (typeof fila.id === 'string') {
          idsAActualizar.push(fila.id);
        }
      }
    }

    if (idsAActualizar.length === 0) {
      return NextResponse.json({
        ok: true,
        archivosEliminados: 0,
        prestamosActualizados: 0,
      });
    }

    // 5. Eliminar archivos del bucket evidencias (en bloques de 100)
    if (rutasABorrar.length > 0) {
      for (let i = 0; i < rutasABorrar.length; i += 100) {
        const loteRutas = rutasABorrar.slice(i, i + 100);
        const { error: removeError } = await supabaseAdmin.storage
          .from(BUCKET)
          .remove(loteRutas);

        if (removeError) {
          return NextResponse.json(
            { error: `Error al borrar del bucket: ${removeError.message}` },
            { status: 500 }
          );
        }
      }
    }

    // 6. Limpiar foto_url en la tabla prestamos para evitar enlaces rotos
    const { error: updateError } = await supabaseAdmin
      .from('prestamos')
      .update({ foto_url: null })
      .in('id', idsAActualizar);

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    // 7. Dejar registro en auditoria_logs
    await supabaseAdmin.from('auditoria_logs').insert({
      admin_id: caller.id,
      accion: 'limpieza_fotos',
      nota: `Eliminadas ${rutasABorrar.length} foto(s) de ${idsAActualizar.length} préstamo(s) cerrados con más de ${dias} días.`,
    });

    return NextResponse.json({
      ok: true,
      archivosEliminados: rutasABorrar.length,
      prestamosActualizados: idsAActualizar.length,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Error interno del servidor.' },
      { status: 500 }
    );
  }
}