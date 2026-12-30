import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getBlogsFromDB, saveBlogsToDB } from '@/lib/db';
import { requireAdminSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const blogs = await getBlogsFromDB();
    return NextResponse.json(blogs);
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function POST(req) {
  const auth = requireAdminSession(req, 'edit_blogs');
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    if (!Array.isArray(body)) {
      return NextResponse.json({ ok: false, error: 'Payload debe ser un array' }, { status: 400 });
    }
    const saved = await saveBlogsToDB(body);
    if (!saved) {
      return NextResponse.json({ ok: false, error: 'No se pudo guardar en la base de datos' }, { status: 500 });
    }
<<<<<<< HEAD
    const result = await saveBlogsToDB(body);
    if (!result?.ok) {
      return NextResponse.json(
        { ok: false, error: result?.error || 'Error al guardar artículos' },
        { status: 500 }
      );
    }
    try {
      revalidatePath('/insights/blog');
      revalidatePath('/insights/blog/[slug]', 'page');
    } catch (revalErr) {
      console.warn('[Blogs Revalidate Warning]:', revalErr.message);
    }
    return NextResponse.json({
      ok: true,
      count: result.count,
      blogs: result.blogs,
      source: result.source,
      warning: result.warning
    });
=======
    return NextResponse.json({ ok: true, count: body.length });
>>>>>>> 863135e (fix: seguridad RBAC, persistencia admin y limpieza de citas)
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}
