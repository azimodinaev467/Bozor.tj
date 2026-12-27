import { BecomeSeller } from '@/features/sellers/become-seller'
import { Guard } from '@/lib/server/guard'

export default function Page() {
  return (
    <Guard>
      <BecomeSeller />
    </Guard>
  )
}
