import { siteName } from '@/lib/site-positioning'

export default function BrandLogo({ onLight = false }: { onLight?: boolean }) {
  return (
    <svg viewBox="189 530 893 194" role="img" aria-label={siteName} className="block w-full" fill={onLight ? '#101012' : 'white'}>
      <path d="M214 530H466L453 570H356L308 723H250L300 570H189Z" />
      <path d="M355 723L527 530H582L660 723H601L546 577L422 723Z" />
      <path d="M625 530H684L737 665L840 530H902L754 723H704Z" />
      <path d="M793 723L946 530H1000L1082 723H1023L966 577L854 723Z" />
      <path fill="#f12320" d="M435 707C559 618 872 584 1047 658C888 617 617 637 435 707Z" />
    </svg>
  )
}
