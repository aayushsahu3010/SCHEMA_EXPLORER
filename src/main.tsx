import {createRoot} from 'react-dom/client'
import {HashRouter} from 'react-router-dom'
import {restore} from './stores/app'
import './styles/main.css'
import {ImportMetadata} from './pages/ImportMetadata'
restore()
createRoot(document.getElementById('root')!).render(<HashRouter><ImportMetadata/></HashRouter>)
