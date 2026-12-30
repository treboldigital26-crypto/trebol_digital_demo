import { NextResponse } from 'next/server';
import { getTarjetaBySlugFromDB, deleteTarjetaFromDB } from '@/lib/db';
import { requireAdminSession } from '@/lib/auth';

export async function GET(req, { params }) {
  try {
    const { slug } = await params;
    const tarjeta = await getTarjetaBySlugFromDB(slug);
    if (!tarjeta) {
      return NextResponse.json({ ok: false, error: 'Tarjeta no encontrada' }, { status: 404 });
    }
    return NextResponse.json(tarjeta);
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}

export async function DELETE(req, { params }) {
  const auth = requireAdminSession(req, 'edit_tarjetas');
  if (!auth.ok) return auth.response;

  try {
    const { slug } = await params;
    const ok = await deleteTarjetaFromDB(slug);
    if (!ok) {
      return NextResponse.json({ ok: false, error: 'No se pudo eliminar la tarjeta' }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}
