import { useState } from "react";
import { loginUser, registerUser, saveAuthSession } from "../api/client";
import { MonsoonBackdrop } from "../components/MonsoonBackdrop";

export function AuthPage({ onAuthSuccess, onBackHome }) {
  const [mode, setMode] = useState("login"); // "login" | "register"
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res =
        mode === "login"
          ? await loginUser({ email, password })
          : await registerUser({
              full_name: fullName,
              email,
              phone: phone || null,
              password,
            });
      saveAuthSession(res.access_token, res.user);
      onAuthSuccess(res.user);
    } catch (err) {
      setError(err?.message || "Authentication failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative min-h-screen w-full text-slate-100">
      <MonsoonBackdrop />

      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-8">
        <div className="rounded-3xl border border-white/20 bg-[#122117]/90 p-6 shadow-2xl backdrop-blur-xl sm:p-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-400/20 border border-emerald-300/35 text-xs font-bold text-white">
                FS
              </div>
              <div>
                <h1 className="text-lg font-bold text-white">
                  {mode === "login" ? "Sign In" : "Citizen Sign Up"}
                </h1>
                <p className="text-xs text-white/65">
                  FloodSense Citizen & Officer Portal
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onBackHome}
              className="rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white/85 hover:bg-white/20"
            >
              Home
            </button>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2 rounded-xl border border-white/15 bg-white/5 p-1">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                mode === "login"
                  ? "bg-emerald-400/25 text-white border border-emerald-300/35"
                  : "text-white/70 hover:text-white"
              }`}
            >
              Login (User / Admin)
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError(null);
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                mode === "register"
                  ? "bg-emerald-400/25 text-white border border-emerald-300/35"
                  : "text-white/70 hover:text-white"
              }`}
            >
              Citizen Register
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            {mode === "register" && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-medium text-white/80">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Samarth Patil"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-sm text-white placeholder-white/40 focus:border-emerald-300/60 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-white/80">
                    WhatsApp / Mobile Number (optional)
                  </label>
                  <input
                    type="tel"
                    placeholder="+919511798326"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-sm text-white placeholder-white/40 focus:border-emerald-300/60 focus:outline-none"
                  />
                </div>
              </>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-white/80">
                Email Address
              </label>
              <input
                type="email"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-sm text-white placeholder-white/40 focus:border-emerald-300/60 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-white/80">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  placeholder="Minimum 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 pr-16 text-sm text-white placeholder-white/40 focus:border-emerald-300/60 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-[11px] font-medium text-white/75 hover:bg-white/10 hover:text-white"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-slate-950 shadow-lg hover:bg-emerald-400 disabled:opacity-60 active:scale-[0.98] transition"
            >
              {submitting
                ? "Please wait..."
                : mode === "login"
                ? "Sign In"
                : "Create Citizen Account"}
            </button>
          </form>

          {mode === "login" && (
            <div className="mt-5 rounded-2xl border border-white/10 bg-white/5 p-3.5 text-xs text-white/75">
              <p className="font-semibold text-emerald-200">
                Officer / Admin Demo Login:
              </p>
              <p className="mt-1">
                Email: <code className="text-white">admin@floodsense.in</code>
              </p>
              <p>
                Password: <code className="text-white">Admin@123</code>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
