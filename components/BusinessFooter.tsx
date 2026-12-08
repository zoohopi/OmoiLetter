import Link from "next/link";

export default function BusinessFooter() {
  const info = [
    ["상호", process.env.BUSINESS_NAME],
    ["대표자", process.env.BUSINESS_OWNER],
    ["사업자등록번호", process.env.BUSINESS_REGISTRATION_NUMBER],
    ["사업장 주소", process.env.BUSINESS_ADDRESS],
    ["고객 문의 전화", process.env.BUSINESS_SUPPORT_PHONE],
    ["고객 문의 이메일", process.env.BUSINESS_SUPPORT_EMAIL],
  ];
  const notice = process.env.BUSINESS_MAIL_ORDER_NUMBER;
  return <footer className="footer">
    <p>말하지 못한 마음을, 한 권의 편지로</p>
    <p><Link href="/purchase-guide">가격·배송·취소 및 환불 안내</Link></p>
    {info.every(([, value]) => Boolean(value)) && <address style={{ fontStyle: "normal" }}>
      {info.map(([label, value]) => <div key={label}>{label} {value}</div>)}
      {notice && <div>통신판매업 신고번호 {notice}</div>}
    </address>}
  </footer>;
}
