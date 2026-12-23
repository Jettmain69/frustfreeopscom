/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Text,
} from 'npm:@react-email/components@0.0.22'

interface MagicLinkEmailProps {
  siteName: string
  token?: string
  confirmationUrl: string
}

export const MagicLinkEmail = ({
  siteName,
  token,
  confirmationUrl,
}: MagicLinkEmailProps) => (
  <Html lang="en" dir="ltr">
    <Head>
      <style>{darkModeCss}</style>
    </Head>
    <Preview>Your login link for {siteName}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={{ color: 'hsl(252, 85%, 60%)', fontSize: '20px', fontWeight: 'bold' }}>FrustFreeOps</Text>
        <Heading style={h1}>Your login link</Heading>
        <Text style={text}>
          Click the button below to sign in to {siteName}. This link will expire
          shortly.
        </Text>
        {token && <Text style={text}>Your verification code is <strong>{token}</strong>. Never share it.</Text>}
        <Button className="dm-btn" style={button} href={confirmationUrl}>
          Sign in
        </Button>
        <Text style={footer}>
          If you didn't request this link, you can safely ignore this email.
        </Text>
      </Container>
    </Body>
  </Html>
)

export default MagicLinkEmail

const main = { backgroundColor: '#ffffff', fontFamily: 'Inter, Arial, sans-serif' }
const container = { padding: '20px 25px' }
const h1 = {
  fontSize: '22px',
  fontWeight: 'bold' as const,
  color: 'hsl(240, 10%, 10%)',
  margin: '0 0 20px',
}
const text = {
  fontSize: '14px',
  color: 'hsl(240, 5%, 46%)',
  lineHeight: '1.5',
  margin: '0 0 25px',
}
const button = {
  backgroundColor: 'hsl(252, 85%, 60%)',
  color: '#ffffff',
  fontSize: '14px',
  border: '1px solid hsl(252, 85%, 60%)',
  borderRadius: '12px',
  padding: '12px 20px',
  textDecoration: 'none',
}
const footer = { fontSize: '12px', color: '#999999', margin: '30px 0 0' }
// Rendered as a text child, which React may HTML-escape: keep this CSS free of >, &, and quotes.
const darkModeCss = `
  @media (prefers-color-scheme: dark) {
    .dm-btn { background-color: hsl(252, 85%, 60%) !important; color: #ffffff !important; }
  }
  [data-ogsc] .dm-btn { background-color: hsl(252, 85%, 60%) !important; color: #ffffff !important; }
  [data-ogsb] .dm-btn { background-color: hsl(252, 85%, 60%) !important; color: #ffffff !important; }
`
