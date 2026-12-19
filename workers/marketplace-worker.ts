
import { Worker } from 'bullmq'

import { getRedisConnection } from '@/lib/queues'
import {
  marketplaceManager,
} from '@/lib/marketplaces/manager'
import { processOrder } from '@/lib/mercadolivre/processors/processOrder'
import { processPayment } from '@/lib/mercadolivre/processors/processPayment'
import { processShipment } from '@/lib/mercadolivre/processors/processShipment'
import { createSystemLog } from '@/lib/systemLog'

const workerEnabled =
  process.env.MARKETPLACE_WORKER_ENABLED
    ?.trim()
    .toLowerCase() !== 'false'

export const marketplaceWorker = workerEnabled
  ? new Worker(
      'marketplace-events',

      async (job) => {
        console.log(
          `▶ Processando Job: ${job.name}`,
          job.data
        )

        await createSystemLog({
          service: 'Worker',
          event: 'Job iniciado',
          status: 'info',
          message: `Job ${job.name} iniciado.`,
          payload: job.data,
        })

        const provider =
          marketplaceManager.getProvider(
            'mercadolivre',
          )

        switch (job.name) {
          case 'update-stock':
            await provider.updateStock(
              job.data.productId,
              job.data.quantity
            )
            break

          case 'update-price':
            await provider.updatePrice(
              job.data.productId,
              job.data.price
            )
            break

          case 'update-status':
            await provider.updateStatus(
              job.data.productId,
              job.data.status
            )
            break

          case 'order-created':
            await processOrder(job.data)
            break

          case 'payment-approved':
            await processPayment(job.data)
            break

          case 'shipment-updated':
            await processShipment(job.data)
            break

          default:
            console.log(
              `Job desconhecido: ${job.name}`
            )

            await createSystemLog({
              service: 'Worker',
              event: 'Job desconhecido',
              status: 'warning',
              message: `Job ${job.name} não possui processador.`,
              payload: job.data,
            })
        }
      },

      {
        connection: getRedisConnection(),
        drainDelay: 10,
      }
    )
  : null

if (marketplaceWorker) {
  let redisLimitPauseRequested = false

  marketplaceWorker.on(
    'error',
    (error: Error) => {
      const message =
        error instanceof Error
          ? error.message
          : String(error)

      console.error(
        '❌ Erro no Marketplace Worker:',
        message
      )

      if (
        message.includes(
          'ERR max requests limit exceeded'
        ) &&
        !redisLimitPauseRequested
      ) {
        redisLimitPauseRequested = true

        console.error(
          '🛑 Limite de operações Redis atingido. Solicitando pausa do Worker.'
        )

        void marketplaceWorker
          .pause(true)
          .then(() => {
            console.error(
              '⏸️ Marketplace Worker pausado para evitar novas tentativas Redis.'
            )
          })
          .catch((pauseError: unknown) => {
            console.error(
              '❌ Não foi possível pausar o Marketplace Worker:',
              pauseError
            )
          })
      }
    }
  )

  marketplaceWorker.on(
    'completed',
    async (job) => {
      console.log(
        `✅ Job ${job?.id} concluído`
      )

      await createSystemLog({
        service: 'Worker',
        event: 'Job concluído',
        status: 'success',
        message: `Job ${job?.name} concluído.`,
        payload: job?.data,
      })
    }
  )

  marketplaceWorker.on(
    'failed',
    async (job, err) => {
      console.error(
        `❌ Job ${job?.id} falhou`,
        err
      )

      await createSystemLog({
        service: 'Worker',
        event: 'Job falhou',
        status: 'error',
        message: err.message,
        payload: job?.data,
      })
    }
  )

  console.log(
    '🚀 Marketplace Worker iniciado.'
  )
} else {
  console.log(
    '⏸️ Marketplace Worker desativado por MARKETPLACE_WORKER_ENABLED=false.'
  )
}
