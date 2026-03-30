/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Img,
  Preview,
  Text,
} from 'npm:@react-email/components@0.0.22'

interface SignupEmailProps {
  siteName: string
  siteUrl: string
  recipient: string
  confirmationUrl: string
  token: string
}

export const SignupEmail = ({
  siteName,
  siteUrl,
  recipient,
  confirmationUrl,
  token,
}: SignupEmailProps) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>Your verification code for {siteName}: {token}</Preview>
    <Body style={main}>
      <Container style={container}>
        <div style={logoRow}>
          <Img
            src="https://yhcyzmdyevqcjmgvnvxz.supabase.co/storage/v1/object/public/email-assets/logo.png"
            width="36"
            height="36"
            alt={siteName}
            style={{ borderRadius: '8px' }}
          />
          <span style={logoText}>{siteName}</span>
        </div>
        <Heading style={h1}>Verify your email</Heading>
        <Text style={text}>
          Enter this verification code to verify your account for <strong>{recipient}</strong>:
        </Text>
        <div style={codeBox}>
          <Text style={codeStyle}>{token}</Text>
        </div>
        <Text style={hint}>This code expires in 10 minutes.</Text>
        <Text style={footer}>
          If you didn't create an account on {siteName}, you can safely ignore this email.
        </Text>
      </Container>
    </Body>
  </Html>
)

export default SignupEmail

const main = { backgroundColor: '#f7f7f8', fontFamily: "'Inter', Arial, sans-serif" }
const container = {
  backgroundColor: '#ffffff',
  padding: '40px 32px',
  borderRadius: '12px',
  margin: '40px auto',
  maxWidth: '420px',
  border: '1px solid #e2e4e9',
}
const logoRow = {
  display: 'flex' as const,
  alignItems: 'center' as const,
  gap: '8px',
  marginBottom: '28px',
}
const logoText = {
  fontSize: '18px',
  fontWeight: 'bold' as const,
  color: '#1a1b1e',
  letterSpacing: '-0.3px',
}
const h1 = {
  fontSize: '22px',
  fontWeight: 'bold' as const,
  color: '#1a1b1e',
  margin: '0 0 12px',
}
const text = {
  fontSize: '14px',
  color: '#6b6f76',
  lineHeight: '1.6',
  margin: '0 0 24px',
}
const codeBox = {
  backgroundColor: '#f3f0ff',
  border: '2px solid hsl(262, 80%, 58%)',
  borderRadius: '12px',
  padding: '16px',
  textAlign: 'center' as const,
  marginBottom: '16px',
}
const codeStyle = {
  fontFamily: "'Courier New', Courier, monospace",
  fontSize: '32px',
  fontWeight: 'bold' as const,
  color: 'hsl(262, 80%, 58%)',
  letterSpacing: '6px',
  margin: '0',
}
const hint = {
  fontSize: '12px',
  color: '#999',
  textAlign: 'center' as const,
  margin: '0 0 28px',
}
const footer = { fontSize: '12px', color: '#999999', margin: '0' }
