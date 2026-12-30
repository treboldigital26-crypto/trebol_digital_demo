import { NextResponse } from 'next/server';
import { getLandingsFromDB, saveLandingsToDB } from '@/lib/db';
import { requireAdminSession } from '@/lib/auth';

export async function GET() {
  const landings = await getLandingsFromDB();
  return NextResponse.json(landings);
}

export async function POST(req) {
  const auth = requireAdminSession(req, 'edit_landings');
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    if (!Array.isArray(body)) {
      return NextResponse.json({ ok: false, error: 'Payload debe ser un array' }, { status: 400 });
    }
    const saved = await saveLandingsToDB(body);
    if (!saved) {
      return NextResponse.json({ ok: false, error: 'No se pudo guardar en la base de datos' }, { status: 500 });
    }
    return NextResponse.json({ ok: true, count: body.length });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}
