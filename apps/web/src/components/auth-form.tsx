"use client";
import { catalogLabel } from "@/lib/catalog-labels";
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
      setEmailError("@sis.hust.edu.vn のメールを入力してください。");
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
        setPending({ ...result, email });
      } else onSuccess(await accountRequest("auth/login", "POST", input));
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "ログインできません。",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-form-wrap">
      <Heading>
        {pending
          ? "メール認証"
          : registering
            ? "アカウント登録"
            : "ログイン"}
      </Heading>
      {(pending || registering) && <p className="auth-description">
        {pending
          ? "6桁のコードを送信しました：" +
            pending.email +
            "（有効期限10分）"
          : registering
            ? "HUSTの学生メール"
            : ""}
      </p>}
      {!standalone && (
        <div className="auth-tabs" aria-label="アカウント">
          <button
            type="button"
            aria-pressed={!registering}
            disabled={busy}
            onClick={() => switchMode("login")}
          >
            ログイン
          </button>
          <button
            type="button"
            aria-pressed={registering}
            disabled={busy}
            onClick={() => switchMode("register")}
          >
            アカウント登録
          </button>
        </div>
      )}
      <form className="auth-form" onSubmit={submit}>
        <div style={{ display: pending ? "none" : "contents" }}>
          {registering && (
            <label htmlFor={id + "-name"}>
              氏名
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
              {registering ? "学生メール" : "メールアドレス"}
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
                registering ? "tenban@sis.hust.edu.vn" : "メールアドレス"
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
                  @sis.hust.edu.vn のメールを入力してください。
                </small>
              )
            )}
          </div>
          <div className="auth-password-group">
            <label htmlFor={id + "-password"}>パスワード</label>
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
                aria-label={show ? "パスワードを隠す" : "パスワードを表示"}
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
              <small id={id + "-password-help"}>8文字以上</small>
            )}
          </div>
        </div>
        {pending && (
          <div key={pending.challenge} className="auth-password-group">
            <label htmlFor={id + "-code"}>認証コード</label>
            <input
              autoFocus
              required
              name="code"
              id={id + "-code"}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
            />
          </div>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button
          className="primary-button auth-submit"
          disabled={busy}
          type="submit"
        >
          {busy
            ? "処理中…"
            : pending
              ? "認証"
              : mode === "login"
                ? "ログイン"
                : "アカウント登録"}
          <ArrowRight size={19} />
        </button>
        {pending && (
          <>
            <button
              type="submit"
              value="resend"
              formNoValidate
              disabled={busy}
              className="secondary-button"
            >
              60秒後に再送
            </button>
            <button
              type="button"
              className="secondary-button"
              disabled={busy}
              onClick={() => switchMode("register")}
            >
              メールを変更
            </button>
          </>
        )}
      </form>
      {standalone && (
        <div className="login-mode-switch">
          <span>{registering ? "登録済みの方" : "未登録の方"}</span>
          <button
            type="button"
            disabled={busy}
            onClick={() => switchMode(registering ? "login" : "register")}
          >
            {registering ? "ログイン" : "アカウント登録"}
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
        if (active) setError("担当店舗を読み込めません。");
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
      <h2>{state.user.name}さん</h2>
      <p>{state.user.email}</p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {venues.map((venue) => (
        <section key={venue.slug}>
          <h3>{venue.name}</h3>
          <p>{venue.address}</p>
          <p>混雑状況を更新</p>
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
        ログアウト
      </button>
    </div>
  );
}
