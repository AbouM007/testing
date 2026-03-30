/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Img,
  Preview,
  Text,
} from 'npm:@react-email/components@0.0.22'

interface MagicLinkEmailProps {
  siteName: string
  siteUrl: string
  confirmationUrl: string
}

export const MagicLinkEmail = ({
  siteName,
  siteUrl,
  confirmationUrl,
}: MagicLinkEmailProps) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>Your login link for {siteName}</Preview>
    <Body style={main}>
      <Container style={container}>
        <div style={logoRow}>
          <Img src="https://yhcyzmdyevqcjmgvnvxz.supabase.co/storage/v1/object/public/email-assets/logo.png" width="36" height="36" alt={siteName} style={{ borderRadius: '8px' }} />
          <span style={logoText}>{siteName}</span>
        </div>
        <Heading style={h1}>Your login link</Heading>
        <Text style={text}>Click the button below to log in to {siteName}. This link will expire shortly.</Text>
        <Button style={button} href={confirmationUrl}>Log In</Button>
        <Text style={footer}>If you didn't request this link, you can safely ignore this email.</Text>
      </Container>
    </Body>
  </Html>
)

export default MagicLinkEmail

const main = { backgroundColor: '#f7f7f8', fontFamily: "'Inter', Arial, sans-serif" }
const container = { backgroundColor: '#ffffff', padding: '40px 32px', borderRadius: '12px', margin: '40px auto', maxWidth: '420px', border: '1px solid #e2e4e9' }
const logoRow = { display: 'flex' as const, alignItems: 'center' as const, gap: '8px', marginBottom: '28px' }
const logoText = { fontSize: '18px', fontWeight: 'bold' as const, color: '#1a1b1e', letterSpacing: '-0.3px' }
const h1 = { fontSize: '22px', fontWeight: 'bold' as const, color: '#1a1b1e', margin: '0 0 12px' }
const text = { fontSize: '14px', color: '#6b6f76', lineHeight: '1.6', margin: '0 0 24px' }
const button = { backgroundColor: 'hsl(262, 80%, 58%)', color: '#ffffff', fontSize: '14px', fontWeight: '600' as const, borderRadius: '12px', padding: '12px 24px', textDecoration: 'none' }
const footer = { fontSize: '12px', color: '#999999', margin: '28px 0 0' }
