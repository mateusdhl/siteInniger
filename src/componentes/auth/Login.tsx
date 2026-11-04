
import { useState, type FormEvent } from "react";
import {
  Link,
  useLocation,
  useNavigate,
} from "react-router-dom";

import {
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  getIdTokenResult,
  signOut,
} from "firebase/auth";

import { auth } from "../../firebase";
import AuthLayout from "./AuthLayout";

import {
  FiEye,
  FiEyeOff,
  FiMail,
  FiLock,
  FiArrowRight,
  FiShield,
} from "react-icons/fi";

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();

  // Identifica se o acesso é administrativo
  const isAdmin = location.pathname === "/admin/login";

  // Estados do formulário
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Login
  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setSuccess("");
    setLoading(true);

    try {
      const credential = await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );

      // Verificação real da permissão administrativa
      if (isAdmin) {
        const token = await getIdTokenResult(credential.user);

        if (token.claims.admin !== true) {
          await signOut(auth);

          setError(
            "Esta conta não possui autorização para acessar o painel administrativo."
          );

          return;
        }

        navigate("/admin", { replace: true });
        return;
      }

      // Login de cliente
      navigate("/", { replace: true });

    } catch (err: unknown) {
      const firebaseError = err as { code?: string };

      switch (firebaseError.code) {
        case "auth/invalid-email":
          setError("Informe um endereço de e-mail válido.");
          break;

        case "auth/user-not-found":
        case "auth/wrong-password":
        case "auth/invalid-credential":
          setError("E-mail ou senha incorretos.");
          break;

        case "auth/user-disabled":
          setError("Esta conta foi desativada.");
          break;

        case "auth/too-many-requests":
          setError("Muitas tentativas. Tente novamente mais tarde.");
          break;

        default:
          setError("Não foi possível entrar. Tente novamente.");
      }

    } finally {
      setLoading(false);
    }
  }

  // Recuperação de senha
  async function handlePasswordRecovery() {
    setError("");
    setSuccess("");

    if (!email.trim()) {
      setError("Informe seu e-mail para recuperar a senha.");
      return;
    }

    setRecovering(true);

    try {
      await sendPasswordResetEmail(auth, email.trim());

      setSuccess(
        "Se o endereço estiver cadastrado, você receberá um e-mail para redefinir sua senha."
      );

    } catch {
      setError("Não foi possível solicitar a recuperação. Verifique o e-mail e tente novamente.");

    } finally {
      setRecovering(false);
    }
  }

  return (
    <AuthLayout
      title={
        isAdmin
          ? "Acesso administrativo."
          : "Sua intimidade, seu espaço."
      }
      subtitle={
        isAdmin
          ? "Entre com suas credenciais autorizadas para gerenciar a INNIGER."
          : "Entre na sua conta e continue sua experiência de bem-estar e liberdade."
      }
    >
      <div className="w-full">

        {/* Cabeçalho do formulário */}
        <div className="mb-8">

          {isAdmin && (
            <div className="mb-5 flex w-fit items-center gap-2 rounded-full bg-[#fff0f4] px-3 py-2 text-xs font-semibold text-[#b91f52]">
              <FiShield size={15} />
              Área administrativa
            </div>
          )}

          <h2 className="mb-2 text-3xl font-semibold tracking-tight text-[#1a1719]">
            {isAdmin ? "Entrar no painel" : "Bem-vindo de volta"}
          </h2>

          <p className="text-sm leading-6 text-[#6f686b]">
            {isAdmin
              ? "Utilize sua conta autorizada de administrador."
              : "Informe seus dados para acessar sua conta."}
          </p>

        </div>

        {/* Formulário */}
        <form onSubmit={handleLogin} className="space-y-5">

          {/* E-mail */}
          <div>
            <label
              htmlFor="email"
              className="mb-2 block text-sm font-medium text-[#1a1719]"
            >
              E-mail
            </label>

            <div className="flex h-12 items-center gap-3 rounded-md border border-[#eae6e4] bg-white px-4 transition focus-within:border-[#b91f52] focus-within:ring-2 focus-within:ring-[#b91f52]/10">

              <FiMail className="shrink-0 text-[#9b9095]" size={18} />

              <input
                id="email"
                type="email"
                name="email"
                autoComplete="email"
                placeholder="seuemail@exemplo.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                className="h-full w-full bg-transparent text-sm text-[#1a1719] outline-none placeholder:text-[#b5adb1]"
              />

            </div>
          </div>

          {/* Senha */}
          <div>
            <div className="mb-2 flex items-center justify-between">

              <label
                htmlFor="password"
                className="block text-sm font-medium text-[#1a1719]"
              >
                Senha
              </label>

              {!isAdmin && (
                <button
                  type="button"
                  onClick={handlePasswordRecovery}
                  disabled={recovering}
                  className="text-xs font-medium text-[#b91f52] transition hover:text-[#941943] disabled:opacity-50"
                >
                  {recovering ? "Enviando..." : "Esqueceu a senha?"}
                </button>
              )}

            </div>

            <div className="flex h-12 items-center gap-3 rounded-md border border-[#eae6e4] bg-white px-4 transition focus-within:border-[#b91f52] focus-within:ring-2 focus-within:ring-[#b91f52]/10">

              <FiLock className="shrink-0 text-[#9b9095]" size={18} />

              <input
                id="password"
                type={showPassword ? "text" : "password"}
                name="password"
                autoComplete={
                  isAdmin ? "current-password" : "current-password"
                }
                placeholder="Digite sua senha"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                className="h-full w-full bg-transparent text-sm text-[#1a1719] outline-none placeholder:text-[#b5adb1]"
              />

              <button
                type="button"
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                onClick={() => setShowPassword(!showPassword)}
                className="shrink-0 text-[#9b9095] transition hover:text-[#b91f52]"
              >
                {showPassword ? (
                  <FiEyeOff size={18} />
                ) : (
                  <FiEye size={18} />
                )}
              </button>

            </div>
          </div>

          {/* Mensagens */}
          {error && (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs leading-5 text-red-700"
            >
              {error}
            </div>
          )}

          {success && (
            <div
              role="status"
              className="rounded-md border border-green-200 bg-green-50 px-4 py-3 text-xs leading-5 text-green-700"
            >
              {success}
            </div>
          )}

          {/* Botão entrar */}
          <button
            type="submit"
            disabled={loading}
            className="flex min-h-12 w-full items-center justify-center gap-3 rounded-md bg-[#b91f52] px-6 text-sm font-semibold text-white transition hover:bg-[#941943] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#b91f52] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading
              ? "Verificando acesso..."
              : isAdmin
                ? "Acessar painel"
                : "Entrar na minha conta"}

            {!loading && <FiArrowRight size={17} />}
          </button>

        </form>

        {/* Alternância entre cliente e administrador */}
        <div className="mt-8 border-t border-[#eae6e4] pt-6">

          {isAdmin ? (
            <Link
              to="/login"
              className="flex items-center justify-center gap-2 text-sm font-medium text-[#6f686b] transition hover:text-[#b91f52]"
            >
              Voltar ao login de cliente
            </Link>
          ) : (
            <>
              <p className="mb-4 text-center text-sm text-[#6f686b]">
                Ainda não tem uma conta?
                {" "}
                <Link
                  to="/registro"
                  className="font-semibold text-[#b91f52] hover:underline"
                >
                  Criar conta
                </Link>
              </p>

              <Link
                to="/admin/login"
                className="flex items-center justify-center gap-2 rounded-md border border-[#eae6e4] px-4 py-3 text-xs font-medium text-[#484246] transition hover:border-[#b91f52] hover:text-[#b91f52]"
              >
                <FiShield size={15} />
                Acesso administrativo
              </Link>
            </>
          )}

        </div>

      </div>
    </AuthLayout>
  );
}
