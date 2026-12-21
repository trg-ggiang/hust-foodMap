"use client";
import { useLanguage } from "@/lib/language";
import type { StaffVenue } from "@hust-foodmap/contracts";
import { useEffect, useId, useState } from "react";
import { Eye, EyeSlash, ArrowRight, SignOut } from "@phosphor-icons/react";
import { accountRequest, guestAccount, type AccountState } from "@/lib/account";

export function AuthForm({
  onSuccess,
  standalone = false,
}: {
  onSuccess: (state: AccountState) => void;
  standalone?: boolean;
}) {
  const { t } = useLanguage();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [show, setShow] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [pending, setPending] = useState<{
    challenge: string;
    email: string;
  } | null>(null);
  const id = useId();
  const [secondsLeft, setSecondsLeft] = useState(0);
  useEffect(() => {
    if (!pending) return;
    const deadline = Date.now() + 60000;
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (!remaining) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [pending]);
  const registering = mode === "register";
  const Heading = standalone ? "h1" : "h2";
  function switchMode(next: typeof mode) {
    setPending(null);
    setMode(next);
    setError("");
    setEmailError("");
    setShow(false);
  }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    const form = new FormData(event.currentTarget);
    if (
      pending &&
      (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") !==
        "resend"
    ) {
      setBusy(true);
      try {
        onSuccess(
          await accountRequest("auth/verify", "POST", {
            challenge: pending.challenge,
            code: String(form.get("code")),
          }),
        );
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setBusy(false);
      }
      return;
    }
    const email = String(form.get("email")).trim();
    if (registering && !/@sis\.hust\.edu\.vn$/i.test(email)) {
      setEmailError(t("@sis.hust.edu.vn のメールを入力してください。"));
      event.currentTarget
        .querySelector<HTMLInputElement>('[name="email"]')
        ?.focus();
      return;
    }
    setEmailError("");
    setBusy(true);
    try {
      const input = {
        email,
        password: String(form.get("password")),
        ...(registering ? { name: String(form.get("name")).trim() } : {}),
      };
      if (registering) {
        const result = await accountRequest<{ challenge: string }>(
          "auth/register",
          "POST",
          input,
        );
        setSecondsLeft(60);
        setPending({ ...result, email });
      } else onSuccess(await accountRequest("auth/login", "POST", input));
    } catch (e) {
      setError(
        e instanceof Error ? e.message : t("ログインできません。"),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-form-wrap">
      <Heading>
        {pending
          ? t("メール認証")
          : registering
            ? t("アカウント登録")
            : t("ログイン")}
      </Heading>
      {(pending || registering) && <p className="auth-description">
        {pending
          ? <><strong>{pending.email}</strong> {t("に認証コードを送信しました。10分以内に入力してください。")}</>
          : registering
            ? t("HUSTの学生メールに6桁の認証コードを送信します。")
            : ""}
      </p>}
      {!standalone && !pending && (
        <div className="auth-tabs" aria-label={t("アカウント")}>
          <button
            type="button"
            aria-pressed={!registering}
            disabled={busy}
            onClick={() => switchMode("login")}
          >
            {t("ログイン")}
          </button>
          <button
            type="button"
            aria-pressed={registering}
            disabled={busy}
            onClick={() => switchMode("register")}
          >
            {t("アカウント登録")}
          </button>
        </div>
      )}
      <form className="auth-form" onSubmit={submit}>
        <div style={{ display: pending ? "none" : "contents" }}>
          {registering && (
            <label htmlFor={id + "-name"}>
              {t("氏名")}
              <input
                id={id + "-name"}
                name="name"
                autoComplete="name"
                minLength={2}
                maxLength={80}
                required
                placeholder="Nguyễn Minh Anh"
              />
            </label>
          )}
          <div className="auth-password-group">
            <label htmlFor={id + "-email"}>
              {registering ? t("学生メール") : t("メールアドレス")}
            </label>
            <input
              id={id + "-email"}
              name="email"
              type="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={254}
              required
              placeholder={
                registering ? "tenban@sis.hust.edu.vn" : t("メールアドレス")
              }
              aria-invalid={emailError ? true : undefined}
              aria-describedby={
                emailError
                  ? id + "-email-error"
                  : registering
                    ? id + "-email-help"
                    : undefined
              }
              onChange={() => {
                if (emailError) setEmailError("");
              }}
            />
            {emailError ? (
              <p id={id + "-email-error"} className="form-error" role="alert">
                {emailError}
              </p>
            ) : (
              registering && (
                <small id={id + "-email-help"}>
                  {t("@sis.hust.edu.vn のメールを入力してください。")}
                </small>
              )
            )}
          </div>
          <div className="auth-password-group">
            <label htmlFor={id + "-password"}>{t("パスワード")}</label>
            <div className="password-field">
              <input
                id={id + "-password"}
                name="password"
                type={show ? "text" : "password"}
                autoComplete={registering ? "new-password" : "current-password"}
                minLength={8}
                maxLength={128}
                required
                aria-describedby={
                  registering ? id + "-password-help" : undefined
                }
              />
              <button
                type="button"
                aria-label={show ? t("パスワードを隠す") : t("パスワードを表示")}
                onClick={() => setShow(!show)}
              >
                {show ? (
                  <EyeSlash size={21} aria-hidden="true" />
                ) : (
                  <Eye size={21} aria-hidden="true" />
                )}
              </button>
            </div>
            {registering && (
              <small id={id + "-password-help"}>{t("8文字以上")}</small>
            )}
          </div>
        </div>
        {pending && (
          <div key={pending.challenge} className="auth-password-group">
            <label htmlFor={id + "-code"}>{t("認証コード（6桁）")}</label>
            <input
              className="auth-code"
              placeholder="000000"
              aria-invalid={Boolean(error)}
              onChange={(event) => {
                event.target.value = event.target.value.normalize("NFKC").replace(/[^0-9]/g, "").slice(0, 6);
                setError("");
              }}
              autoFocus
              required
              name="code"
              id={id + "-code"}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
            />
          </div>
        )}
        {error && (
          <p className="form-error" role="alert">
            {t(error)}
          </p>
        )}
        <button
          className="primary-button auth-submit"
          disabled={busy}
          type="submit"
        >
          {busy
            ? t("処理中…")
            : pending
              ? t("認証して登録を完了")
              : mode === "login"
                ? t("ログイン")
                : t("認証コードを送信")}
          <ArrowRight size={19} />
        </button>
        {pending && (
          <>
            <button
              type="submit"
              value="resend"
              formNoValidate
              disabled={busy || secondsLeft > 0}
              className="secondary-button"
            >
              {secondsLeft ? t("{0}秒後に再送できます", secondsLeft) : t("認証コードを再送")}
            </button>
            <button
              type="button"
              className="secondary-button"
              disabled={busy}
              onClick={() => switchMode("register")}
            >
              {t("メールを変更")}
            </button>
          </>
        )}
      </form>
      {standalone && (
        <div className="login-mode-switch">
          <span>{registering ? t("登録済みの方") : t("未登録の方")}</span>
          <button
            type="button"
            disabled={busy}
            onClick={() => switchMode(registering ? "login" : "register")}
          >
            {registering ? t("ログイン") : t("アカウント登録")}
          </button>
        </div>
      )}
    </div>
  );
}
export function AccountPanel({
  state,
  onChange,
  onReport,
}: {
  state: AccountState;
  onReport: () => void;
  onChange: (state: AccountState) => void;
}) {
  const { t, catalogLabel } = useLanguage();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [venues, setVenues] = useState<StaffVenue[]>([]);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!state.user) return;
    let active = true;
    accountRequest<StaffVenue[]>("me/venues")
      .then((rows) => {
        if (active) setVenues(rows);
      })
      .catch(() => {
        if (active) setError(t("担当店舗を読み込めません。"));
      });
    return () => {
      active = false;
    };
  }, [state.user?.id]);
  if (!state.user) return <AuthForm onSuccess={onChange} />;
  return (
    <div className="account-profile">
      <span className="profile-initial">
        {state.user.name.slice(0, 1).toUpperCase()}
      </span>
      <h2>{state.user.name}{t("さん")}</h2>
      <p>{state.user.email}</p>
      {error && (
        <p className="form-error" role="alert">
          {t(error)}
        </p>
      )}
      {venues.map((venue) => (
        <section key={venue.slug}>
          <h3>{venue.name}</h3>
          <p>{venue.address}</p>
          <p>{t("混雑状況を更新")}</p>
          <div className="crowd-actions">
            {(["Vắng", "Vừa", "Đông"] as const).map((level) => (
              <button
                key={level}
                className="secondary-button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError("");
                  setNotice("");
                  try {
                    await accountRequest(
                      "admin/crowd/" + encodeURIComponent(venue.slug),
                      "PUT",
                      { level },
                    );
                    onReport();
                    setNotice(
                      venue.name +
                        " · " +
                        catalogLabel(level),
                    );
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {catalogLabel(level)}
              </button>
            ))}
          </div>
        </section>
      ))}
      <p role="status">{notice}</p>
      <button
        className="secondary-button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await accountRequest("auth/logout", "POST");
            onChange(guestAccount);
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <SignOut size={19} />
        {t("ログアウト")}
      </button>
    </div>
  );
}
