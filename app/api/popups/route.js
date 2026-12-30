import { NextResponse } from 'next/server';
import { getPopupsFromDB, savePopupsToDB } from '@/lib/db';
import { requireAdminSession } from '@/lib/auth';

export async function GET() {
  try {
    const popups = await getPopupsFromDB();
    return NextResponse.json(popups);
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}

export async function POST(req) {
  const auth = requireAdminSession(req, 'manage_popups');
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    if (!Array.isArray(body)) {
      return NextResponse.json({ ok: false, error: 'Payload debe ser un array' }, { status: 400 });
    }
    const result = await savePopupsToDB(body);
    if (!result?.ok) {
      return NextResponse.json({ ok: false, error: result?.error || 'No se pudieron guardar los popups' }, { status: 500 });
    }
    return NextResponse.json({ ok: true, count: body.length });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}
