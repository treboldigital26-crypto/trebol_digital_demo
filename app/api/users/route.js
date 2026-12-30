import { NextResponse } from 'next/server';
import { getUsuariosFromDB, saveUsuarioToDB } from '@/lib/db';
import { requireAdminSession } from '@/lib/auth';

export async function GET(req) {
  const auth = requireAdminSession(req, 'manage_users');
  if (!auth.ok) return auth.response;

  try {
    const users = await getUsuariosFromDB();
    // Hide passwords from list response for security
    const sanitized = users.map(u => ({
      id: u.id,
      username: u.username,
      name: u.name,
      email: u.email,
      role: u.role,
      permissions: u.permissions,
      createdAt: u.createdAt
    }));
    return NextResponse.json(sanitized, {
      headers: { 'Cache-Control': 'no-store, max-age=0' }
    });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}

export async function POST(req) {
  const auth = requireAdminSession(req, 'manage_users');
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    if (!body || !body.username?.trim() || !body.name?.trim()) {
      return NextResponse.json({ ok: false, error: 'Nombre de usuario y nombre completo son requeridos' }, { status: 400 });
    }
    if (body.role === 'super_admin' && auth.user.role !== 'super_admin') {
      return NextResponse.json({ ok: false, error: 'Solo un Super Admin puede asignar el rol super_admin' }, { status: 403 });
    }
    const result = await saveUsuarioToDB(body);
    if (!result?.ok) {
      return NextResponse.json({ ok: false, error: result?.error || 'No se pudo guardar el usuario' }, { status: 500 });
    }
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}
