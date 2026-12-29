import { redirect } from 'next/navigation'

// Older emails and cached redirects can still land on this URL.
export default function AuthCodeErrorPage() {
  redirect('/login?notice=continue')
}
