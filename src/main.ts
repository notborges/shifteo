import { createApp } from 'vue'
import { createPinia } from 'pinia'
import router from './app/router'
import App from './app/App.vue'
import './styles/main.css'
import './styles/device.css'
import './styles/screen.css'
import { vTip } from './app/tooltip'

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)
app.directive('tip', vTip)
app.mount('#app')

declare module 'vue' {
  export interface GlobalDirectives {
    vTip: typeof vTip
  }
}
