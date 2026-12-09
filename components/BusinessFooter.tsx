import Link from "next/link";

export default function BusinessFooter() {
  const info = [
    ["상호", process.env.BUSINESS_NAME],
    ["대표자", process.env.BUSINESS_OWNER],
    ["사업자등록번호", process.env.BUSINESS_REGISTRATION_NUMBER],
    ["사업장 주소", process.env.BUSINESS_ADDRESS],
  ];
  const email = process.env.BUSINESS_SUPPORT_EMAIL || "omoiletter@gmail.com";
  const notice = process.env.BUSINESS_MAIL_ORDER_NUMBER;
  return <footer className="footer">
    <p>말하지 못한 마음을, 한 권의 편지로</p>
    <p><Link href="/purchase-guide">가격·배송·취소 및 환불 안내</Link></p>
    <address style={{ fontStyle: "normal" }}>
      {info.map(([label, value]) => value && <div key={label}>{label} {value}</div>)}
      <div>대표전화 <a href="tel:050848043905">0508-4804-3905</a></div>
      <div>고객 문의 <a href={`mailto:${email}`}>{email}</a></div>
      {notice && <div>통신판매업 신고번호 {notice}</div>}
    </address>
  </footer>;
}
