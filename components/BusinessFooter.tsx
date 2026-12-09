import Link from "next/link";
import styles from "./BusinessFooter.module.css";

export default function BusinessFooter() {
  const email = process.env.BUSINESS_SUPPORT_EMAIL || "omoiletter@gmail.com";
  const notice = process.env.BUSINESS_MAIL_ORDER_NUMBER;

  return <footer className={`footer ${styles.footer}`}>
    <address className={styles.details}>
      <div className={styles.row}>
        <span>고객 문의 <a href={`mailto:${email}`}>{email}</a></span>
        <span>대표전화 <a href="tel:050848043905">0508-4804-3905</a></span>
      </div>
      <div className={styles.row}>
        <span>대표자 조영주</span>
        <span>오모이레터 586-21-02550</span>
      </div>
      <div className={styles.row}>
        <span>서울특별시 서대문구 홍연2길 4-11, 2층(연희동)</span>
      </div>
      {notice && <div>통신판매업 신고번호 {notice}</div>}
    </address>
    <Link className={styles.guide} href="/purchase-guide">가격·배송·취소 및 환불 안내</Link>
  </footer>;
}
