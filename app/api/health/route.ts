import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function GET() {
  const { error } = await supabase
    .from('inventario_carpeta')
    .select('id', { count: 'exact', head: true });

  if (error) {
    return NextResponse.json({ status: 'error', message: error.message }, { status: 500 });
  }

  return NextResponse.json({ status: 'ok', timestamp: new Date().toISOString() });
}