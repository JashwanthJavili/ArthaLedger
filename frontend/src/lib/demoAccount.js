// The shared demo account used for showing the app. It is not asked to verify
// its email (nobody else can sign up with this address, as the account exists).
const DEMO_EMAILS = ['demo@arthaledger.com']

export const isDemoAccount = (user) => Boolean(user?.email && DEMO_EMAILS.includes(user.email.toLowerCase()))
