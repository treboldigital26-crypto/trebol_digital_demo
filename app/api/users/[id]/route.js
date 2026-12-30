import { NextResponse } from 'next/server';
import { deleteUsuarioFromDB } from '@/lib/db';
import { requireAdminSession } from '@/lib/auth';

export async function DELETE(req, { params }) {
  const auth = requireAdminSession(req, 'manage_users');
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    if (!id || id === 'usr_superadmin' || id === 'admin') {
      return NextResponse.json({ ok: false, error: 'El usuario principal no puede eliminarse' }, { status: 400 });
    }
    if (id === auth.user.id || id === auth.user.username) {
      return NextResponse.json({ ok: false, error: 'No puedes eliminar tu propia cuenta activa' }, { status: 400 });
    }
    const result = await deleteUsuarioFromDB(id);
    if (!result?.ok) {
      return NextResponse.json({ ok: false, error: result?.error || 'No se pudo eliminar el usuario' }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}
