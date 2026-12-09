import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { serverSupabase } from "@/lib/supabase/server";
import { REVIEW_USER_ID } from "@/lib/account/review";
import CheckoutTest from "./CheckoutTest";

type Query = { bookId?: string; addressId?: string; result?: string; orderId?: string };

async function PaymentTestContent({ searchParams }: { searchParams: Promise<Query> }) {
  const { bookId, addressId, result, orderId } = await searchParams;
  const db = await serverSupabase();
  const { data: { user } } = await db.auth.getUser();
  const sample = process.env.NODE_ENV === "development" && bookId === "local-sample";
  if (!sample && user?.id !== REVIEW_USER_ID) redirect(user ? "/account" : "/review-login");
  const selectedBook = sample ? "local-sample" : bookId || (user && (await db.from("books").select("id")
    .eq("user_id", user.id).eq("status", "submitted").order("updated_at", { ascending: false }).limit(1).maybeSingle()).data?.id);
  const orderQuery = user && !sample ? db.from("orders")
    .select("book_id,status,order_number,payment_binding,checkout_address_id,shipping_address,payment_mode,paid_at,production_ordered_at,payment_amount").eq("user_id", user.id) : null;
  const lookup = orderQuery && (orderId || selectedBook)
    ? await (orderId ? orderQuery.eq("id", orderId) : orderQuery.eq("book_id", selectedBook)).maybeSingle() : null;
  const existing = lookup?.data;
  const pending = existing?.payment_mode === "toss_test" && existing.status === "awaiting_payment";
  const ordered = existing?.payment_mode === "toss_test" && Boolean(existing.paid_at);
  const legacyReview = existing?.status === "requested" && !existing.production_ordered_at && !existing.payment_mode && existing.payment_amount == null;
  const shippingId = pending ? existing.checkout_address_id : addressId;
  const address = pending ? existing.shipping_address : user && shippingId
    ? (await db.from("addresses").select("recipient_name,postal_code,address1,address2").eq("id", shippingId).eq("user_id", user.id).maybeSingle()).data : null;
  if (!lookup?.error && !sample && selectedBook && (!existing || legacyReview) && !result && !address) redirect("/account?orderBook=" + encodeURIComponent(selectedBook));
  return <main className="account-shell"><div className="account-container" style={{ maxWidth: 680 }}>
    <h1>토스페이먼츠 테스트 결제</h1>
    <p className="account-notice">{sample ? "개발용 결제 샘플입니다." : "카드에 실제 금액이 청구되지 않아요. 승인이 완료되면 이 원고와 배송지가 관리자에게 전달되어 실제 제작을 요청할 수 있어요."}</p>
    {ordered ? <p className="account-notice" role="status">테스트 결제 승인 · 제작 요청 접수 완료<br />주문번호 {existing.order_number}</p>
      : lookup?.error ? <p className="account-error" role="alert">주문 정보를 불러오지 못했어요. 잠시 후 다시 열어 주세요.</p>
      : existing && !pending && !legacyReview ? <p>이미 접수된 책이에요. 보관함의 주문·배송에서 확인해 주세요.</p>
      : result ? <p role="status">{sample && result === "success" ? "샘플 테스트 결제가 승인됐어요." : result === "cancelled" ? "결제를 완료하지 않았어요. 제작 요청은 접수되지 않았습니다." : "승인된 주문을 확인하지 못했어요. 보관함에서 주문 상태를 확인해 주세요."}</p>
      : selectedBook && (sample || address) ? <>
        {legacyReview && <p>기존 무료 테스트 주문번호를 그대로 사용합니다. 이 주문 정보를 확정하면 결제 승인까지 발주가 대기됩니다.</p>}
        {address && <p>받는 분 {address.recipient_name} · ({address.postal_code}) {address.address1} {address.address2}</p>}
        <CheckoutTest bookId={selectedBook} addressId={shippingId} initialBinding={pending ? existing.payment_binding : "hardcover"} resumed={pending} />
      </> : <p>보관함에서 주문할 완성 편지책을 선택해 주세요.</p>}
    <p><Link className="account-button account-button--outline" href="/account">보관함으로 돌아가기</Link></p>
  </div></main>;
}

export default function PaymentTestPage(props: Parameters<typeof PaymentTestContent>[0]) {
  return <Suspense fallback={<main className="account-shell">결제 화면을 불러오는 중이에요.</main>}>
    <PaymentTestContent {...props} />
  </Suspense>;
}
