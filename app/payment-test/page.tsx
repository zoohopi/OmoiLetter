import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { serverSupabase } from "@/lib/supabase/server";
import CheckoutTest from "./CheckoutTest";

async function PaymentTestContent({ searchParams }: {
  searchParams: Promise<{ bookId?: string; result?: string }>;
}) {
  const { bookId, result } = await searchParams;
  const db = await serverSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (process.env.NODE_ENV !== "development" && user?.id !== "50f11aaa-1524-4dcb-a2d7-eb2bc938a4c6") {
    redirect(user ? "/account" : "/review-login");
  }
  const previewBook = bookId ?? (process.env.NODE_ENV === "development" ? undefined :
    (await db.from("books").select("id").eq("user_id", user!.id).eq("status", "submitted")
      .order("updated_at", { ascending: false }).limit(1).maybeSingle()).data?.id);
  return <main className="account-shell"><div className="account-container">
    <h1>토스페이먼츠 테스트 결제</h1>
    <p>테스트 모드에서는 실제 청구와 제작 주문이 발생하지 않아요.</p>
    {result === "success" && <p role="status">토스 테스트 결제가 승인됐어요.</p>}
    {result === "cancelled" && <p role="status">결제창을 닫았거나 인증을 완료하지 못했어요.</p>}
    {(result === "failed" || result === "invalid") && <p role="alert">승인을 확인하지 못했어요. 보관함에서 새 테스트를 시작해 주세요.</p>}
    {bookId === "local-sample" && process.env.NODE_ENV === "development" && <p>개발용 샘플 · 사진 31페이지</p>}
    {typeof previewBook === "string" && (previewBook !== "local-sample" || process.env.NODE_ENV === "development") && !result && <CheckoutTest bookId={previewBook} />}
    <p><Link className="account-button account-button--outline" href="/account">보관함으로 돌아가기</Link></p>
  </div></main>;
}

export default function PaymentTestPage(props: Parameters<typeof PaymentTestContent>[0]) {
  return <Suspense fallback={<main className="account-shell">결제 화면을 불러오는 중이에요.</main>}>
    <PaymentTestContent {...props} />
  </Suspense>;
}
