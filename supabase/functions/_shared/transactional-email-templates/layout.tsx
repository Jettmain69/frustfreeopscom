/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { Body, Button, Container, Head, Heading, Html, Preview, Text } from 'npm:@react-email/components@0.0.22'

export const SITE_URL = 'https://frustfreeops.com'

// Links in emails only ever open the app: anything else falls back to the home page.
export const appLink = (path?: string) => (path && /^\/[a-z0-9/_#?=&-]*$/i.test(path) ? `${SITE_URL}${path}` : SITE_URL)
// Subjects are one line and short.
export const oneLine = (value: unknown, max = 120) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max)

interface LayoutProps {
  preview: string
  heading: string
  lines: string[]
  buttonLabel: string
  path?: string
  note?: string
}

export const NoticeEmail = ({ preview, heading, lines, buttonLabel, path, note }: LayoutProps) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>{preview}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={brand}>FrustFreeOps</Text>
        <Heading style={h1}>{heading}</Heading>
        {lines.filter(Boolean).map((line, i) => (
          <Text key={i} style={text}>{line}</Text>
        ))}
        <Button style={button} href={appLink(path)}>{buttonLabel}</Button>
        <Text style={footer}>{note ?? 'You are receiving this because of activity on your FrustFreeOps account.'}</Text>
      </Container>
    </Body>
  </Html>
)

const main = { backgroundColor: '#ffffff', fontFamily: 'Inter, Arial, sans-serif' }
const container = { padding: '20px 25px', maxWidth: '560px' }
const brand = { color: 'hsl(252, 85%, 60%)', fontSize: '20px', fontWeight: 'bold' as const, margin: '0 0 16px' }
const h1 = { fontSize: '22px', fontWeight: 'bold' as const, color: 'hsl(240, 10%, 10%)', margin: '0 0 16px' }
const text = { fontSize: '14px', color: 'hsl(240, 5%, 34%)', lineHeight: '1.6', margin: '0 0 14px' }
const button = {
  backgroundColor: 'hsl(252, 85%, 60%)',
  color: '#ffffff',
  fontSize: '14px',
  border: '1px solid hsl(252, 85%, 60%)',
  borderRadius: '12px',
  padding: '12px 20px',
  textDecoration: 'none',
  margin: '8px 0 0',
}
const footer = { fontSize: '12px', color: '#999999', margin: '30px 0 0' }
