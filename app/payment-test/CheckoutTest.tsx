"use client";

import Link from "next/link";
import Script from "next/script";
import styles from "./CheckoutTest.module.css";
import { useEffect, useRef, useState } from "react";
import { COVER_PRICES, type Binding, type priceBook } from "@/lib/account/payment-pricing";

type Quote = ReturnType<typeof priceBook> & { orderId: string; customerKey: string; clientKey: string; widget: boolean };
type Widget = {
  setAmount: (amount: {currency: "KRW"; value: number}) => Promise<void>;
  renderPaymentMethods: (options: {selector: string; variantKey: string}) => Promise<unknown>;
  renderAgreement: (options: {selector: string; variantKey: string}) => Promise<unknown>;
  renderPaymentWindow?: (options: { orderName: string }) => Promise<{
    on: (event: "paymentRequest" | "cancel", handler: () => void) => void;
    destroy: () => void;
  }>;
  requestPayment: (options: PaymentOptions) => Promise<void>;
};
type PaymentOptions = {orderId: string; orderName: string; successUrl: string; failUrl: string};
type TossFactory = (key: string) => {
  widgets: (options: { customerKey: string }) => Widget;
  payment: (options: { customerKey: string }) => {
    requestPayment: (options: {
      method: "CARD"; amount: { currency: "KRW"; value: number }; orderId: string;
      orderName: string; successUrl: string; failUrl: string;
    }) => Promise<void>;
  };
};

function errorDetail(cause: unknown) {
  if (!cause || typeof cause !== "object") return "";
  const code = "code" in cause && typeof cause.code === "string" ? cause.code : "";
  const message = "message" in cause && typeof cause.message === "string" ? cause.message : "";
  return [code, message].filter(Boolean).join(" · ").replace(/(?:test|live)_[a-z]+_[A-Za-z0-9_-]+/gi, "[키]").slice(0, 240);
}

const won = (value: number) => value.toLocaleString("ko-KR") + "원";

