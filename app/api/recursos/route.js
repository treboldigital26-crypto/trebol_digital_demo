import { NextResponse } from 'next/server';
import { getRecursosFromDB, saveRecursoToDB } from '@/lib/db';
import { requireAdminSession } from '@/lib/auth';

export async function GET() {
  try {
    const recursos = await getRecursosFromDB();
    return NextResponse.json(recursos);
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}

export async function POST(req) {
  const auth = requireAdminSession(req, ['edit_blogs', 'edit_landings']);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const result = await saveRecursoToDB(body);
    if (!result?.ok) {
      return NextResponse.json({ ok: false, error: result?.error || 'No se pudo guardar el recurso' }, { status: 500 });
    }
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}
