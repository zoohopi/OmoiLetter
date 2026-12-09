import Link from "next/link";
import { priceBook } from "@/lib/account/payment-pricing";

const tiers = ["30페이지까지", "31~40페이지", "41~50페이지"];
const won = (amount: number) => amount.toLocaleString("ko-KR") + "원";

export default function PurchaseGuide() {
  return <main className="account-shell"><div className="account-container">
    <Link className="account-text-link" href="/">오모이레터 홈</Link>
    <h1>구매 안내</h1>
    <section className="account-card account-form">
      <h2>편지책 가격</h2>
      <p>하드커버 49,000원, 소프트커버 29,000원부터 시작해요. 배송비는 3,000원이에요.</p>
      <p>사진 페이지 30장까지 기본가가 적용돼요. 이후 사진 페이지 10장 구간마다 5,000원이 추가되며, 편지 전용 페이지는 사진 페이지 수에 포함되지 않아요.</p>
      <table>
        <caption>배송비를 포함한 결제 금액</caption>
        <thead><tr><th scope="col">사진 페이지</th><th scope="col">하드커버</th><th scope="col">소프트커버</th></tr></thead>
        <tbody>{[30, 40, 50].map((count, index) => {
          const pages = Array.from({ length: count }, () => ({ photoId: "photo" }));
          return <tr key={count}><th scope="row">{tiers[index]}</th><td>{won(priceBook("hardcover", pages).total)}</td><td>{won(priceBook("softcover", pages).total)}</td></tr>;
        })}</tbody>
      </table>
    </section>
    <section className="account-card account-form">
      <h2>제작·배송</h2>
      <p>결제 완료일부터 상품 수령까지 최대 7일(1주일)이 걸려요. 제작과 배송이 모두 포함된 기간이에요. 받으실 날짜 7일 전까지 주문해 주세요.</p>
    </section>
    <section className="account-card account-form">
      <h2>취소·환불</h2>
      <p>주문 취소나 환불은 주문번호와 함께 고객 문의처로 요청해 주세요. 단순 변심에 따른 청약철회는 전자상거래법에 따라 처리됩니다.</p>
      <p>인쇄 불량이나 오배송 등 상품이 주문 내용과 다르게 도착한 경우, 관련 법령에 따라 교환 또는 환불을 요청할 수 있으며 반환 비용은 오모이레터가 부담합니다.</p>
    </section>
  </div></main>;
}
