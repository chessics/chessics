const KEY = 'chessics_typed_email'

export function carryEmail(email: string) {
  try { if (email) sessionStorage.setItem(KEY, email) } catch {  }
}

export function takeEmail(): string | null {
  try {
    const email = sessionStorage.getItem(KEY)
    sessionStorage.removeItem(KEY)
    return email
  } catch {
    return null
  }
}
