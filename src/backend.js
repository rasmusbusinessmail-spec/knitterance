import { createClient } from '@aws-amplifygen3/backend-client-js'

const url = import.meta.env.AMPLIFY_BACKEND_URL
let client
const backend = () => {
  if (!url) throw new Error('Saving is not switched on here: this copy runs without its backend.')
  return (client ??= createClient(url, import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY))
}

const PLAIN = {
  PASSWORD_TOO_SHORT: 'Use at least 8 characters in the password.',
  INVALID_EMAIL_OR_PASSWORD: 'That email and password do not match an account.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'That email already has an account. Sign in instead.'
}
// The SDK resolves with { data, error }; turn an error into one sentence a person can act on.
async function ask(call) {
  const { data, error } = await call
  if (!error) return data
  console.error(error)
  throw new Error(PLAIN[error.code] ?? (error.status === 0 ? 'The server cannot be reached. Check your connection and try again.' : 'That did not work. Try again in a moment.'))
}

export const user = async () => (await ask(backend().auth.getSession()))?.session?.user ?? null
export const signIn = (email, password) => ask(backend().auth.signIn.email({ email, password }))
export const signUp = (email, password) => ask(backend().auth.signUp.email({ email, password, name: email.split('@')[0] }))
export const signOut = () => ask(backend().auth.signOut())
export const forgotPassword = email => ask(backend().auth.requestPasswordReset({ email, redirectTo: location.origin + '/' }))
export const resetPassword = (token, newPassword) => ask(backend().auth.resetPassword({ token, newPassword }))

export const listPieces = () => ask(backend().from('pieces').select('*').order('created_at', { ascending: false }))
export const addPiece = row => ask(backend().from('pieces').insert(row).select().single())
export const changePiece = (id, row) => ask(backend().from('pieces').update(row).eq('id', id).select().single())
export const deletePiece = id => ask(backend().from('pieces').delete().eq('id', id))
export const sharedPiece = async share => (await ask(backend().rpc('shared_piece', { share })))[0]
