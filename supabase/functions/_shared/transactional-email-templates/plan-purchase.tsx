import * as React from 'npm:react@18.3.1'
import {
  Body, Container, Head, Heading, Html, Img, Preview, Text, Button, Hr, Section,
} from 'npm:@react-email/components@0.0.22'
import type { TemplateEntry } from './registry.ts'

const SITE_NAME = 'Creax'
const LOGO_URL = 'https://yhcyzmdyevqcjmgvnvxz.supabase.co/storage/v1/object/public/email-assets/logo.png'
const DASHBOARD_URL = 'https://www.creax.io/dashboard'

interface PlanPurchaseProps {
  planName?: string
  credits?: number
  billingPeriod?: string
}

const PlanPurchaseEmail = ({ planName = 'Pro', credits = 50, billingPeriod = 'monthly' }: PlanPurchaseProps) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>Welcome to {planName} plan on {SITE_NAME}!</Preview>
    <Body style={main}>
      <Container style={container}>
        <div style={logoRow}>
          <Img src={LOGO_URL} width="36" height="36" alt={SITE_NAME} style={{ borderRadius: '8px' }} />
          <span style={logoText}>{SITE_NAME}</span>
        </div>
        <Heading style={h1}>Welcome to {planName}! 🎉</Heading>
        <Text style={text}>
          Your <strong>{planName}</strong> plan ({billingPeriod}) is now active. You've been granted <strong>{credits} AI credits</strong> to start creating.
        </Text>
        <Section style={ctaSection}>
          <Button style={button} href={DASHBOARD_URL}>
            Go to Dashboard
          </Button>
        </Section>
        <Hr style={hr} />
        <Text style={footer}>
          Thank you for choosing {SITE_NAME}. If you have any questions, don't hesitate to reach out.
        </Text>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: PlanPurchaseEmail,
  subject: (data: Record<string, any>) => `Welcome to ${data.planName || 'your new'} plan on ${SITE_NAME}!`,
  displayName: 'Plan Purchase',
  previewData: { planName: 'Pro', credits: 50, billingPeriod: 'monthly' },
} satisfies TemplateEntry

const main = { backgroundColor: '#f7f7f8', fontFamily: "'Inter', Arial, sans-serif" }
const container = {
  backgroundColor: '#ffffff', padding: '40px 32px', borderRadius: '12px',
  margin: '40px auto', maxWidth: '420px', border: '1px solid #e2e4e9',
}
const logoRow = { display: 'flex' as const, alignItems: 'center' as const, gap: '8px', marginBottom: '28px' }
const logoText = { fontSize: '18px', fontWeight: 'bold' as const, color: '#1a1b1e', letterSpacing: '-0.3px' }
const h1 = { fontSize: '22px', fontWeight: 'bold' as const, color: '#1a1b1e', margin: '0 0 12px' }
const text = { fontSize: '14px', color: '#6b6f76', lineHeight: '1.6', margin: '0 0 24px' }
const ctaSection = { textAlign: 'center' as const, marginBottom: '24px' }
const button = {
  backgroundColor: '#7c3aed', color: '#ffffff', padding: '12px 28px', borderRadius: '8px',
  fontSize: '14px', fontWeight: '600' as const, textDecoration: 'none', display: 'inline-block',
}
const hr = { borderColor: '#e2e4e9', margin: '0 0 16px' }
const footer = { fontSize: '12px', color: '#999999', margin: '0' }
