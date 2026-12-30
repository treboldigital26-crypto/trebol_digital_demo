import { NextResponse } from 'next/server';
import { updateCitaStatusInDB, deleteCitaFromDB } from '@/lib/db';
import { requireAdminSession } from '@/lib/auth';

export async function PATCH(req, { params }) {
  const auth = requireAdminSession(req, 'manage_crm');
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    const body = await req.json();
    const ok = await updateCitaStatusInDB(id, body);
    if (!ok) {
      return NextResponse.json({ ok: false, error: 'No se pudo actualizar la cita' }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}

export async function DELETE(req, { params }) {
  const auth = requireAdminSession(req, 'manage_crm');
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    const ok = await deleteCitaFromDB(id);
    if (!ok) {
      return NextResponse.json({ ok: false, error: 'No se pudo eliminar la cita' }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}
