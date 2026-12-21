/**
 * Login Page Component
 *
 * Unified login interface supporting Email/Password credentials
 * and Google OAuth for crm.simpluxe workspaces.
 */
"use client";

import { useState, useEffect, useRef, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Eye, EyeOff, Loader2, RotateCcw } from "lucide-react";

import { signInWithGoogle } from "@/shared/lib/api/auth";
import { sanitizeRedirectPath } from "@/shared/lib/auth/redirect";
import { useAuth } from "@/features/auth/components/auth-provider";

import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { toast } from "sonner";

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [emailLoading, setEmailLoading] = useState(false);

  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleLoadingText, setGoogleLoadingText] = useState("Continue with Google");

  const [staySignedIn, setStaySignedIn] = useState(false);
  const nextPathRef = useRef<string>("");
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [errorSource, setErrorSource] = useState<"credentials" | "google" | null>(null);

  const isSubmitting = emailLoading || googleLoading;

  // Reset loading states on back navigation (bfcache) and surface OAuth callback errors
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthError = params.get("error");
    const reason = params.get("reason");
    const nextParam = params.get("next");

    if (nextParam) {
      nextPathRef.current = sanitizeRedirectPath(nextParam, "");
    }

    if (oauthError) {
      queueMicrotask(() => {
        setGeneralError(oauthError);
        setErrorSource("google");
      });
      if (oauthError.toLowerCase().includes("cancelled")) {
        toast.info(oauthError);
      } else {
        toast.error(oauthError);
      }
      window.history.replaceState({}, "", window.location.pathname);
    } else if (reason === "session_expired") {
      const msg = "Your session has expired. Please sign in to continue.";
      queueMicrotask(() => {
        setGeneralError(msg);
        setErrorSource(null);
      });
    }

    const handleResetLoading = (e: PageTransitionEvent) => {
      if (e.persisted) {
        setEmailLoading(false);
        setGoogleLoading(false);
        setGoogleLoadingText("Continue with Google");
      }
    };

    window.addEventListener("pageshow", handleResetLoading);
    return () => {
      window.removeEventListener("pageshow", handleResetLoading);
    };
  }, []);

  /**
   * Handles Email + Password sign-in using the existing loginUser flow via AuthProvider.
   */
  const handleEmailLogin = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setGeneralError("Please enter your email address and password.");
      setErrorSource("credentials");
      return;
    }

    try {
      setEmailLoading(true);
      setGeneralError(null);
      setErrorSource(null);

      const user = await login(trimmedEmail, password, staySignedIn);
      if (user) {
        const nextPath = sanitizeRedirectPath(nextPathRef.current, "");
        if (nextPath) {
          router.replace(nextPath);
        }
      }
    } catch (error: unknown) {
      const rawMsg =
        error instanceof Error
          ? error.message
          : "Unable to sign in. Please check your credentials and try again.";
      setGeneralError(rawMsg);
      setErrorSource("credentials");
      toast.error(rawMsg);
    } finally {
      setEmailLoading(false);
    }
  };

  /**
   * Initiates Google OAuth via standard same-tab PKCE redirect.
   */
  const handleGoogleLogin = async () => {
    if (isSubmitting) return;

    try {
      setGoogleLoading(true);
      setGoogleLoadingText("Connecting to Google...");
      setGeneralError(null);
      setErrorSource(null);
      await signInWithGoogle({
        rememberMe: staySignedIn,
        next: nextPathRef.current || undefined,
      });
    } catch (error: unknown) {
      setGoogleLoading(false);
      setGoogleLoadingText("Continue with Google");
      const rawMsg =
        error instanceof Error ? error.message : "Unable to sign in with Google.";
      if (
        rawMsg.toLowerCase().includes("fetch failed") ||
        rawMsg.toLowerCase().includes("failed to fetch")
      ) {
        const msg =
          "Unable to connect to Google authentication service. Please try again.";
        setGeneralError(msg);
        setErrorSource("google");
        toast.error(msg);
      } else {
        setGeneralError(rawMsg);
        setErrorSource("google");
        toast.error(rawMsg);
      }
    }
  };

  return (
    <>
      <div className="auth-card-header">
        <h2 className="auth-card-title">Welcome to crm.simpluxe</h2>
        <p className="auth-card-subtitle">Sign in to access your workspace</p>
      </div>

      <div className="space-y-5">
        {generalError && (
          <div
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/10 p-3.5 text-xs text-destructive flex items-start gap-2.5"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div className="flex-1 space-y-2">
              <p className="font-medium leading-relaxed">{generalError}</p>
              {errorSource === "google" && (
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 font-semibold underline underline-offset-2 hover:opacity-80 disabled:opacity-50"
                >
                  <RotateCcw className="h-3 w-3" />
                  Try again
                </button>
              )}
            </div>
          </div>
        )}

        {/* Email & Password Login Form */}
        <form onSubmit={handleEmailLogin} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="email" className="text-xs font-medium text-foreground">
              Email
            </Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="name@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={isSubmitting}
              className="h-10 text-sm"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password" className="text-xs font-medium text-foreground">
              Password
            </Label>
            <div className="relative">
              <Input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isSubmitting}
                className="h-10 pr-10 text-sm"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                disabled={isSubmitting}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset rounded-r-md disabled:opacity-50"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {/* Keep me signed in */}
          <div className="flex items-center space-x-2 pt-0.5">
            <Checkbox
              id="remember"
              checked={staySignedIn}
              onCheckedChange={(checked) => setStaySignedIn(checked === true)}
              disabled={isSubmitting}
              className="data-[state=checked]:bg-primary data-[state=checked]:border-primary"
            />
            <Label
              htmlFor="remember"
              className="font-normal text-muted-foreground text-xs cursor-pointer select-none"
            >
              Keep me signed in
            </Label>
          </div>

          <Button
            type="submit"
            disabled={isSubmitting}
            className="w-full h-10 text-sm font-semibold"
          >
            {emailLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Signing in...
              </>
            ) : (
              "Sign in"
            )}
          </Button>
        </form>

        {/* Subtle divider */}
        <div className="relative flex items-center" role="separator" aria-label="or">
          <div className="flex-grow border-t border-border" />
          <span className="mx-3 shrink-0 text-xs text-muted-foreground">or</span>
          <div className="flex-grow border-t border-border" />
        </div>

        {/* Google OAuth CTA */}
        <Button
          type="button"
          variant="outline"
          data-testid="google-login-btn"
          disabled={isSubmitting}
          onClick={handleGoogleLogin}
          className="w-full h-10 flex items-center justify-center gap-3 font-medium border-border bg-background hover:bg-muted/40 transition-colors"
        >
          {googleLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path
                d="M22.56 12.25C22.56 11.47 22.49 10.72 22.36 10H12V14.26H17.92C17.66 15.63 16.88 16.8 15.71 17.58V20.34H19.28C21.36 18.42 22.56 15.6 22.56 12.25Z"
                fill="#4285F4"
              />
              <path
                d="M12 23C14.97 23 17.46 22.02 19.28 20.34L15.71 17.58C14.73 18.24 13.47 18.66 12 18.66C9.16 18.66 6.75 16.74 5.88 14.18H2.21V17.03C4.01 20.61 7.7 23 12 23Z"
                fill="#34A853"
              />
              <path
                d="M5.88 14.18C5.66 13.52 5.53 12.78 5.53 12C5.53 11.22 5.66 10.48 5.88 9.82V6.97H2.21C1.46 8.46 1 10.18 1 12C1 13.82 1.46 15.54 2.21 17.03L5.88 14.18Z"
                fill="#FBBC05"
              />
              <path
                d="M12 5.34C13.62 5.34 15.06 5.89 16.2 6.98L19.36 3.82C17.45 2.03 14.96 1 12 1C7.7 1 4.01 3.39 2.21 6.97L5.88 9.82C6.75 7.26 9.16 5.34 12 5.34Z"
                fill="#EA4335"
              />
            </svg>
          )}
          <span className="text-foreground text-sm font-semibold">
            {googleLoading ? googleLoadingText : "Continue with Google"}
          </span>
        </Button>
      </div>
    </>
  );
}
