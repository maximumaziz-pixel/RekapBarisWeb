import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireParticipant } from '@/lib/participant-api';

export async function GET() {
  const { user, response } = await requireParticipant();
  if (response) return response;

  try {
    const [registrations, payments, unpaidOrders] = await Promise.all([
      prisma.eventRegistration.findMany({
        where: { userId: user!.id },
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: {
          id: true,
          eventId: true,
          participantName: true,
          teamName: true,
          status: true,
          registrationFee: true,
          createdAt: true,
          reregisteredAt: true,
          reRegistrationScannedAt: true,
          payments: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { orderId: true, status: true, amount: true, createdAt: true },
          },
          event: { select: { name: true } },
        },
      }),
      prisma.payment.findMany({
        where: { userId: user!.id },
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: {
          id: true,
          orderId: true,
          type: true,
          status: true,
          amount: true,
          quantity: true,
          itemName: true,
          ticketCategory: true,
          createdAt: true,
          settledAt: true,
          event: { select: { name: true } },
          product: { select: { name: true } },
          tickets: {
            orderBy: { createdAt: 'asc' },
            select: { ticketCode: true, status: true, validDate: true, isUsed: true, usedAt: true },
          },
          merchOrder: { select: { status: true } },
        },
      }),
      prisma.merchOrder.findMany({
        where: { userId: user!.id, payment: null },
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: {
          id: true,
          quantity: true,
          status: true,
          createdAt: true,
          product: { select: { name: true } },
          variant: { select: { size: true } },
        },
      }),
    ]);

    return NextResponse.json({
      registrations: registrations.map((registration) => ({
        id: registration.id,
        type: 'REGISTRATION',
        title: registration.event.name,
        detail: registration.teamName || registration.participantName,
        status: registration.status,
        registrationStatus: registration.status,
        paymentStatus: registration.payments[0]?.status ?? null,
        reRegistrationStatus: registration.reRegistrationScannedAt
          ? 'USED'
          : registration.reregisteredAt ? 'APPROVED' : null,
        amount: registration.payments[0]?.amount ?? registration.registrationFee,
        orderId: registration.payments[0]?.orderId ?? null,
        createdAt: registration.createdAt,
        receiptUrl: `/peserta/registrations?registrationId=${encodeURIComponent(registration.id)}`,
      })),
      payments: payments.map((payment) => ({
        id: payment.id,
        orderId: payment.orderId,
        type: payment.type,
        status: payment.status,
        amount: payment.amount,
        quantity: payment.quantity,
        title: payment.itemName || payment.product?.name || payment.event?.name || 'Transaksi',
        eventName: payment.event?.name || null,
        createdAt: payment.createdAt,
        settledAt: payment.settledAt,
        merchStatus: payment.merchOrder?.status || null,
        tickets: payment.tickets.map((ticket) => ({
          ticketCode: ticket.ticketCode,
          status: ticket.status,
          validDate: ticket.validDate,
          isUsed: ticket.isUsed,
          usedAt: ticket.usedAt,
          qrUrl: `/api/tickets/${encodeURIComponent(ticket.ticketCode)}/qr`,
        })),
      })),
      unpaidOrders: unpaidOrders.map((order) => ({
        id: order.id,
        type: 'MERCH_ORDER',
        title: order.product.name,
        detail: [order.variant?.size, `${order.quantity} item`].filter(Boolean).join(' · '),
        status: order.status,
        amount: null,
        createdAt: order.createdAt,
        orderId: order.id,
      })),
    });
  } catch (error) {
    console.error('Failed to load participant order history:', error);
    return NextResponse.json({ error: 'Riwayat transaksi tidak dapat dimuat.' }, { status: 500 });
  }
}
