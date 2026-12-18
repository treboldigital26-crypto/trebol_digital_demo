import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getBlogsFromDB, saveBlogsToDB } from '@/lib/db';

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
  try {
    const body = await req.json();
    if (!Array.isArray(body)) {
      return NextResponse.json({ error: 'Payload debe ser un array' }, { status: 400 });
    }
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
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}