export default function CheckoutTest({ bookId, addressId, initialBinding, resumed }: { bookId: string; addressId?: string; initialBinding: Binding; resumed: boolean }) {
  const [binding, setBinding] = useState<Binding>(initialBinding);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const widgetRef = useRef<{ orderId: string; widget: Widget } | null>(null);
  const [windowFallback, setWindowFallback] = useState(false);
  const [widgetOrder, setWidgetOrder] = useState("");
  useEffect(() => {
    if (!ready || !quote?.widget) return;
    const toss = (window as Window & { TossPayments?: TossFactory }).TossPayments;
    if (!toss) return;
    const current = quote;
    let active = true;
    async function render(factory: TossFactory) {
      let stage = "결제 금액 설정";
      let widget: Widget | undefined;
      try {
        widget = factory(current.clientKey).widgets({ customerKey: current.customerKey });
        await widget.setAmount({ currency: "KRW", value: current.total });
        if (!active) return;
        stage = "결제수단 불러오기";
        await widget.renderPaymentMethods({ selector: "#methods-" + current.orderId, variantKey: "DEFAULT" });
        if (!active) return;
        stage = "결제 약관 불러오기";
        await widget.renderAgreement({ selector: "#agreement-" + current.orderId, variantKey: "AGREEMENT" });
        if (!active) return;
        widgetRef.current = { orderId: current.orderId, widget };
        setWidgetOrder(current.orderId);
      } catch (cause) {
        if (!active) return;
        if (stage === "결제수단 불러오기" && widget?.renderPaymentWindow) {
          widgetRef.current = { orderId: current.orderId, widget };
          setWindowFallback(true);
          setWidgetOrder(current.orderId);
        } else {
          setError(stage + " 오류 · " + errorDetail(cause));
        }
      }
    }
    void render(toss);
    return () => { active = false; widgetRef.current = null; };
  }, [quote, ready]);

  async function getQuote() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/payment-test", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookId, binding, addressId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setWindowFallback(false);
      setQuote(data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "금액을 확인하지 못했어요.");
    } finally { setBusy(false); }
  }

  async function pay(quote: Quote) {
    const toss = (window as Window & { TossPayments?: TossFactory }).TossPayments;
    if (!toss) return;
    setBusy(true);
    setError("");
    let windowOpened = false;
    try {
      const options = {
        orderId: quote.orderId,
        orderName: "오모이레터 편지책 테스트",
        successUrl: new URL("/api/payment-test", location.origin).href,
        failUrl: new URL("/payment-test?result=cancelled&bookId=" + encodeURIComponent(bookId), location.origin).href,
      };
      if (quote.widget) {
        const instance = widgetRef.current;
        if (instance?.orderId !== quote.orderId) return;
        if (windowFallback && instance.widget.renderPaymentWindow) {
          const panel = await instance.widget.renderPaymentWindow({ orderName: options.orderName });
          panel.on("cancel", () => { panel.destroy(); setBusy(false); });
          panel.on("paymentRequest", () => {
            void instance.widget.requestPayment(options).catch(cause => {
              panel.destroy(); setBusy(false); setError("토스 결제 요청 오류 · " + errorDetail(cause));
            });
          });
          windowOpened = true;
        } else {
          await instance.widget.requestPayment(options);
        }
      } else {
        await toss(quote.clientKey).payment({ customerKey: quote.customerKey }).requestPayment({
          ...options, method: "CARD", amount: { currency: "KRW", value: quote.total },
        });
      }
    } catch (cause) {
      setError("토스 결제창 오류 · " + errorDetail(cause));
    } finally { if (!windowOpened) setBusy(false); }
  }

  return <section className={"account-card account-form " + styles.sheet}>
    <Script src="https://js.tosspayments.com/v2/standard" onReady={() => setReady(true)}
      onError={() => setError("토스 결제창을 불러오지 못했어요.")} />
    <label>제본 방식
      <select value={binding} disabled={busy || !!quote || resumed} onChange={event => {
        setBinding(event.target.value === "hardcover" ? "hardcover" : "softcover");
        setQuote(null);
        setError("");
      }}>
        <option value="hardcover">하드커버 · {won(COVER_PRICES.hardcover)}</option>
        <option value="softcover">소프트커버 · {won(COVER_PRICES.softcover)}</option>
      </select>
    </label>
    {!quote && addressId && <p className="account-fine">주문 정보를 확정하면 선택한 제본과 배송지로 결제를 이어갑니다.</p>}
    {quote && <dl className={styles.summary} aria-label="주문 금액">
      <div><dt>사진 페이지</dt><dd>{quote.photoPages}페이지</dd></div>
      <div><dt>편지책 기본가</dt><dd>{won(quote.coverPrice)}</dd></div>
      <div><dt>사진 페이지 추가</dt><dd>{won(quote.extraPrice)}</dd></div>
      <div><dt>배송비</dt><dd>{won(quote.shipping)}</dd></div>
      <div className={styles.total}><dt>최종 결제액</dt><dd><strong>{won(quote.total)}</strong></dd></div>
    </dl>}
    {quote?.widget && <div key={quote.orderId}>
      <div id={"methods-" + quote.orderId} />
      <div id={"agreement-" + quote.orderId} />
    </div>}
    {error && <p role="alert" className="account-error">{error}</p>}
    {quote
      ? <button className={`account-button ${styles.payment}`} disabled={busy || !ready || (quote.widget && widgetOrder !== quote.orderId)} onClick={() => void pay(quote)}>{won(quote.total)} {addressId ? "테스트 결제 · 제작 요청" : "토스 테스트 결제"}</button>
      : <button className="account-button" disabled={busy} onClick={() => void getQuote()}>{addressId ? "주문 정보 확정 · 금액 확인" : "결제 금액 확인"}</button>}
    <p className={styles.policy}>실제 판매 시 결제 완료일부터 받으실 때까지 최대 7일이 걸려요. <Link href="/purchase-guide">배송·취소 및 환불 안내</Link></p>
  </section>;
}
