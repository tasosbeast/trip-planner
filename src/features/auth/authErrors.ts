const MESSAGES: Record<string, string> = {
  invalid_credentials: 'That email and password do not match an account.',
  user_already_exists: 'There is already an account with this email. Sign in instead.',
  email_exists: 'There is already an account with this email. Sign in instead.',
  weak_password: 'Choose a longer password, at least 8 characters.',
  email_address_invalid: 'Check the email address.',
  over_request_rate_limit: 'Too many attempts. Wait a few minutes, then try again.',
}

export function authMessage(error: { code?: string | undefined }): string {
  return (
    MESSAGES[error.code ?? ''] ??
    'Could not reach your account. Check your connection, then try again.'
  )
}
