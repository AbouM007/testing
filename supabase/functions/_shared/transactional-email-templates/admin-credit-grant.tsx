import * as React from 'npm:react@18.3.1'
import {
  Body, Container, Head, Heading, Html, Img, Preview, Text, Button, Hr, Section,
} from 'npm:@react-email/components@0.0.22'
import type { TemplateEntry } from './registry.ts'

const SITE_NAME = 'Creax'
const LOGO_URL = 'https://yhcyzmdyevqcjmgvnvxz.supabase.co/storage/v1/object/public/email-assets/logo.png'
const DASHBOARD_URL = 'https://www.creax.io/dashboard'

interface AdminCreditGrantProps {
  amount?: number
  newBalance?: number
  description?: string
}

const AdminCreditGrantEmail = ({ amount = 10, newBalance = 50, description = '' }: AdminCreditGrantProps) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>{`Your ${SITE_NAME} balance has been updated (+${amount} AI credits)`}</Preview>
    <Body style={main}>
      <Container style={container}>
        <div style={logoRow}>
          <Img src={LOGO_URL} width="36" height="36" alt={SITE_NAME} style={{ borderRadius: '8px' }} />
          <span style={logoText}>{SITE_NAME}</span>
        </div>
        <Heading style={h1}>Balance Updated 🎁</Heading>
        <Text style={text}>
          Your account has been credited with <strong>+{amount} AI credit{amount !== 1 ? 's' : ''}</strong>.
          {description ? ` Reason: ${description}` : ''}
        </Text>
        <div style={balanceBox}>
          <Text style={balanceLabel}>New Balance</Text>
          <Text style={balanceValue}>{newBalance} credits</Text>
        </div>
        <Section style={ctaSection}>
          <Button style={button} href={DASHBOARD_URL}>
            Go to Dashboard
          </Button>
        </Section>
        <Hr style={hr} />
        <Text style={footer}>
          This adjustment was made by the {SITE_NAME} team.
        </Text>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: AdminCreditGrantEmail,
  subject: (data: Record<string, any>) => `Your balance has been updated (+${data.amount || 0} AI credits)`,
  displayName: 'Admin Credit Grant',
  previewData: { amount: 10, newBalance: 50, description: 'Welcome bonus' },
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
const balanceBox = {
  backgroundColor: '#f3f0ff', border: '2px solid #7c3aed', borderRadius: '12px',
  padding: '16px', textAlign: 'center' as const, marginBottom: '24px',
}
const balanceLabel = { fontSize: '12px', color: '#6b6f76', margin: '0 0 4px', textTransform: 'uppercase' as const, letterSpacing: '1px' }
const balanceValue = { fontSize: '28px', fontWeight: 'bold' as const, color: '#7c3aed', margin: '0' }
const ctaSection = { textAlign: 'center' as const, marginBottom: '24px' }
const button = {
  backgroundColor: '#7c3aed', color: '#ffffff', padding: '12px 28px', borderRadius: '8px',
  fontSize: '14px', fontWeight: '600' as const, textDecoration: 'none', display: 'inline-block',
}
const hr = { borderColor: '#e2e4e9', margin: '0 0 16px' }
const footer = { fontSize: '12px', color: '#999999', margin: '0' }
