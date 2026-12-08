"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { browserSupabase } from "@/lib/supabase/client";

export default function ReviewLogin() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const result = await browserSupabase().auth.signInWithPassword({
        email: String(values.get("email")), password: String(values.get("password")),
      });
      if (result.error) throw result.error;
      router.replace("/account");
    } catch {
      setError("로그인하지 못했어요. 심사용 계정 정보를 확인해 주세요.");
    } finally { setBusy(false); }
  }
  return <main className="account-shell"><div className="account-login account-card">
    <Link className="account-text-link" href="/">오모이레터 홈</Link>
    <h1>심사용 계정 로그인</h1>
    <form className="account-form" onSubmit={event => void submit(event)}>
      <label>이메일<input type="email" name="email" autoComplete="username" required /></label>
      <label>비밀번호<input type="password" name="password" autoComplete="current-password" required /></label>
      {error && <p role="alert">{error}</p>}
      <button className="account-button" disabled={busy}>{busy ? "로그인 중…" : "로그인"}</button>
    </form>
  </div></main>;
}
