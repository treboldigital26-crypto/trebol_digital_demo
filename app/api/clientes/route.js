import { NextResponse } from 'next/server';
import { getClientesFromDB, saveClientesToDB } from '@/lib/db';
import { requireAdminSession } from '@/lib/auth';

export async function GET() {
  try {
    const clientesConfig = await getClientesFromDB();
    return NextResponse.json(clientesConfig);
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}

export async function POST(req) {
  const auth = requireAdminSession(req, ['edit_casos', 'edit_landings']);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ ok: false, error: 'Payload debe ser un objeto' }, { status: 400 });
    }
    const result = await saveClientesToDB(body);
    if (!result?.ok) {
      return NextResponse.json({ ok: false, error: result?.error || 'No se pudo guardar la configuración' }, { status: 500 });
    }
    return NextResponse.json({ ok: true, data: result });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}
