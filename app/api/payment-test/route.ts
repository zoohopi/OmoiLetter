import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { priceBook } from "@/lib/account/payment-pricing";
import { serverSupabase } from "@/lib/supabase/server";

const selection = z.object({ bookId: z.union([z.uuid(), z.literal("local-sample")]), binding: z.enum(["hardcover", "softcover"]) });
const pending = z.object({ userId: z.string(), amount: z.number().int().positive() });
const headers = { "Cache-Control": "private, no-store" };

function sign(secret: string, orderId: string, payload: string) {
  return createHmac("sha256", secret).update(orderId + "." + payload).digest("hex");
}

function canReview(userId: string) {
  return process.env.NODE_ENV === "development" || userId === "50f11aaa-1524-4dcb-a2d7-eb2bc938a4c6";
}

function keys() {
  const client = process.env.TOSS_TEST_CLIENT_KEY;
  const secret = process.env.TOSS_TEST_SECRET_KEY;
  if (!client || !secret) return null;
  const widget = client.startsWith("test_gck_") && secret.startsWith("test_gsk_");
  const card = client.startsWith("test_ck_") && secret.startsWith("test_sk_");
  return widget || card ? { client, secret, widget } : null;
}

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json({ error: "허용되지 않은 요청이에요." }, { status: 403, headers });
  }
  const db = await serverSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401, headers });
  if (!canReview(user.id)) return NextResponse.json({ error: "심사용 계정으로 로그인해 주세요." }, { status: 403, headers });
  const config = keys();
  if (!config) return NextResponse.json({ error: "토스 테스트 키를 설정해 주세요." }, { status: 503, headers });
  const input = selection.safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "편지책과 제본 방식을 확인해 주세요." }, { status: 400, headers });

  let photoPages: { photoId: string }[];
  if (input.data.bookId === "local-sample" && process.env.NODE_ENV === "development") {
    photoPages = Array.from({ length: 31 }, () => ({ photoId: "sample" }));
  } else {
    if (input.data.bookId === "local-sample") return NextResponse.json({ error: "편지책을 선택해 주세요." }, { status: 404, headers });
    const { data: book, error } = await db.from("books").select("draft").eq("id", input.data.bookId)
      .eq("user_id", user.id).eq("status", "submitted").maybeSingle();
    if (error) return NextResponse.json({ error: "편지책을 불러오지 못했어요." }, { status: 502, headers });
    if (!book) return NextResponse.json({ error: "보관함에 저장된 완성 편지책을 선택해 주세요." }, { status: 404, headers });

    const pages = z.array(z.object({ photoId: z.string() })).safeParse(book.draft.bookPhotos ?? []);
    if (!pages.success || !pages.data.some(page => page.photoId)) {
      return NextResponse.json({ error: "사진이 있는 완성 편지책을 선택해 주세요." }, { status: 422, headers });
    }
    photoPages = pages.data;
  }
  const price = priceBook(input.data.binding, photoPages);
  const orderId = randomUUID();
  const customerKey = createHmac("sha256", config.secret).update("review-customer:" + user.id).digest("hex");
  const response = NextResponse.json({ ...price, orderId, customerKey, clientKey: config.client, widget: config.widget }, { headers });
  const payload = Buffer.from(JSON.stringify({ userId: user.id, amount: price.total })).toString("base64url");
  response.cookies.set("omoi-test-" + orderId, payload + "." + sign(config.secret, orderId, payload), {
    httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:", path: "/api/payment-test", maxAge: 600,
  });
  return response;
}

export async function GET(request: NextRequest) {
  const result = (status: string) => NextResponse.redirect(new URL("/payment-test?result=" + status, request.url), { headers });
  const config = keys();
  const query = request.nextUrl.searchParams;
  const orderId = z.uuid().safeParse(query.get("orderId"));
  const paymentKey = query.get("paymentKey");
  if (!config || !orderId.success || !paymentKey || paymentKey.length > 200) return result("invalid");

  const cookieName = "omoi-test-" + orderId.data;
  const raw = request.cookies.get(cookieName)?.value;
  const [payload, signature] = raw?.split(".") ?? [];
  if (!payload || !signature || !/^[a-f0-9]{64}$/.test(signature)) return result("invalid");
  const expected = sign(config.secret, orderId.data, payload);
  if (!timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(expected, "hex"))) return result("invalid");
  let quote;
  try { quote = pending.parse(JSON.parse(Buffer.from(payload, "base64url").toString())); } catch { return result("invalid"); }
  if (String(quote.amount) !== query.get("amount")) return result("invalid");

  const db = await serverSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user || user.id !== quote.userId || !canReview(user.id)) return result("invalid");

  const authorization = "Basic " + Buffer.from(config.secret + ":").toString("base64");
  const fetchPayment = async (verifyOnly: boolean) => {
    const endpoint = verifyOnly ? "/v1/payments/" + encodeURIComponent(paymentKey) : "/v1/payments/confirm";
    return fetch("https://api.tosspayments.com" + endpoint, {
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
      headers: { Authorization: authorization, "Content-Type": "application/json", "Idempotency-Key": orderId.data },
      ...(verifyOnly ? {} : { method: "POST", body: JSON.stringify({ paymentKey, orderId: orderId.data, amount: quote.amount }) }),
    });
  };
  try {
    let response = await fetchPayment(false);
    if (!response.ok) response = await fetchPayment(true);
    if (!response.ok) return result("failed");
    const confirmed = await response.json();
    if (confirmed.status !== "DONE" || confirmed.orderId !== orderId.data || confirmed.paymentKey !== paymentKey || confirmed.totalAmount !== quote.amount) {
      return result("failed");
    }
  } catch { return result("failed"); }
  const response = result("success");
  response.cookies.set(cookieName, "", { path: "/api/payment-test", maxAge: 0 });
  return response;
}
