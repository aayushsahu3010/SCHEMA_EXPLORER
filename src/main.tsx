import {createRoot} from 'react-dom/client'
import {HashRouter} from 'react-router-dom'
import {restore,useApp} from './stores/app'
import './styles/main.css'
function App(){return <main data-theme={useApp(s=>s.theme)}>GeoSchema Explorer</main>}
restore()
createRoot(document.getElementById('root')!).render(<HashRouter><App/></HashRouter>)
