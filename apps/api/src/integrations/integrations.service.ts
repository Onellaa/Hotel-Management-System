import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { AuthenticatedSession } from '../common/decorators/auth.decorators';

export interface ConnectorDefinition {
  provider: string;
  label: string;
  category: 'OTA' | 'PAYMENT' | 'MESSAGING' | 'DIRECT';
  isSimulated: boolean;
  statusLabel: string;
}

const CONNECTORS: ConnectorDefinition[] = [
  { provider: 'BOOKING_COM', label: 'Booking.com', category: 'OTA', isSimulated: true, statusLabel: 'Simulated Mock Connector (Partner API credentials not configured)' },
  { provider: 'AGODA', label: 'Agoda', category: 'OTA', isSimulated: true, statusLabel: 'Simulated Mock Connector (Partner API credentials not configured)' },
  { provider: 'AIRBNB', label: 'Airbnb', category: 'OTA', isSimulated: true, statusLabel: 'Simulated Mock Connector (Partner API credentials not configured)' },
  { provider: 'EXPEDIA', label: 'Expedia', category: 'OTA', isSimulated: true, statusLabel: 'Simulated Mock Connector (Partner API credentials not configured)' },
  { provider: 'HOTEL_WEBSITE', label: 'Mud & Leaf Direct Website (/book)', category: 'DIRECT', isSimulated: false, statusLabel: 'Live Connected (Central Inventory)' },
  { provider: 'WHATSAPP_BUSINESS', label: 'WhatsApp Business Cloud API', category: 'MESSAGING', isSimulated: true, statusLabel: 'Simulated Mock Connector (Meta API token not configured)' },
  { provider: 'PAYMENT_GATEWAY', label: 'Online Payment Gateway (PayHere / Stripe)', category: 'PAYMENT', isSimulated: true, statusLabel: 'Simulated Mock Connector (Merchant keys not configured)' },
];

@Injectable()
export class IntegrationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async getStatusAndLogs(propertyId: string) {
    const logs = await this.prisma.integrationLog.findMany({
      where: { propertyId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    const staleThreshold = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const connectors = CONNECTORS.map((c) => {
      const lastLog = logs.find((l) => l.provider === c.provider);
      const isStale = c.category === 'OTA' && (!lastLog || lastLog.createdAt < staleThreshold);
      return {
        ...c,
        lastSyncAt: lastLog?.createdAt || null,
        lastSyncStatus: lastLog?.status || 'NEVER_SYNCED',
        isStale,
      };
    });

    return { connectors, logs };
  }

  async triggerSimulatedSync(session: AuthenticatedSession, provider: string) {
    const connector = CONNECTORS.find((c) => c.provider === provider);
    const categories = await this.prisma.roomCategory.findMany({
      where: { propertyId: session.propertyId, isActive: true },
      include: { physicalRooms: { where: { isActive: true }, select: { id: true } } },
    });

    const log = await this.prisma.integrationLog.create({
      data: {
        propertyId: session.propertyId,
        provider,
        direction: 'OUTBOUND',
        status: connector?.isSimulated ? 'SIMULATED' : 'SUCCESS',
        isSimulated: connector?.isSimulated ?? true,
        payload: {
          mode: connector?.isSimulated ? 'SIMULATED_DRY_RUN' : 'LIVE',
          syncedCategories: categories.map((c) => ({
            code: c.code,
            physicalRooms: c.physicalRooms.length,
          })),
          timestamp: new Date().toISOString(),
        },
      },
    });

    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: 'INTEGRATION_SYNC_TRIGGERED',
      entityType: 'IntegrationLog',
      entityId: log.id,
      summary: `Triggered ${log.isSimulated ? 'simulated ' : ''}availability & rate sync for ${provider}.`,
    });

    return log;
  }
}
