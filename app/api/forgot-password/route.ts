
import { NextRequest, NextResponse } from 'next/server'
import { randomBytes, createHash } from 'crypto'
import { prisma } from '@/lib/prisma'
import { resend } from '@/lib/resend'

export async function POST(request: NextRequest) {
  try {
    if (!resend) {
      return NextResponse.json(
        {
          success: false,
          error: 'Serviço de recuperação de senha temporariamente indisponível.',
        },
        {
          status: 503,
        }
      )
    }

    const { email } = await request.json()

    if (!email || typeof email !== 'string') {
      return NextResponse.json(
        {
          success: false,
          error: 'E-mail inválido.',
        },
        {
          status: 400,
        }
      )
    }

    const normalizedEmail = email.trim().toLowerCase()

    const genericResponse = NextResponse.json({
      success: true,
      message:
        'Se o e-mail estiver cadastrado, você receberá um link para redefinir sua senha.',
    })

    const user = await prisma.user.findUnique({
      where: {
        email: normalizedEmail,
      },
    })

    if (!user) {
      return genericResponse
    }

    const token = randomBytes(32).toString('hex')

    const hashedToken = createHash('sha256')
      .update(token)
      .digest('hex')

    const expires = new Date(Date.now() + 1000 * 60 * 60)

    const resetToken = await prisma.passwordResetToken.create({
      data: {
        id: randomBytes(16).toString('hex'),
        userId: user.id,
        tokenHash: hashedToken,
        expiresAt: expires,
      },
    })

    const resetUrl =
      `https://globalseller.vercel.app/reset-password/${token}`

    let sendError: string | null = null

    try {
      const { error } = await resend.emails.send({
        from: 'GlobalSeller <onboarding@resend.dev>',
        to: user.recoveryEmail?.trim().toLowerCase() || normalizedEmail,
        subject: 'Redefinição de senha - GlobalSeller',
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px;">
            <h2>Redefinição de senha</h2>

            <p>Recebemos uma solicitação para redefinir a senha da sua conta GlobalSeller.</p>

            <p>Clique no botão abaixo para criar uma nova senha:</p>

            <a
              href="${resetUrl}"
              style="display: inline-block; padding: 12px 24px; background: #2563eb; color: #ffffff; text-decoration: none; border-radius: 6px;"
            >
              Redefinir minha senha
            </a>

            <p>Este link expira em 1 hora.</p>

            <p>Se você não solicitou a redefinição de senha, ignore este e-mail.</p>

            <p>Atenciosamente,<br />Equipe GlobalSeller</p>
          </div>
        `,
      })

      if (error) {
        sendError = error.message
      }
    } catch (error) {
      sendError =
        error instanceof Error
          ? error.message
          : 'Erro desconhecido no envio do e-mail.'
    }

    if (sendError) {
      console.error(
        'Falha no envio do e-mail de recuperação:',
        sendError
      )

      await prisma.passwordResetToken.deleteMany({
        where: {
          id: resetToken.id,
        },
      })

      return NextResponse.json(
        {
          success: false,
          error:
            'Não foi possível enviar o e-mail de recuperação. Tente novamente mais tarde.',
        },
        {
          status: 502,
        }
      )
    }

    try {
      await prisma.passwordResetToken.deleteMany({
        where: {
          userId: user.id,
          id: {
            not: resetToken.id,
          },
        },
      })
    } catch (cleanupError) {
      console.error(
        'Não foi possível remover os tokens anteriores:',
        cleanupError
      )
    }

    return genericResponse
  } catch (error) {
    console.error(
      'Erro ao solicitar recuperação de senha:',
      error
    )

    return NextResponse.json(
      {
        success: false,
        error:
          'Não foi possível processar a solicitação. Tente novamente mais tarde.',
      },
      {
        status: 500,
      }
    )
  }
}
