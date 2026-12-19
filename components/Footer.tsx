import Link from 'next/link'
import BrandLogo from '@/components/BrandLogo'
import { siteName } from '@/lib/site-positioning'

export default function Footer() {
  return (
    <footer className="border-t border-white/10 bg-[#100e0f] text-sm text-zinc-400">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-6 gap-y-4 px-5 py-8 sm:justify-between sm:px-8">
        <div className="flex items-center gap-4">
          <Link href="/" className="inline-flex w-24"><BrandLogo /></Link>
          <span>© {new Date().getFullYear()} {siteName}</span>
        </div>
        <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 hover:text-white">
          <img loading="lazy" decoding="async" width={16} height={16} src="/beian.png" alt="" />
          浙ICP备2025216285号-1
        </a>
      </div>
    </footer>
  )
}
