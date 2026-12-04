
import { createHash } from 'node:crypto'
import { NextResponse } from 'next/server'

import { getMarketplaceQueue } from '../../../../lib/queues'

const MAX_PAYLOAD_SIZE = 1024 * 1024

const JOB_RETENTION_SECONDS = 30 * 24 * 60 * 60

const TOPIC_CONFIG = {
  orders_v2: {
    jobName: 'order-created',
    resourcePattern: /^\/orders\/\d+$/,
  },
  payments: {
    jobName: 'payment-approved',
    resourcePattern: /^\/collections\/\d+$/,
  },
  shipments: {
    jobName: 'shipment-updated',
    resourcePattern: /^\/shipments\/\d+$/,
  },
} as const

interface MercadoLivreNotification {
  _id?: string | number
  id?: string | number
  topic?: string
  resource?: string
  user_id?: string | number
  application_id?: string | number
}

async function readRequestBody(
  req: Request
): Promise<string | null> {
  const contentLength = req.headers.get('content-length')

  if (
    contentLength &&
    /^\d+$/.test(contentLength) &&
    Number(contentLength) > MAX_PAYLOAD_SIZE
  ) {
    return null
  }

  const reader = req.body?.getReader()

  if (!reader) {
    return ''
  }

  const chunks: Uint8Array[] = []
  let totalBytes = 0

  try {
    while (true) {
      const { done, value } = await reader.read()

      if (done) {
        break
      }

      if (!value) {
        continue
      }

      totalBytes += value.byteLength

      if (totalBytes > MAX_PAYLOAD_SIZE) {
        await reader.cancel()
        return null
      }

      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }

  const bodyBytes = new Uint8Array(totalBytes)
  let offset = 0

  for (const chunk of chunks) {
    bodyBytes.set(chunk, offset)
    offset += chunk.byteLength
  }

  return new TextDecoder().decode(bodyBytes)
}

function getNotificationId(
  body: MercadoLivreNotification
): string | null {
  const candidates = [body._id, body.id]

  for (const candidate of candidates) {
    if (
      (typeof candidate === 'string' ||
        typeof candidate === 'number') &&
      String(candidate).trim().length > 0
    ) {
      return String(candidate).trim()
    }
  }

  return null
}

function createNotificationJobId(
  topic: string,
  userId: string,
  notificationId: string
): string {
  const hash = createHash('sha256')
    .update(
      JSON.stringify([topic, userId, notificationId])
    )
    .digest('hex')

  return `ml-${hash}`
}

export async function POST(req: Request) {
  try {
    const rawBody = await readRequestBody(req)

    if (rawBody === null) {
      return NextResponse.json(
        { error: 'Payload muito grande.' },
        { status: 413 }
      )
    }

    let body: MercadoLivreNotification

    try {
      body = JSON.parse(rawBody)
    } catch {
      return NextResponse.json(
        { error: 'JSON inválido.' },
        { status: 400 }
      )
    }

    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body)
    ) {
      return NextResponse.json(
        { error: 'Notificação inválida.' },
        { status: 400 }
      )
    }

    const configuredApplicationId =
      process.env.MERCADO_LIVRE_CLIENT_ID

    if (!configuredApplicationId) {
      console.error(
        '[ML WEBHOOK] CLIENT_ID não configurado.'
      )

      return NextResponse.json(
        { error: 'Webhook não configurado.' },
        { status: 500 }
      )
    }

    if (
      body.application_id == null ||
      String(body.application_id) !==
        configuredApplicationId
    ) {
      return NextResponse.json(
        { error: 'Aplicação não autorizada.' },
        { status: 401 }
      )
    }

    const topic = body.topic

    if (
      typeof topic !== 'string' ||
      !Object.prototype.hasOwnProperty.call(
        TOPIC_CONFIG,
        topic
      )
    ) {
      return NextResponse.json({
        success: true,
        ignored: true,
      })
    }

    const config =
      TOPIC_CONFIG[
        topic as keyof typeof TOPIC_CONFIG
      ]

    const resource = body.resource

    if (
      typeof resource !== 'string' ||
      !config.resourcePattern.test(resource)
    ) {
      return NextResponse.json(
        { error: 'Resource inválido.' },
        { status: 400 }
      )
    }

    if (
      body.user_id == null ||
      !/^\d+$/.test(String(body.user_id))
    ) {
      return NextResponse.json(
        { error: 'User ID inválido.' },
        { status: 400 }
      )
    }

    const userId = String(body.user_id)

    const notificationId = getNotificationId(body)

    const jobId = notificationId
      ? createNotificationJobId(
          topic,
          userId,
          notificationId
        )
      : undefined

    if (!notificationId) {
      console.warn(
        `[ML WEBHOOK] Notificação sem identificador único: ${topic}`
      )
    }

    await getMarketplaceQueue().add(
      config.jobName,
      {
        topic,
        resource,
        userId,
        receivedAt: new Date(),
      },
      {
        ...(jobId ? { jobId } : {}),
        attempts: 5,
        backoff: {
          type: 'exponential',
          delay: 3000,
        },
        removeOnComplete: {
          age: JOB_RETENTION_SECONDS,
        },
        removeOnFail: {
          age: JOB_RETENTION_SECONDS,
        },
      }
    )

    console.log(
      `[ML WEBHOOK] Notificação recebida: ${topic}`
    )

    return NextResponse.json({
      success: true,
    })
  } catch (error) {
    console.error(
      '[ML WEBHOOK] Erro ao receber notificação:',
      error instanceof Error
        ? error.message
        : 'Erro desconhecido'
    )

    return NextResponse.json(
      { error: 'Erro webhook Mercado Livre.' },
      { status: 500 }
    )
  }
}
