import { hasGoogle } from './google'

const MESSAGES: Record<string, string> = {
  invalid_credentials: 'That email and password do not match an account.',
  user_already_exists: 'There is already an account with this email. Sign in instead.',
  email_exists: 'There is already an account with this email. Sign in instead.',
  weak_password: 'Choose a longer password, at least 8 characters.',
  email_address_invalid: 'Check the email address.',
  same_password: 'That is your current password. Choose a different one.',
  over_email_send_rate_limit: 'Too many emails were asked for. Wait a few minutes, then try again.',
  captcha_failed: 'It could not be checked that you are not a robot. Try again.',
  over_request_rate_limit: 'Too many attempts. Wait a few minutes, then try again.',
}

export function authMessage(
  error: { code?: string | undefined },
  otherwise = 'Could not reach your account. Check your connection, then try again.',
): string {
  const message = MESSAGES[error.code ?? ''] ?? otherwise
  // Coming with Google once ends the password of that account.
  return error.code === 'invalid_credentials' && hasGoogle() ? `${message} If you have used Google here, continue with Google.` : message
}
