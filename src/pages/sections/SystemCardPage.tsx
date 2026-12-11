import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import ConfirmDialog from '../../components/ConfirmDialog'
import SystemCardEditor from '../../components/system/SystemCardEditor'
import { useSystemCards } from '../../hooks/useSystemCards'
import { useT } from '../../hooks/useT'
import { deleteCardImages } from "../../desktop/media"

export default function SystemCardPage() {
  const { cardId } = useParams<{ cardId: string }>()
  const navigate = useNavigate()
  const { cards, loaded, update, remove } = useSystemCards()
  const { t } = useT()
  const [confirmOpen, setConfirmOpen] = useState(false)

  const card = cards.find((c) => c.id === cardId)

  if (!card) {
    if (!loaded) {
      return (
        <div className="flex justify-center py-20 text-ink-100">
          <Loader2 size={18} className="animate-spin" />
        </div>
      )
    }
    return <Navigate to="/app/system" replace />
  }

  const doDelete = () => {
    void deleteCardImages(card.content, card.cover)
    remove(card.id)
    void navigate('/app/system')
  }

  return (
    <>
      <SystemCardEditor
        key={card.id}
        card={card}
        onChange={(patch) => update(card.id, patch)}
        onBack={() => navigate('/app/system')}
        onDeleteRequest={() => setConfirmOpen(true)}
      />
      <ConfirmDialog
        open={confirmOpen}
        tone="danger"
        title={t('syscard.deleteTitle')}
        message={t('syscard.deleteMessage')}
        confirmLabel={t('common.delete')}
        onConfirm={() => {
          setConfirmOpen(false)
          doDelete()
        }}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  )
}
