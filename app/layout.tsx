import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import AuthProvider from '@/components/AuthProvider'
import AppShell from '@/components/AppShell'
import { homeDescription, pageMetadata, siteName, siteShareTitle, siteUrl } from '@/lib/site-positioning'

const inter = Inter({ subsets: ['latin'] })

export const viewport: Viewport = { themeColor: '#0b0809' }

export const metadata: Metadata = {
  ...pageMetadata({ title: siteShareTitle, description: homeDescription }),
  metadataBase: new URL(siteUrl),
  applicationName: siteName,
  title: {
    template: `%s | ${siteName}`,
    default: siteShareTitle,
  },
  authors: [{ name: '水煮油条(Zood)' }],
  creator: '水煮油条(Zood)',
  publisher: siteName,
  category: 'education',
  icons: {
    shortcut: '/favicon.ico?v=tava',
    icon: [
      { url: '/icon.png?v=tava', sizes: '48x48', type: 'image/png' },
      { url: '/brand/tava-icon.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: { url: '/apple-icon.png?v=tava', sizes: '180x180', type: 'image/png' },
  },
  robots: { index: true, follow: true },
  verification: { other: { 'baidu-site-verification': 'codeva-No72IXIm4Y' } },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body className={inter.className}>
        <AuthProvider>
          <AppShell>{children}</AppShell>
        </AuthProvider>
      </body>
    </html>
  )
}
