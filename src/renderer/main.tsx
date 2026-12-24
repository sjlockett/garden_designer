import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import './app/app.css'
import { startProject } from './project/project'

// The last garden is read first, so the window doesn't open on a blank plot that then changes.
void startProject(window.gardenApi)
  .catch((e) => console.error(e))
  .then(() => {
    const root = createRoot(document.getElementById('root')!, {
      onUncaughtError: (e) => {
        console.error(e)
        // Nobody is left to answer "Save the changes?", so let the window close. The safety copy stays on offer.
        void window.gardenApi.crashed()
      }
    })
    root.render(
      <StrictMode>
        <App />
      </StrictMode>
    )
  })
