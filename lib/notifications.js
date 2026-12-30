function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getRecipients() {
  const raw =
    process.env.NOTIFY_EMAIL ||
    process.env.ADMIN_EMAIL ||
    'contacto@treboldigital.com.mx';
  return raw
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean);
}

function buildLeadEmailHtml(lead) {
  const nombre = escapeHtml(lead.nombre || 'Sin nombre');
  const email = escapeHtml(lead.email || 'No proporcionado');
  const telefono = escapeHtml(lead.telefono || 'No proporcionado');
  const empresa = escapeHtml(lead.empresa || 'No especificada');
  const fecha = escapeHtml(lead.fecha || 'Por definir');
  const hora = escapeHtml(lead.hora || 'Por definir');
  const host = escapeHtml(lead.hostNombre || lead.host_nombre || 'Equipo Trébol');
  const mensaje = escapeHtml(lead.mensaje || 'Sin mensaje adicional');
  const notas = escapeHtml(lead.notas || '');
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://treboldigital.com.mx').replace(/\/$/, '');
  const cleanPhone = String(lead.telefono || '').replace(/[^0-9]/g, '');
  const whatsappHref = cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(`Hola ${lead.nombre || ''}, te contacto de Trébol Digital sobre tu registro.`)}`
    : '';

  return `
<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px;background:#f5f5f0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1a1c1a;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e5e5e5;border-radius:16px;overflow:hidden;">
    <div style="background:#1a1c1a;padding:24px 28px;color:#ffffff;">
      <p style="margin:0 0 6px 0;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#8dc63f;font-weight:700;">
        Trébol Digital · Nuevo Registro CRM
      </p>
      <h1 style="margin:0;font-size:22px;line-height:1.25;">Nuevo cliente registrado: ${nombre}</h1>
    </div>

    <div style="padding:24px 28px;">
      <table style="width:100%;border-collapse:collapse;font-size:14px;">
        <tr><td style="padding:8px 0;color:#666;width:140px;"><strong>Nombre:</strong></td><td style="padding:8px 0;">${nombre}</td></tr>
        <tr><td style="padding:8px 0;color:#666;"><strong>Empresa:</strong></td><td style="padding:8px 0;">${empresa}</td></tr>
        <tr><td style="padding:8px 0;color:#666;"><strong>Correo:</strong></td><td style="padding:8px 0;"><a href="mailto:${email}" style="color:#5c9e43;">${email}</a></td></tr>
        <tr><td style="padding:8px 0;color:#666;"><strong>Teléfono:</strong></td><td style="padding:8px 0;">${telefono}</td></tr>
        <tr><td style="padding:8px 0;color:#666;"><strong>Fecha / Hora:</strong></td><td style="padding:8px 0;">${fecha} · ${hora}</td></tr>
        <tr><td style="padding:8px 0;color:#666;"><strong>Anfitrión:</strong></td><td style="padding:8px 0;">${host}</td></tr>
      </table>

      <div style="margin-top:18px;padding:16px;background:#f8faf6;border-left:4px solid #5c9e43;border-radius:8px;">
        <p style="margin:0 0 6px 0;font-size:12px;text-transform:uppercase;color:#5c9e43;font-weight:700;">Mensaje del prospecto</p>
        <p style="margin:0;font-size:14px;line-height:1.5;white-space:pre-line;">${mensaje}</p>
      </div>

      ${notas ? `<p style="margin-top:14px;font-size:12px;color:#666;"><strong>Origen / Notas:</strong> ${notas}</p>` : ''}

      <div style="margin-top:24px;display:flex;gap:10px;flex-wrap:wrap;">
        <a href="${siteUrl}/admin" style="display:inline-block;padding:12px 20px;background:#5c9e43;color:#ffffff;text-decoration:none;border-radius:10px;font-weight:700;font-size:13px;">
          Ver en Panel Admin
        </a>
        ${whatsappHref ? `<a href="${whatsappHref}" style="display:inline-block;padding:12px 20px;background:#1a1c1a;color:#ffffff;text-decoration:none;border-radius:10px;font-weight:700;font-size:13px;">Contactar por WhatsApp</a>` : ''}
      </div>
    </div>

    <div style="padding:14px 28px;background:#fafafa;border-top:1px solid #eeeeee;font-size:11px;color:#888;">
      Notificación automática generada por Trébol Digital Web CRM.
    </div>
  </div>
</body>
</html>`.trim();
}

export async function sendLeadNotificationEmail(lead) {
  const recipients = getRecipients();
  if (recipients.length === 0) {
    return { ok: false, skipped: true, reason: 'No hay correo destino configurado (NOTIFY_EMAIL)' };
  }

  const subject = `Nuevo cliente registrado: ${lead.nombre || 'Prospecto'} (${lead.empresa || lead.email || 'Web'})`;
  const html = buildLeadEmailHtml(lead);
  const from = process.env.EMAIL_FROM || 'Trébol Digital CRM <onboarding@resend.dev>';
  const replyTo = lead.email && lead.email.includes('@') ? lead.email : undefined;

  // 1. Proveedor principal: Resend API (https://resend.com - gratis hasta 3,000 correos/mes)
  if (process.env.RESEND_API_KEY) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from,
          to: recipients,
          subject,
          html,
          ...(replyTo ? { reply_to: replyTo } : {})
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        console.error('[Resend Notification Error]:', data);
        return { ok: false, provider: 'resend', error: data.message || `HTTP ${res.status}` };
      }
      return { ok: true, provider: 'resend', id: data.id, to: recipients };
    } catch (err) {
      console.error('[Resend Notification Exception]:', err.message);
      return { ok: false, provider: 'resend', error: err.message };
    }
  }

  // 2. Proveedor alternativo: Brevo API (https://brevo.com - gratis hasta 300 correos/día)
  if (process.env.BREVO_API_KEY) {
    try {
      const senderEmail = process.env.EMAIL_FROM_ADDRESS || recipients[0];
      const senderName = process.env.EMAIL_FROM_NAME || 'Trébol Digital CRM';
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': process.env.BREVO_API_KEY,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          sender: { name: senderName, email: senderEmail },
          to: recipients.map((email) => ({ email })),
          subject,
          htmlContent: html,
          ...(replyTo ? { replyTo: { email: replyTo, name: lead.nombre || '' } } : {})
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        console.error('[Brevo Notification Error]:', data);
        return { ok: false, provider: 'brevo', error: data.message || `HTTP ${res.status}` };
      }
      return { ok: true, provider: 'brevo', id: data.messageId, to: recipients };
    } catch (err) {
      console.error('[Brevo Notification Exception]:', err.message);
      return { ok: false, provider: 'brevo', error: err.message };
    }
  }

  console.warn('[Lead Notification] Configura RESEND_API_KEY o BREVO_API_KEY en .env para enviar correos automáticos a:', recipients.join(', '));
  return {
    ok: false,
    skipped: true,
    reason: 'Falta configurar RESEND_API_KEY o BREVO_API_KEY en las variables de entorno.'
  };
}
