"use client";

import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { LockKeyhole, LoaderCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    const supabase = createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (signInError) {
      setError("Email atau kata sandi tidak sesuai.");
      setLoading(false);
      return;
    }

    const next = searchParams.get("next");
    router.replace(next?.startsWith("/") && !next.startsWith("//") ? next : "/");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit}>
      <div className="login-field">
        <label htmlFor="email" className="login-label">Email</label>
        <input id="email" type="email" autoComplete="username" required className="input" placeholder="nama@contoh.com" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div className="login-field">
        <label htmlFor="password" className="login-label">Kata sandi</label>
        <input id="password" type="password" autoComplete="current-password" required minLength={8} className="input" placeholder="Masukkan kata sandi" value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      {error && <p role="alert" className="login-error">{error}</p>}
      <button type="submit" disabled={loading} className="btn-primary login-submit">
        {loading ? <LoaderCircle size={18} className="animate-spin" /> : <LockKeyhole size={17} />}
        {loading ? "Memeriksa akun..." : "Masuk"}
      </button>
    </form>
  );
}
