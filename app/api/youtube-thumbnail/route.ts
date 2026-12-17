import { serverSupabase } from "@/lib/supabase/server";
import { youtubeVideoId } from "@/lib/letter/youtube";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const link = body && typeof body === "object" && "link" in body ? body.link : null;
  const id = typeof link === "string" && link.length <= 2048 ? youtubeVideoId(link) : null;
  if (!id) return Response.json({ error: "유효한 유튜브 영상 링크를 넣어 주세요." }, { status: 400 });

  const db = await serverSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return Response.json({ error: "로그인한 뒤 영상을 추가해 주세요." }, { status: 401 });

  try {
    const signal = AbortSignal.timeout(8000);
    const metadataUrl = new URL("https://www.youtube.com/oembed");
    metadataUrl.searchParams.set("url", `https://www.youtube.com/watch?v=${id}`);
    metadataUrl.searchParams.set("format", "json");
    const metadata = await fetch(metadataUrl, { signal, redirect: "error", cache: "no-store" });
    if (!metadata.ok) {
      return Response.json({ error: "영상 제목을 가져오지 못했어요. 공개 또는 일부 공개 영상인지 확인해 주세요." }, { status: 404 });
    }
    const { title } = await metadata.json();
    if (typeof title !== "string" || !title.trim()) {
      return Response.json({ error: "유튜브 영상 제목을 확인하지 못했어요." }, { status: 502 });
    }
    for (const file of ["maxresdefault.jpg", "hqdefault.jpg"]) {
      const thumbnail = await fetch(`https://i.ytimg.com/vi/${id}/${file}`, {
        signal, redirect: "error", cache: "no-store",
      });
      if (thumbnail.ok && thumbnail.headers.get("content-type")?.startsWith("image/jpeg")) {
        return new Response(await thumbnail.arrayBuffer(), {
          headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store", "X-Video-Title": encodeURIComponent(title.slice(0, 300)) },
        });
      }
      await thumbnail.body?.cancel();
    }
  } catch {
    return Response.json({ error: "유튜브에 연결하지 못했어요. 잠시 후 다시 시도해 주세요." }, { status: 502 });
  }
  return Response.json({ error: "썸네일을 찾지 못했어요. 볼 수 있는 영상의 링크인지 확인해 주세요." }, { status: 404 });
}
