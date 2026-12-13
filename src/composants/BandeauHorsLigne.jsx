import { useEnLigne } from './useEnLigne'

export default function BandeauHorsLigne() {
  const enLigne = useEnLigne()
  if (enLigne) return null
  return (
    <div className="bandeau-horsligne" role="status">
      Hors ligne — affichage des dernières données enregistrées sur cet appareil.
    </div>
  )
}
