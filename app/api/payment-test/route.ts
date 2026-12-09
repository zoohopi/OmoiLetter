import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { REVIEW_USER_ID } from "@/lib/account/review";
import { reviewOrderWriter } from "@/lib/account/review-order-server";
import { pricePhotoPages } from "@/lib/account/payment-pricing";
import { serverSupabase } from "@/lib/supabase/server";

const selection = z.object({ bookId: z.union([z.uuid(), z.literal("local-sample")]), binding: z.enum(["hardcover", "softcover"]), addressId: z.uuid().optional() });
const pending = z.object({ sample: z.literal(true), userId: z.string(), amount: z.number().int().positive() });
const headers = { "Cache-Control": "private, no-store" };

function sign(secret: string, orderId: string, payload: string) {
  return createHmac("sha256", secret).update(orderId + "." + payload).digest("hex");
}

function canReview(userId: string) {
  return process.env.NODE_ENV === "development" || userId === REVIEW_USER_ID;
}

function keys() {
  const client = process.env.TOSS_TEST_CLIENT_KEY?.trim();
  const secret = process.env.TOSS_TEST_SECRET_KEY?.trim();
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

  const { bookId, binding, addressId } = input.data;
  const sample = bookId === "local-sample" && process.env.NODE_ENV === "development";
  let orderId: string = randomUUID();
  let price = pricePhotoPages(binding, 31);
  if (!sample) {
    if (user.id !== REVIEW_USER_ID || bookId === "local-sample") return NextResponse.json({ error: "심사용 계정의 완성 편지책을 선택해 주세요." }, { status: 403, headers });
    if (!addressId) return NextResponse.json({ error: "배송지를 선택해 주세요." }, { status: 400, headers });
    if (!reviewOrderWriter()) return NextResponse.json({ error: "주문 승인 저장 설정이 준비되지 않았어요." }, { status: 503, headers });
    const { data, error } = await db.rpc("prepare_review_checkout", { p_book_id: bookId, p_address_id: addressId, p_binding: binding });
    if (error) return NextResponse.json({ error: error.code === "22023" ? "이미 접수한 책인지 확인해 주세요. 결제 대기 중이면 페이지를 새로 열어 기존 배송지와 제본으로 이어갈 수 있어요. 새 주문은 완성된 원고와 배송지가 필요해요." : "주문 정보를 준비하지 못했어요." }, { status: error.code === "22023" ? 409 : 503, headers });
    const prepared = z.object({ orderId: z.uuid(), amount: z.number().int().positive(), photoPages: z.number().int().nonnegative() }).safeParse(data);
    if (!prepared.success) return NextResponse.json({ error: "주문 정보를 확인하지 못했어요." }, { status: 502, headers });
    orderId = prepared.data.orderId;
    price = pricePhotoPages(binding, prepared.data.photoPages);
    if (price.total !== prepared.data.amount) return NextResponse.json({ error: "저장된 주문 금액을 확인해 주세요." }, { status: 409, headers });
  }
  const customerKey = createHmac("sha256", config.secret).update("review-customer:" + user.id).digest("hex");
  const response = NextResponse.json({ ...price, orderId, customerKey, clientKey: config.client, widget: config.widget }, { headers });
  if (!sample) return response;
  const payload = Buffer.from(JSON.stringify({ sample: true, userId: user.id, amount: price.total })).toString("base64url");
  response.cookies.set("omoi-test-" + orderId, payload + "." + sign(config.secret, orderId, payload), {
    httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:", path: "/api/payment-test", maxAge: 600,
  });
  return response;
}

function retryConfirmation() {
  return new NextResponse("결제 결과를 저장하고 있어요. 새 결제를 시작하지 말고 이 페이지를 새로고침해 주세요.", {
    status: 503, headers: { ...headers, "Content-Type": "text/plain; charset=utf-8", "Referrer-Policy": "no-referrer" },
  });
}

export async function GET(request: NextRequest) {
  const config = keys();
  const query = request.nextUrl.searchParams;
  const orderId = z.uuid().safeParse(query.get("orderId"));
  const result = (status: string) => {
    const url = new URL("/payment-test", request.url);
    url.searchParams.set("result", status);
    if (status === "ordered" && orderId.success) url.searchParams.set("orderId", orderId.data);
    if (status === "success") url.searchParams.set("bookId", "local-sample");
    return NextResponse.redirect(url, { headers });
  };
  const paymentKey = query.get("paymentKey");
  if (!config || !orderId.success || !paymentKey || paymentKey.length > 200) return result("invalid");

  const cookieName = "omoi-test-" + orderId.data;
  const db = await serverSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user || !canReview(user.id)) return result("invalid");

  let amount: number;
  const raw = process.env.NODE_ENV === "development" && request.cookies.get(cookieName)?.value;
  if (raw) {
    const [payload, signature] = raw.split(".");
    if (!payload || !signature || !/^[a-f0-9]{64}$/.test(signature)) return result("invalid");
    const expected = sign(config.secret, orderId.data, payload);
    if (!timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(expected, "hex"))) return result("invalid");
    try {
      const quote = pending.parse(JSON.parse(Buffer.from(payload, "base64url").toString()));
      if (quote.userId !== user.id) return result("invalid");
      amount = quote.amount;
    } catch { return result("invalid"); }
  } else {
    if (user.id !== REVIEW_USER_ID || !reviewOrderWriter()) return result("invalid");
    const { data: order, error } = await db.from("orders").select("payment_amount,status,toss_payment_key")
      .eq("id", orderId.data).eq("user_id", user.id).eq("payment_mode", "toss_test").maybeSingle();
    if (error) return retryConfirmation();
    if (!order || String(order.payment_amount) !== query.get("amount")) return result("invalid");
    if (order.toss_payment_key === paymentKey) return result("ordered");
    if (order.status !== "awaiting_payment" || order.toss_payment_key) return result("invalid");
    amount = order.payment_amount;
  }
  if (String(amount) !== query.get("amount")) return result("invalid");

  const authorization = "Basic " + Buffer.from(config.secret + ":").toString("base64");
  const fetchPayment = async (verifyOnly: boolean) => {
    const endpoint = verifyOnly ? "/v1/payments/" + encodeURIComponent(paymentKey) : "/v1/payments/confirm";
    return fetch("https://api.tosspayments.com" + endpoint, {
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
      headers: { Authorization: authorization, "Content-Type": "application/json", "Idempotency-Key": orderId.data },
      ...(verifyOnly ? {} : { method: "POST", body: JSON.stringify({ paymentKey, orderId: orderId.data, amount }) }),
    });
  };
  try {
    let response = await fetchPayment(false);
    if (!response.ok) response = await fetchPayment(true);
    if (!response.ok) return response.status >= 500 ? retryConfirmation() : result("failed");
    const confirmed = await response.json();
    if (confirmed.status !== "DONE" || confirmed.orderId !== orderId.data || confirmed.paymentKey !== paymentKey || confirmed.totalAmount !== amount) {
      return result("failed");
    }
    if (!raw) {
      const writer = reviewOrderWriter()!;
      const { data, error } = await writer.rpc("record_toss_order_payment", {
        p_order_id: orderId.data, p_user_id: user.id, p_amount: amount, p_payment_key: paymentKey,
      });
      if (error || data !== true) return retryConfirmation();
      return result("ordered");
    }
  } catch { return retryConfirmation(); }
  const response = result("success");
  response.cookies.set(cookieName, "", { path: "/api/payment-test", maxAge: 0 });
  return response;
}
