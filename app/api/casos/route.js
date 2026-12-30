import { NextResponse } from 'next/server';
import { getCasosFromDB, saveCasosToDB } from '@/lib/db';
import { requireAdminSession } from '@/lib/auth';

export async function GET() {
  const casos = await getCasosFromDB();
  return NextResponse.json(casos);
}

export async function POST(req) {
  const auth = requireAdminSession(req, 'edit_casos');
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    if (!Array.isArray(body)) {
      return NextResponse.json({ ok: false, error: 'Payload debe ser un array' }, { status: 400 });
    }
    const saved = await saveCasosToDB(body);
    if (!saved) {
      return NextResponse.json({ ok: false, error: 'No se pudo guardar en la base de datos' }, { status: 500 });
    }
    return NextResponse.json({ ok: true, count: body.length });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}
