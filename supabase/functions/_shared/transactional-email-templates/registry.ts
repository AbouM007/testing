/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'

export interface TemplateEntry {
  component: React.ComponentType<any>
  subject: string | ((data: Record<string, any>) => string)
  to?: string
  displayName?: string
  previewData?: Record<string, any>
}

import { template as planPurchase } from './plan-purchase.tsx'
import { template as projectReady } from './project-ready.tsx'
import { template as lowBalance } from './low-balance.tsx'
import { template as adminCreditGrant } from './admin-credit-grant.tsx'

export const TEMPLATES: Record<string, TemplateEntry> = {
  'plan-purchase': planPurchase,
  'project-ready': projectReady,
  'low-balance': lowBalance,
  'admin-credit-grant': adminCreditGrant,
}
