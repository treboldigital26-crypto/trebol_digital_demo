import { NextResponse } from 'next/server';
import { deleteTallerFromDB } from '@/lib/db';
import { requireAdminSession } from '@/lib/auth';

export async function DELETE(req, { params }) {
  const auth = requireAdminSession(req, ['edit_blogs', 'edit_landings']);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    const ok = await deleteTallerFromDB(id);
    if (!ok) {
      return NextResponse.json({ ok: false, error: 'No se pudo eliminar el taller' }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}
