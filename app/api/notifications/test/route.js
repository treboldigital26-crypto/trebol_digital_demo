import { NextResponse } from 'next/server';
import { requireAdminSession } from '@/lib/auth';
import { sendLeadNotificationEmail } from '@/lib/notifications';

export async function POST(req) {
  const auth = requireAdminSession(req, 'manage_crm');
  if (!auth.ok) return auth.response;

  try {
    const result = await sendLeadNotificationEmail({
      nombre: 'Prueba de Notificación',
      email: auth.user.email || 'contacto@treboldigital.com.mx',
      telefono: '+52 55 0000 0000',
      empresa: 'Trébol Digital (Test)',
      hostNombre: auth.user.name || 'Admin',
      fecha: new Date().toLocaleDateString('es-MX'),
      hora: new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }),
      mensaje: 'Este es un correo de prueba enviado desde el Panel de Administración para verificar las alertas de nuevos clientes.',
      notas: 'Prueba manual desde /admin'
    });

    if (!result.ok) {
      return NextResponse.json(result, { status: result.skipped ? 400 : 500 });
    }
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}
