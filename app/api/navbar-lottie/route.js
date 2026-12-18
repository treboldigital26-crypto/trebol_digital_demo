import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getNavbarLottieFromDB, saveNavbarLottieToDB } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const config = await getNavbarLottieFromDB();
    return NextResponse.json(config);
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const body = await req.json();
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ ok: false, error: 'Payload debe ser un objeto' }, { status: 400 });
    }
    const result = await saveNavbarLottieToDB(body);
    if (!result?.ok) {
      return NextResponse.json(
        { ok: false, error: result?.error || 'Error al guardar animaciones del navbar' },
        { status: 500 }
      );
    }
    try {
      revalidatePath('/', 'layout');
    } catch (revalErr) {
      console.warn('[Navbar Lottie Revalidate Warning]:', revalErr.message);
    }
    return NextResponse.json({
      ok: true,
      config: result.config,
      source: result.source,
      warning: result.warning
    });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}
