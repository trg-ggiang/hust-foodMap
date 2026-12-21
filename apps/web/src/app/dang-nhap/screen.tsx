"use client";
import { useLanguage } from "@/lib/language";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "@phosphor-icons/react";
import { AuthForm } from "@/components/auth-form";
import { Brand } from "@/features/discovery/components/discovery-navigation";

export function LoginPage() {
  const { t } = useLanguage();
  const router = useRouter();
  useEffect(() => {
    const fallback = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    try {
      document.documentElement.dataset.theme = localStorage.getItem("hust-foodmap:app-theme") ?? fallback;
    } catch {
      document.documentElement.dataset.theme = fallback;
    }
  }, []);

  return (
    <main className="login-page">
      <section className="login-main" aria-label={t("アカウント FoodMap")}>
        <header className="login-header">
          <Link href="/" className="login-back" aria-label={t("店舗一覧へ")}>
            <ArrowLeft size={19} aria-hidden="true" /> <span>{t("店舗一覧へ")}</span>
          </Link>
          <Brand />
        </header>
        <div className="login-body">
          <AuthForm standalone onSuccess={() => {
            router.replace("/");
            router.refresh();
          }} />
        </div>
      </section>
      <figure className="login-story">
        <picture>
          <source media="(min-width: 768px)" srcSet="/images/restaurants/com-tho-bach-khoa-ta-quang-buu.webp" />
          <img className="login-photo" alt={t("Cơm Thố Bách Khoaの料理")}
            width={700} height={520} fetchPriority="high" />
        </picture>
        <figcaption className="login-photo-source">
          <div>
            Cơm Thố Bách Khoa <span>{t("111 K2, ngõ 48 Tạ Quang Bửu, Hà Nội · 写真：Foody")}</span>
          </div>
        </figcaption>
      </figure>
    </main>
  );
}
