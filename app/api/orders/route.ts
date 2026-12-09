import { NextResponse } from "next/server";

export function POST() {
  return NextResponse.json({ error: "책 보관함에서 결제를 완료해 주세요." }, { status: 410 });
}
