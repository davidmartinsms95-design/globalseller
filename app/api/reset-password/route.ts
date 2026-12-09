import { NextResponse } from 'next/server'
import crypto from 'crypto'
import bcrypt from 'bcryptjs'

import prisma from '../../../lib/prisma'

const MIN_PASSWORD_LENGTH = 8

export async function POST(req: Request) {
  try {
    const body = await req.json()

    const token =
      typeof body?.token === 'string'
        ? body.token.trim()
        : ''

    const password =
      typeof body?.password === 'string'
        ? body.password
        : ''

    if (!token) {
      return NextResponse.json(
        {
          success: false,
          error: 'Token inválido.',
        },
        {
          status: 400,
        }
      )
    }

    if (password.length < MIN_PASSWORD_LENGTH) {
      return NextResponse.json(
        {
          success: false,
          error: 'A senha deve ter pelo menos 8 caracteres.',
        },
        {
          status: 400,
        }
      )
    }

    const tokenHash = crypto
      .createHash('sha256')
      .update(token)
      .digest('hex')

    const resetToken =
      await prisma.passwordResetToken.findUnique({
        where: {
          tokenHash,
        },
        select: {
          id: true,
          userId: true,
          expiresAt: true,
        },
      })

    if (
      !resetToken ||
      resetToken.expiresAt.getTime() <= Date.now()
    ) {
      if (resetToken) {
        await prisma.passwordResetToken.delete({
          where: {
            id: resetToken.id,
          },
        })
      }

      return NextResponse.json(
        {
          success: false,
          error:
            'Este link de recuperação é inválido ou expirou.',
        },
        {
          status: 400,
        }
      )
    }

    const hashedPassword =
      await bcrypt.hash(password, 10)

    await prisma.$transaction([
      prisma.user.update({
        where: {
          id: resetToken.userId,
        },
        data: {
          password: hashedPassword,
        },
      }),

      prisma.passwordResetToken.deleteMany({
        where: {
          userId: resetToken.userId,
        },
      }),
    ])

    return NextResponse.json({
      success: true,
    })
  } catch (error) {
    console.error(
      '[RESET_PASSWORD]',
      error
    )

    return NextResponse.json(
      {
        success: false,
        error: 'Erro interno ao redefinir a senha.',
      },
      {
        status: 500,
      }
    )
  }
}