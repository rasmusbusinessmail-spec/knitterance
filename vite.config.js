import { defineConfig } from 'vite'

// The deployment sets these two without a public prefix. Both are safe in a browser:
// the key only grants what the row level security policies allow.
export default defineConfig({
  define: {
    'import.meta.env.AMPLIFY_BACKEND_URL': JSON.stringify(process.env.AMPLIFY_BACKEND_URL ?? ''),
    'import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY': JSON.stringify(process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? '')
  }
})
