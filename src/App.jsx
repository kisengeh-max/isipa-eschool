import { Routes, Route, Navigate } from 'react-router-dom'
import { configurationManquante } from './lib/supabase'
import { lireRole } from './lib/session'
import Fond from './composants/Fond'
import Dialogues from './composants/Dialogues'
import ConnexionEtudiant from './pages/etudiant/Connexion'
import EspaceEtudiant from './pages/etudiant/Espace'
import ConnexionChef from './pages/chef/Connexion'
import DispositionChef from './pages/chef/Disposition'
import TableauDeBord from './pages/chef/TableauDeBord'
import Etudiants from './pages/chef/Etudiants'
import Horaires from './pages/chef/Horaires'
import Promotions from './pages/chef/Promotions'
import Compte from './pages/chef/Compte'
import Chefs from './pages/chef/Chefs'
import Filiere from './pages/chef/Filiere'
import MessagesChef from './pages/chef/Messages'
import ReplaysChef from './pages/chef/Replays'
import AideChef from './pages/chef/Aide'

function Accueil() {
  const role = lireRole()
  if (role === 'etudiant') return <Navigate to="/etudiant" replace />
  if (role === 'chef') return <Navigate to="/chef/tableau" replace />
  return <ConnexionEtudiant />
}

export default function App() {
  if (configurationManquante) {
    return (
      <main className="page-etroite">
        <div className="carte pad" style={{ marginTop: 40 }}>
          <h1>Configuration manquante</h1>
          <p>Les variables <code>VITE_SUPABASE_URL</code> et <code>VITE_SUPABASE_ANON_KEY</code> ne sont pas définies.
            Voir <code>docs/INSTALLATION-V1.md</code>.</p>
        </div>
      </main>
    )
  }
  return (
    <>
      <Fond />
      <Dialogues />
      <Routes>
        <Route path="/" element={<Accueil />} />
        <Route path="/connexion" element={<ConnexionEtudiant />} />
        <Route path="/etudiant" element={<EspaceEtudiant />} />
        <Route path="/chef/connexion" element={<ConnexionChef />} />
        <Route path="/chef" element={<DispositionChef />}>
          <Route index element={<Navigate to="tableau" replace />} />
          <Route path="tableau" element={<TableauDeBord />} />
          <Route path="etudiants" element={<Etudiants />} />
          <Route path="horaires" element={<Horaires />} />
          <Route path="promotions" element={<Promotions />} />
          <Route path="promotions/filiere/:id" element={<Filiere />} />
          <Route path="messages" element={<MessagesChef />} />
          <Route path="replays" element={<ReplaysChef />} />
          <Route path="aide" element={<AideChef />} />
          <Route path="compte" element={<Compte />} />
          <Route path="chefs" element={<Chefs />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  )
}
