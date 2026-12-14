import { render } from 'preact'
import { registerSW } from 'virtual:pwa-register'
import { App } from './app'
import { startPwa } from './pwa/pwa'
import './style.css'

startPwa(window, registerSW)

const root = document.getElementById('app')
if (root) render(<App />, root)
