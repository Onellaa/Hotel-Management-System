import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(params: {
    propertyId?: string | null;
    userId?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    summary: string;
    metadata?: Record<string, unknown>;
    ipAddress?: string | null;
  }) {
    return this.prisma.auditEvent.create({
      data: {
        propertyId: params.propertyId || undefined,
        userId: params.userId || undefined,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId ?? undefined,
        summary: params.summary,
        metadata: params.metadata ? (params.metadata as any) : undefined,
        ipAddress: params.ipAddress ?? undefined,
      },
    });
  }
}
