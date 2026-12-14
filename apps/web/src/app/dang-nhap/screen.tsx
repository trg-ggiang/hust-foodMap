"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowUpRight } from "@phosphor-icons/react";
import { AuthForm } from "@/components/auth-form";
import { Brand } from "@/features/discovery/components/discovery-navigation";

export function LoginPage() {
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
      <section className="login-main" aria-label="Tài khoản FoodMap">
        <header className="login-header">
          <Link href="/" className="login-back" aria-label="Tiếp tục khám phá">
            <ArrowLeft size={19} aria-hidden="true" /> <span>Tiếp tục khám phá</span>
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
          <img className="login-photo" alt="Cơm thố, trứng ốp và rau tại Cơm Thố Bách Khoa"
            width={700} height={520} fetchPriority="high" />
        </picture>
        <figcaption className="login-photo-source">
          <a href="https://www.foody.vn/ha-noi/com-tho-bach-khoa-ta-quang-buu" target="_blank" rel="noreferrer">
            Cơm Thố Bách Khoa <span>Ảnh từ Foody <ArrowUpRight size={14} aria-hidden="true" /></span>
          </a>
        </figcaption>
      </figure>
    </main>
  );
}
