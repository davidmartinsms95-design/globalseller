'use client'

import { useState } from 'react'
import { useParams, useRouter } from 'next/navigation'

export default function ResetPasswordPage() {
  const params = useParams()
  const router = useRouter()

  const token =
    typeof params?.token === 'string'
      ? params.token
      : ''

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState('')

  async function handleResetPassword(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault()

    setError('')

    if (password.length < 8) {
      setError(
        'A senha deve ter pelo menos 8 caracteres.'
      )
      return
    }

    if (password !== confirmPassword) {
      setError('As senhas não coincidem.')
      return
    }

    if (!token) {
      setError('Link de recuperação inválido.')
      return
    }

    try {
      setLoading(true)

      const response = await fetch(
        '/api/reset-password',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            token,
            password,
          }),
        }
      )

      const data = await response.json()

      if (!response.ok || !data.success) {
        setError(
          data.error ||
            'Não foi possível redefinir sua senha.'
        )
        return
      }

      setSuccess(true)
    } catch (error) {
      console.error(
        '[RESET_PASSWORD_PAGE]',
        error
      )

      setError(
        'Não foi possível conectar ao servidor. Tente novamente.'
      )
    } finally {
      setLoading(false)
    }
  }

  if (success) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#09090b] px-6 text-white">
        <div className="w-full max-w-xl rounded-[32px] border border-zinc-800 bg-zinc-900 p-10">
          <div className="rounded-3xl border border-green-500/20 bg-green-500/10 p-6">
            <h1 className="text-3xl font-bold text-green-400">
              Senha alterada com sucesso
            </h1>

            <p className="mt-3 text-zinc-300">
              Sua senha foi redefinida. Agora você pode
              entrar novamente na sua conta.
            </p>

            <button
              type="button"
              onClick={() => router.push('/login')}
              className="mt-6 w-full rounded-2xl bg-orange-500 px-6 py-4 font-bold text-white transition hover:bg-orange-400"
            >
              Ir para o login
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#09090b] px-6 text-white">
      <div className="w-full max-w-xl rounded-[32px] border border-zinc-800 bg-zinc-900 p-10">
        <div className="mb-10">
          <h1 className="text-5xl font-bold">
            Nova senha
          </h1>

          <p className="mt-4 text-zinc-400">
            Defina uma nova senha para sua conta.
          </p>
        </div>

        {error && (
          <div className="mb-6 rounded-2xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
            {error}
          </div>
        )}

        <form
          onSubmit={handleResetPassword}
          className="space-y-6"
        >
          <div>
            <label
              htmlFor="password"
              className="mb-3 block font-bold"
            >
              Nova senha
            </label>

            <input
              id="password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) =>
                setPassword(e.target.value)
              }
              className="w-full rounded-2xl border border-zinc-700 bg-black p-5 text-white outline-none transition focus:border-orange-500"
              placeholder="Digite sua nova senha"
              autoComplete="new-password"
            />
          </div>

          <div>
            <label
              htmlFor="confirmPassword"
              className="mb-3 block font-bold"
            >
              Confirmar nova senha
            </label>

            <input
              id="confirmPassword"
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) =>
                setConfirmPassword(e.target.value)
              }
              className="w-full rounded-2xl border border-zinc-700 bg-black p-5 text-white outline-none transition focus:border-orange-500"
              placeholder="Digite novamente sua senha"
              autoComplete="new-password"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-2xl bg-orange-500 px-6 py-5 text-xl font-bold text-white transition hover:bg-orange-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading
              ? 'Alterando...'
              : 'Salvar nova senha'}
          </button>
        </form>
      </div>
    </div>
  )
}