import { NextResponse } from 'next/server';
import { getCitasFromDB, saveCitaToDB } from '@/lib/db';
import { requireAdminSession, validateOrigin } from '@/lib/auth';
import { sendLeadNotificationEmail } from '@/lib/notifications';

export async function GET(req) {
  const auth = requireAdminSession(req, 'manage_crm');
  if (!auth.ok) return auth.response;

  try {
    const citas = await getCitasFromDB();
    return NextResponse.json(citas, {
      headers: { 'Cache-Control': 'no-store, max-age=0' }
    });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}

export async function POST(req) {
  if (!validateOrigin(req)) {
    return NextResponse.json({ ok: false, error: 'Petición no autorizada' }, { status: 403 });
  }

  try {
    const body = await req.json();
    if (!body || !body.nombre?.trim() || !body.email?.trim()) {
      return NextResponse.json({ ok: false, error: 'Nombre y correo son requeridos' }, { status: 400 });
    }
    const result = await saveCitaToDB(body);
    if (!result?.ok) {
      return NextResponse.json({ ok: false, error: 'No se pudo guardar la cita' }, { status: 500 });
    }

    // Enviar notificación por correo al equipo (sin bloquear ni fallar el registro del cliente)
    let emailNotification = { skipped: true };
    if (!body.skipNotification) {
      try {
        emailNotification = await sendLeadNotificationEmail(body);
      } catch (notifyErr) {
        console.warn('[Citas Email Notification Error]:', notifyErr.message);
      }
    }

    return NextResponse.json({ ...result, emailNotified: Boolean(emailNotification?.ok) });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}
